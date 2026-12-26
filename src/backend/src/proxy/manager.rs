use std::net::IpAddr;
use std::sync::Arc;

use serde::Serialize;
use tokio::sync::{oneshot, Mutex};
use tokio::task::JoinHandle;
use tracing::info;

use crate::cert::CertManager;
use crate::db::Db;
use crate::events::{self, EventSink};
use crate::intercept::InterceptState;
use crate::network::NetworkState;
use crate::plugin::PluginRuntime;
use crate::scope::ScopeStore;
use crate::traffic::TrafficService;

use super::config::{
    self, ListenerConfig, ListenerInput, ProxyConfig, ProxyConfigStore, DEFAULT_HOST,
};

mod lifecycle;

#[derive(Clone)]
pub struct ProxyManager {
    inner: Arc<Inner>,
}

struct Inner {
    db: Db,
    cert: Arc<CertManager>,
    emit: EventSink,
    intercept: Arc<InterceptState>,
    plugins: Arc<PluginRuntime>,
    traffic: Arc<TrafficService>,
    network: Arc<NetworkState>,
    scope: Arc<ScopeStore>,
    session: Arc<crate::session::SessionService>,
    environment: Arc<crate::environment::EnvironmentService>,
    pipeline: Arc<crate::pipeline::PipelineService>,
    mock: Arc<crate::mock::MockService>,
    config: Arc<ProxyConfigStore>,
    proxy_auto: Arc<crate::proxy_auto::ProxyAutoState>,
    authz: Option<Arc<crate::authz::AuthzService>>,
    runtime: Mutex<Runtime>,
    lifecycle: Mutex<()>,
}

#[derive(Default)]
struct Runtime {
    started_at: Option<String>,
    listeners: Vec<ListenerRuntime>,
}

struct ListenerRuntime {
    config: ListenerConfig,
    actual_port: u16,
    shutdown: oneshot::Sender<()>,
    task: JoinHandle<()>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ListenerStatus {
    pub host: String,
    pub port: u16,
    pub running: bool,
}

#[derive(Debug, Clone)]
pub struct ProxyRuntimeStatus {
    pub running: bool,
    pub port: u16,
    pub started_at: Option<String>,
    pub listeners: Vec<ListenerStatus>,
}

pub struct ProxyManagerDeps {
    pub db: Db,
    pub cert: Arc<CertManager>,
    pub emit: EventSink,
    pub intercept: Arc<InterceptState>,
    pub plugins: Arc<PluginRuntime>,
    pub traffic: Arc<TrafficService>,
    pub network: Arc<NetworkState>,
    pub scope: Arc<ScopeStore>,
    pub session: Arc<crate::session::SessionService>,
    pub environment: Arc<crate::environment::EnvironmentService>,
    pub pipeline: Arc<crate::pipeline::PipelineService>,
    pub mock: Arc<crate::mock::MockService>,
    pub config: Arc<ProxyConfigStore>,
    pub proxy_auto: Arc<crate::proxy_auto::ProxyAutoState>,
    /// 权限测试（自动化越权钩子；测试夹具可为 None）
    pub authz: Option<Arc<crate::authz::AuthzService>>,
}

impl ProxyManager {
    pub fn new(deps: ProxyManagerDeps) -> Self {
        Self {
            inner: Arc::new(Inner {
                db: deps.db,
                cert: deps.cert,
                emit: deps.emit,
                intercept: deps.intercept,
                plugins: deps.plugins,
                traffic: deps.traffic,
                network: deps.network,
                scope: deps.scope,
                session: deps.session,
                environment: deps.environment,
                pipeline: deps.pipeline,
                mock: deps.mock,
                config: deps.config,
                proxy_auto: deps.proxy_auto,
                authz: deps.authz,
                runtime: Mutex::new(Runtime::default()),
                lifecycle: Mutex::new(()),
            }),
        }
    }

    pub fn config(&self) -> ProxyConfig {
        self.inner.config.snapshot()
    }

    pub async fn status(&self) -> ProxyRuntimeStatus {
        let runtime = self.inner.runtime.lock().await;
        if runtime.listeners.is_empty() {
            let config = self.inner.config.snapshot();
            return ProxyRuntimeStatus {
                running: false,
                port: 0,
                started_at: None,
                listeners: config
                    .listeners
                    .iter()
                    .map(|listener| ListenerStatus {
                        host: listener.host.to_string(),
                        port: listener.port,
                        running: false,
                    })
                    .collect(),
            };
        }

        ProxyRuntimeStatus {
            running: true,
            port: runtime.listeners[0].actual_port,
            started_at: runtime.started_at.clone(),
            listeners: runtime
                .listeners
                .iter()
                .map(|listener| ListenerStatus {
                    host: listener.config.host.to_string(),
                    port: listener.actual_port,
                    running: true,
                })
                .collect(),
        }
    }

    pub async fn start_from_config(&self) -> Result<ProxyRuntimeStatus, String> {
        let listeners = self.inner.config.snapshot().listeners;
        self.start(listeners).await
    }

    pub async fn start_single(&self, port: u16) -> Result<ProxyRuntimeStatus, String> {
        let host: IpAddr = DEFAULT_HOST.parse().expect("valid default host");
        self.start(vec![ListenerConfig { host, port }]).await
    }

    pub async fn restart_from_config(&self) -> Result<ProxyRuntimeStatus, String> {
        let listeners = self.inner.config.snapshot().listeners;
        self.restart(listeners).await
    }

    pub async fn restart_single(&self, port: u16) -> Result<ProxyRuntimeStatus, String> {
        let host: IpAddr = DEFAULT_HOST.parse().expect("valid default host");
        self.restart(vec![ListenerConfig { host, port }]).await
    }

    pub async fn stop(&self) -> Result<(), String> {
        let _guard = self.inner.lifecycle.lock().await;
        if self.stop_internal().await {
            info!("proxy stopped");
        }
        let status = self.status().await;
        self.emit_status(&status);
        Ok(())
    }

    /// 保存监听配置；运行中会立即按新配置重启，失败时回滚到原监听。
    pub async fn save_listeners(
        &self,
        inputs: Vec<ListenerInput>,
    ) -> Result<(ProxyRuntimeStatus, bool), String> {
        let next = config::validate_listeners(inputs)?;
        let _guard = self.inner.lifecycle.lock().await;
        let current: Vec<ListenerConfig> = {
            let runtime = self.inner.runtime.lock().await;
            runtime
                .listeners
                .iter()
                .map(|listener| listener.config.clone())
                .collect()
        };
        let was_running = !current.is_empty();
        let changed = current != next;
        let mut restarted = false;

        if was_running && changed {
            self.stop_internal().await;
            if let Err(error) = self.start_internal(&next).await {
                let rollback = self.start_internal(&current).await;
                let status = self.status().await;
                self.emit_status(&status);
                return Err(rollback_message(
                    "新配置启动失败",
                    &error,
                    rollback.err().as_deref(),
                ));
            }
            restarted = true;
        }

        if let Err(error) = self.inner.config.replace(next) {
            if restarted {
                self.stop_internal().await;
                let rollback = self.start_internal(&current).await;
                let status = self.status().await;
                self.emit_status(&status);
                return Err(rollback_message(
                    "保存监听配置失败",
                    &error,
                    rollback.err().as_deref(),
                ));
            }
            return Err(format!("保存监听配置失败: {error}"));
        }

        let status = self.status().await;
        self.emit_status(&status);
        Ok((status, restarted))
    }

    /// 网络设置变更后按当前监听重建上游连接器（运行时快照由调用方先行替换）。
    /// 监听未运行时为空操作；失败时监听处于停止状态，调用方恢复旧快照后再次调用本方法回滚。
    pub async fn apply_network_restart(&self) -> Result<(), String> {
        let _guard = self.inner.lifecycle.lock().await;
        let listeners: Vec<ListenerConfig> = {
            let runtime = self.inner.runtime.lock().await;
            runtime
                .listeners
                .iter()
                .map(|listener| listener.config.clone())
                .collect()
        };
        if listeners.is_empty() {
            return Ok(());
        }
        self.stop_internal().await;
        self.start_internal(&listeners).await?;
        let status = self.status().await;
        self.emit_status(&status);
        info!(
            listeners = listeners.len(),
            "proxy restarted for network settings"
        );
        Ok(())
    }

    pub async fn is_running(&self) -> bool {
        !self.inner.runtime.lock().await.listeners.is_empty()
    }

    async fn start(&self, listeners: Vec<ListenerConfig>) -> Result<ProxyRuntimeStatus, String> {
        let _guard = self.inner.lifecycle.lock().await;
        {
            let runtime = self.inner.runtime.lock().await;
            if !runtime.listeners.is_empty() {
                return Err("proxy is already running".to_string());
            }
        }
        self.start_internal(&listeners).await?;
        let status = self.status().await;
        self.emit_status(&status);
        info!(
            listeners = listeners.len(),
            port = status.port,
            "proxy started"
        );
        Ok(status)
    }

    async fn restart(&self, listeners: Vec<ListenerConfig>) -> Result<ProxyRuntimeStatus, String> {
        let _guard = self.inner.lifecycle.lock().await;
        self.stop_internal().await;
        self.start_internal(&listeners).await?;
        let status = self.status().await;
        self.emit_status(&status);
        info!(
            listeners = listeners.len(),
            port = status.port,
            "proxy restarted"
        );
        Ok(status)
    }

    fn emit_status(&self, status: &ProxyRuntimeStatus) {
        let payload = serde_json::json!({
            "running": status.running,
            "port": status.port,
            "listeners": status.listeners,
        });
        (self.inner.emit)(events::PROXY_STATUS_CHANGED, payload);
    }

    #[cfg(test)]
    pub(crate) async fn start_for_test(
        &self,
        listeners: Vec<ListenerConfig>,
    ) -> Result<ProxyRuntimeStatus, String> {
        let _guard = self.inner.lifecycle.lock().await;
        self.start_internal(&listeners).await?;
        let status = self.status().await;
        self.emit_status(&status);
        Ok(status)
    }
}

fn rollback_message(action: &str, error: &str, rollback_error: Option<&str>) -> String {
    match rollback_error {
        Some(rollback_error) => {
            format!("{action}，且原监听恢复失败: {error}; 回滚错误: {rollback_error}")
        }
        None => format!("{action}，已恢复原监听: {error}"),
    }
}

#[cfg(test)]
mod tests;
#[cfg(test)]
mod tests_auth;
#[cfg(test)]
mod tests_behavior;
#[cfg(test)]
mod tests_pipeline;
#[cfg(test)]
mod tests_pipeline_receive;
#[cfg(test)]
mod tests_pipeline_request;
#[cfg(test)]
mod tests_sse;

#[cfg(test)]
mod tests_plugin;
#[cfg(test)]
mod tests_session;
#[cfg(test)]
#[path = "manager/tests_ws/mod.rs"]
mod tests_ws;

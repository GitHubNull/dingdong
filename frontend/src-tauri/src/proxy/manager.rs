use std::net::IpAddr;
use std::sync::Arc;
use std::time::{Duration, Instant};

use chrono::{SecondsFormat, Utc};
use hudsucker::Proxy;
use serde::Serialize;
use tokio::net::TcpListener;
use tokio::sync::{oneshot, Mutex};
use tokio::task::JoinHandle;
use tracing::{error, info, warn};

use crate::cert::CertManager;
use crate::db::Db;
use crate::events::{self, EventSink};
use crate::intercept::InterceptState;
use crate::plugin::PluginRuntime;

use super::authority::CaAuthority;
use super::config::{
    self, ListenerConfig, ListenerInput, ProxyConfig, ProxyConfigStore, DEFAULT_HOST,
};
use super::handler::{CaptureHandler, CaptureState};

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
    config: Arc<ProxyConfigStore>,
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

impl ProxyManager {
    pub fn new(
        db: Db,
        cert: Arc<CertManager>,
        emit: EventSink,
        intercept: Arc<InterceptState>,
        plugins: Arc<PluginRuntime>,
        config: Arc<ProxyConfigStore>,
    ) -> Self {
        Self {
            inner: Arc::new(Inner {
                db,
                cert,
                emit,
                intercept,
                plugins,
                config,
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

    async fn start_internal(&self, listeners: &[ListenerConfig]) -> Result<(), String> {
        if listeners.is_empty() {
            return Err("至少需要一个监听地址".to_string());
        }

        let mut bound = Vec::with_capacity(listeners.len());
        for listener_config in listeners {
            let address = listener_config.socket_addr();
            let listener = TcpListener::bind(address)
                .await
                .map_err(|error| format!("监听 {} 失败: {error}", listener_config.display()))?;
            let actual_port = listener
                .local_addr()
                .map_err(|error| {
                    format!("读取监听地址 {} 失败: {error}", listener_config.display())
                })?
                .port();
            bound.push((listener_config.clone(), listener, actual_port));
        }

        let authority = CaAuthority::new(self.inner.cert.ca_pem(), self.inner.cert.key_pem())?;
        let ws_sessions = super::ws_handler::WsSessionRegistry::new();
        let provider = hudsucker::rustls::crypto::ring::default_provider();
        let upstream = super::upstream::connectors(provider)?;
        let mut prepared = Vec::with_capacity(bound.len());
        for (listener_config, listener, actual_port) in bound {
            let capture_state = Arc::new(CaptureState {
                db: self.inner.db.clone(),
                emit: Arc::clone(&self.inner.emit),
                cert: Arc::clone(&self.inner.cert),
                intercept: Arc::clone(&self.inner.intercept),
                plugins: Arc::clone(&self.inner.plugins),
                proxy_port: actual_port,
                ws_sessions: ws_sessions.clone(),
                ws_intercept_wait: super::ws_handler::DEFAULT_WS_INTERCEPT_WAIT,
            });
            let handler = CaptureHandler::new(Arc::clone(&capture_state));
            let ws_handler = super::ws_handler::WsCaptureHandler::new(capture_state);
            let (shutdown_tx, shutdown_rx) = oneshot::channel();
            let proxy = Proxy::builder()
                .with_listener(listener)
                .with_ca(authority.clone())
                .with_http_connector(upstream.http.clone())
                .with_http_handler(handler)
                .with_websocket_handler(ws_handler)
                .with_websocket_connector(upstream.websocket.clone())
                .with_graceful_shutdown(async move {
                    let _ = shutdown_rx.await;
                })
                .build()
                .map_err(|error| format!("failed to build proxy: {error}"))?;
            prepared.push((listener_config, actual_port, shutdown_tx, proxy));
        }

        let mut runtimes = Vec::with_capacity(prepared.len());
        for (listener_config, actual_port, shutdown, proxy) in prepared {
            let task = tokio::spawn(async move {
                if let Err(error) = proxy.start().await {
                    error!(%error, port = actual_port, "proxy listener stopped with error");
                }
            });
            runtimes.push(ListenerRuntime {
                config: listener_config,
                actual_port,
                shutdown,
                task,
            });
        }

        let mut runtime = self.inner.runtime.lock().await;
        runtime.started_at = Some(Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true));
        runtime.listeners = runtimes;
        Ok(())
    }

    async fn stop_internal(&self) -> bool {
        let listeners = {
            let mut runtime = self.inner.runtime.lock().await;
            runtime.started_at = None;
            std::mem::take(&mut runtime.listeners)
        };
        if listeners.is_empty() {
            return false;
        }

        let deadline = Instant::now() + Duration::from_secs(3);
        let mut tasks = Vec::with_capacity(listeners.len());
        for listener in listeners {
            let _ = listener.shutdown.send(());
            tasks.push(listener.task);
        }
        for mut task in tasks {
            let remaining = deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() {
                task.abort();
                continue;
            }
            match tokio::time::timeout(remaining, &mut task).await {
                Ok(Err(error)) => warn!(%error, "proxy listener join failed"),
                Ok(Ok(())) => {}
                Err(_) => {
                    warn!("proxy listener did not stop within deadline; aborting task");
                    task.abort();
                }
            }
        }
        true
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
mod tests_plugin;
#[cfg(test)]
#[path = "manager/tests_ws/mod.rs"]
mod tests_ws;

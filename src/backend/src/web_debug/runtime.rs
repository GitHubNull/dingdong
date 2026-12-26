//! CLI 接入服务运行期管理：启停、配置切换（reconcile）、bootstrap 文件写入与清理。

use std::net::{IpAddr, SocketAddr};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use serde::Serialize;
use tauri::AppHandle;
use tokio::net::TcpListener;
use tokio::sync::oneshot;
use tokio::task::JoinHandle;

use crate::settings::{CliSettings, CliSettingsStore};
use crate::utils::config_io::write_bytes_atomic;

use super::config::{resolve, EffectiveCliConfig, DEV_DEFAULT_ENABLED};
use super::server::{self, ServerAuth};
use super::{generate_token, legacy_bootstrap_path, runtime_bootstrap_path};

const STOP_TIMEOUT: Duration = Duration::from_secs(3);
const RUNTIME_BOOTSTRAP_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliRuntimeSnapshot {
    pub running: bool,
    pub bound_addr: Option<String>,
    pub error: Option<String>,
    pub enabled: bool,
    pub enabled_source: String,
    pub effective_host: String,
    pub effective_port: u16,
    pub remote_enabled: bool,
    pub build_profile: String,
    pub env_override: bool,
}

struct RunningServer {
    bound_addr: SocketAddr,
    shutdown: Option<oneshot::Sender<()>>,
    task: JoinHandle<()>,
    bootstrap_files: Vec<PathBuf>,
}

struct RuntimeInner {
    effective: EffectiveCliConfig,
    running: Option<RunningServer>,
    error: Option<String>,
}

pub struct CliRuntime {
    settings_store: Arc<CliSettingsStore>,
    config_dir: PathBuf,
    op: tokio::sync::Mutex<()>,
    inner: Mutex<RuntimeInner>,
}

#[derive(Serialize)]
struct RuntimeBootstrap {
    version: u32,
    host: String,
    port: u16,
    token: String,
    pid: u32,
    #[serde(rename = "startedAt")]
    started_at: String,
}

#[derive(Serialize)]
struct LegacyBootstrap {
    token: String,
    port: u16,
}

impl CliRuntime {
    pub fn new(settings_store: Arc<CliSettingsStore>, config_dir: PathBuf) -> Self {
        let settings = settings_store.snapshot();
        let effective = resolve(&settings, DEV_DEFAULT_ENABLED, &env_lookup);
        Self {
            settings_store,
            config_dir,
            op: tokio::sync::Mutex::new(()),
            inner: Mutex::new(RuntimeInner {
                effective,
                running: None,
                error: None,
            }),
        }
    }

    pub fn snapshot(&self) -> CliRuntimeSnapshot {
        let inner = self.lock_inner();
        let effective = &inner.effective;
        CliRuntimeSnapshot {
            running: inner.running.is_some(),
            bound_addr: inner
                .running
                .as_ref()
                .map(|server| server.bound_addr.to_string()),
            error: inner.error.clone(),
            enabled: effective.enabled,
            enabled_source: effective.enabled_source.to_string(),
            effective_host: effective.bind_host(),
            effective_port: effective.listen_port,
            remote_enabled: effective.remote_enabled,
            build_profile: if cfg!(debug_assertions) {
                "dev"
            } else {
                "release"
            }
            .to_string(),
            env_override: effective.env_override,
        }
    }

    pub async fn start(self: &Arc<Self>, app: AppHandle) {
        let _guard = self.op.lock().await;
        let effective = { self.lock_inner().effective.clone() };
        self.stop_locked().await;
        if let Err(error) = self.start_locked(&app, effective).await {
            tracing::error!(%error, "failed to start cli server");
        }
    }

    pub async fn update_settings(
        self: &Arc<Self>,
        app: AppHandle,
        settings: CliSettings,
    ) -> Result<CliSettings, String> {
        let _guard = self.op.lock().await;
        self.update_locked(&app, settings).await
    }

    pub async fn rotate_token(
        self: &Arc<Self>,
        app: AppHandle,
    ) -> Result<(String, CliSettings), String> {
        let _guard = self.op.lock().await;
        let token = generate_token();
        let current = self.settings_store.snapshot();
        let settings = CliSettings {
            remote_token: token.clone(),
            ..current
        };
        let saved = self.update_locked(&app, settings).await?;
        Ok((token, saved))
    }

    /// 由 HTTP 控制面自身调用：校验并落盘后异步重启监听，避免在旧监听请求中等待自身关闭。
    pub fn update_settings_detached(
        self: &Arc<Self>,
        app: AppHandle,
        settings: CliSettings,
    ) -> Result<CliSettings, String> {
        let normalized = settings.normalized()?;
        let old_settings = self.settings_store.snapshot();
        let old_effective = { self.lock_inner().effective.clone() };
        let new_effective = resolve(&normalized, DEV_DEFAULT_ENABLED, &env_lookup);
        self.settings_store.replace(normalized.clone())?;
        {
            let mut inner = self.lock_inner();
            inner.effective = new_effective.clone();
            inner.error = None;
        }
        let runtime = Arc::clone(self);
        tauri::async_runtime::spawn(async move {
            let _guard = runtime.op.lock().await;
            runtime.stop_locked().await;
            if let Err(error) = runtime.start_locked(&app, new_effective).await {
                tracing::error!(%error, "deferred cli settings apply failed; rolling back");
                runtime.stop_locked().await;
                let _ = runtime.settings_store.replace(old_settings);
                if let Err(rollback) = runtime.start_locked(&app, old_effective).await {
                    tracing::error!(%rollback, "failed to restore cli listener after deferred apply failure");
                }
            }
        });
        Ok(normalized)
    }

    pub fn rotate_token_detached(self: &Arc<Self>, app: AppHandle) -> Result<String, String> {
        let token = generate_token();
        let current = self.settings_store.snapshot();
        let settings = CliSettings {
            remote_token: token.clone(),
            ..current
        };
        self.update_settings_detached(app, settings)?;
        Ok(token)
    }

    /// 进程退出时的同步清理：中止服务任务并删除 bootstrap 文件。
    pub fn cleanup_sync(&self) {
        let running = {
            let mut inner = self.lock_inner();
            inner.running.take()
        };
        if let Some(mut running) = running {
            if let Some(shutdown) = running.shutdown.take() {
                let _ = shutdown.send(());
            }
            running.task.abort();
            remove_files(&running.bootstrap_files);
        }
    }

    async fn update_locked(
        &self,
        app: &AppHandle,
        settings: CliSettings,
    ) -> Result<CliSettings, String> {
        let normalized = settings.normalized()?;
        let old_effective = { self.lock_inner().effective.clone() };
        let new_effective = resolve(&normalized, DEV_DEFAULT_ENABLED, &env_lookup);
        self.stop_locked().await;
        if let Err(error) = self.start_locked(app, new_effective).await {
            self.stop_locked().await;
            let rollback_error = self.start_locked(app, old_effective.clone()).await.err();
            let mut inner = self.lock_inner();
            inner.effective = old_effective;
            inner.error = Some(match rollback_error {
                Some(rollback) => format!("{error}; 恢复旧监听失败: {rollback}"),
                None => error.clone(),
            });
            return Err(error);
        }
        if let Err(save_error) = self.settings_store.replace(normalized.clone()) {
            self.stop_locked().await;
            if let Err(rollback) = self.start_locked(app, old_effective).await {
                tracing::error!(%rollback, "failed to restore cli listener after save failure");
            }
            self.lock_inner().error = Some(save_error.clone());
            return Err(save_error);
        }
        Ok(normalized)
    }

    async fn start_locked(
        &self,
        app: &AppHandle,
        effective: EffectiveCliConfig,
    ) -> Result<(), String> {
        {
            let mut inner = self.lock_inner();
            inner.effective = effective.clone();
            inner.error = None;
        }
        if !effective.enabled {
            return Ok(());
        }
        let bind_host = effective.bind_host();
        let ip = bind_host
            .parse::<IpAddr>()
            .map_err(|error| format!("无效的监听地址 {bind_host}: {error}"))?;
        let address = SocketAddr::new(ip, effective.listen_port);
        let listener = match TcpListener::bind(address).await {
            Ok(listener) => listener,
            Err(error) => {
                let message = format!("CLI 监听 {address} 失败: {error}");
                self.lock_inner().error = Some(message.clone());
                return Err(message);
            }
        };
        let port = match listener.local_addr() {
            Ok(addr) => addr.port(),
            Err(error) => {
                let message = error.to_string();
                self.lock_inner().error = Some(message.clone());
                return Err(message);
            }
        };
        if effective.remote_enabled && !effective.token_valid() {
            tracing::warn!(
                "remote CLI access requested without valid token; listening on loopback only"
            );
        }
        let bootstrap_token = generate_token();
        let bootstrap_files = match self.write_bootstrap_files(&effective, port, &bootstrap_token) {
            Ok(files) => files,
            Err(error) => {
                self.lock_inner().error = Some(error.clone());
                return Err(error);
            }
        };
        let auth = ServerAuth {
            bootstrap_token,
            remote_enabled: effective.remote_enabled,
            remote_token: effective.remote_token.clone(),
        };
        let (shutdown_tx, shutdown_rx) = oneshot::channel();
        let app_for_task = app.clone();
        let task = tokio::spawn(async move {
            if let Err(error) = server::serve(app_for_task, listener, auth, shutdown_rx).await {
                tracing::error!(%error, "cli server stopped with error");
            }
        });
        let bound_addr = listener_addr(&bind_host, port);
        let mut inner = self.lock_inner();
        inner.running = Some(RunningServer {
            bound_addr,
            shutdown: Some(shutdown_tx),
            task,
            bootstrap_files,
        });
        Ok(())
    }

    async fn stop_locked(&self) {
        let running = {
            let mut inner = self.lock_inner();
            inner.running.take()
        };
        let Some(mut running) = running else {
            return;
        };
        if let Some(shutdown) = running.shutdown.take() {
            let _ = shutdown.send(());
        }
        if tokio::time::timeout(STOP_TIMEOUT, &mut running.task)
            .await
            .is_err()
        {
            running.task.abort();
        }
        remove_files(&running.bootstrap_files);
    }

    fn write_bootstrap_files(
        &self,
        effective: &EffectiveCliConfig,
        port: u16,
        token: &str,
    ) -> Result<Vec<PathBuf>, String> {
        let mut files = Vec::new();
        let runtime_path = runtime_bootstrap_path(&self.config_dir);
        let runtime = RuntimeBootstrap {
            version: RUNTIME_BOOTSTRAP_VERSION,
            host: effective.connect_host(),
            port,
            token: token.to_string(),
            pid: std::process::id(),
            started_at: chrono::Utc::now().to_rfc3339(),
        };
        let bytes = serde_json::to_vec(&runtime).map_err(|error| error.to_string())?;
        write_bytes_atomic(&runtime_path, &bytes)?;
        files.push(runtime_path);
        if let Some(legacy_path) = legacy_bootstrap_path() {
            let legacy = LegacyBootstrap {
                token: token.to_string(),
                port,
            };
            let bytes = serde_json::to_vec(&legacy).map_err(|error| error.to_string())?;
            if let Err(error) = write_bytes_atomic(&legacy_path, &bytes) {
                remove_files(&files);
                return Err(error);
            }
            files.push(legacy_path);
        }
        Ok(files)
    }

    fn lock_inner(&self) -> MutexGuard<'_, RuntimeInner> {
        self.inner
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn env_lookup(key: &str) -> Option<String> {
    std::env::var(key).ok()
}

fn remove_files(files: &[PathBuf]) {
    for path in files {
        let _ = std::fs::remove_file(path);
    }
}

fn listener_addr(host: &str, port: u16) -> SocketAddr {
    host.parse::<IpAddr>()
        .map(|ip| SocketAddr::new(ip, port))
        .unwrap_or_else(|_| SocketAddr::new(IpAddr::V4(std::net::Ipv4Addr::LOCALHOST), port))
}

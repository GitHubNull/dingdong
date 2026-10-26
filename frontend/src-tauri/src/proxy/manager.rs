use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use chrono::{SecondsFormat, Utc};
use hudsucker::Proxy;
use tauri::{AppHandle, Emitter};
use tokio::net::TcpListener;
use tokio::sync::{oneshot, Mutex};
use tokio::task::JoinHandle;
use tracing::{error, info, warn};

use crate::cert::CertManager;
use crate::db::Db;
use crate::events;
use crate::intercept::InterceptState;

use super::authority::CaAuthority;
use super::handler::{CaptureHandler, CaptureState};

#[derive(Clone)]
pub struct ProxyManager {
    inner: Arc<Inner>,
}

struct Inner {
    db: Db,
    cert: Arc<CertManager>,
    app: AppHandle,
    intercept: Arc<InterceptState>,
    runtime: Mutex<Runtime>,
}

struct Runtime {
    running: bool,
    port: u16,
    started_at: Option<String>,
    shutdown: Option<oneshot::Sender<()>>,
    task: Option<JoinHandle<()>>,
}

#[derive(Debug, Clone)]
pub struct ProxyRuntimeStatus {
    pub running: bool,
    pub port: u16,
    pub started_at: Option<String>,
}

impl ProxyManager {
    pub fn new(
        db: Db,
        cert: Arc<CertManager>,
        app: AppHandle,
        intercept: Arc<InterceptState>,
    ) -> Self {
        Self {
            inner: Arc::new(Inner {
                db,
                cert,
                app,
                intercept,
                runtime: Mutex::new(Runtime {
                    running: false,
                    port: 0,
                    started_at: None,
                    shutdown: None,
                    task: None,
                }),
            }),
        }
    }

    pub async fn status(&self) -> ProxyRuntimeStatus {
        let runtime = self.inner.runtime.lock().await;
        ProxyRuntimeStatus {
            running: runtime.running,
            port: runtime.port,
            started_at: runtime.started_at.clone(),
        }
    }

    pub async fn start(&self, port: u16) -> Result<u16, String> {
        let mut runtime = self.inner.runtime.lock().await;
        if runtime.running {
            return Err("proxy is already running".to_string());
        }

        let listener = TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], port)))
            .await
            .map_err(|error| format!("failed to bind proxy port {port}: {error}"))?;
        let actual_port = listener
            .local_addr()
            .map_err(|error| format!("failed to read proxy address: {error}"))?
            .port();

        let authority = CaAuthority::new(self.inner.cert.ca_pem(), self.inner.cert.key_pem())?;
        let handler = CaptureHandler::new(Arc::new(CaptureState {
            db: self.inner.db.clone(),
            emit: events::app_event_sink(self.inner.app.clone()),
            cert: Arc::clone(&self.inner.cert),
            intercept: Arc::clone(&self.inner.intercept),
            proxy_port: actual_port,
        }));
        let provider = hudsucker::rustls::crypto::ring::default_provider();
        let connector = super::upstream::connector(provider)?;
        let (shutdown_tx, shutdown_rx) = oneshot::channel();

        let proxy = Proxy::builder()
            .with_listener(listener)
            .with_ca(authority)
            .with_http_connector(connector)
            .with_http_handler(handler)
            .with_graceful_shutdown(async move {
                let _ = shutdown_rx.await;
            })
            .build()
            .map_err(|error| format!("failed to build proxy: {error}"))?;

        let task = tokio::spawn(async move {
            if let Err(error) = proxy.start().await {
                error!(%error, "proxy server stopped with error");
            }
        });
        let started_at = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
        runtime.running = true;
        runtime.port = actual_port;
        runtime.started_at = Some(started_at);
        runtime.shutdown = Some(shutdown_tx);
        runtime.task = Some(task);
        drop(runtime);

        self.emit_status(true, actual_port);
        info!(port = actual_port, "proxy started");
        Ok(actual_port)
    }

    pub async fn stop(&self) -> Result<(), String> {
        let (shutdown, task) = {
            let mut runtime = self.inner.runtime.lock().await;
            if !runtime.running {
                return Ok(());
            }
            runtime.running = false;
            runtime.port = 0;
            runtime.started_at = None;
            (runtime.shutdown.take(), runtime.task.take())
        };

        if let Some(shutdown) = shutdown {
            let _ = shutdown.send(());
        }
        if let Some(mut task) = task {
            match tokio::time::timeout(Duration::from_secs(3), &mut task).await {
                Ok(Err(error)) => warn!(%error, "proxy task join failed"),
                Ok(Ok(())) => {}
                Err(_) => {
                    warn!("proxy did not stop within 3s; aborting task");
                    task.abort();
                }
            }
        }

        self.emit_status(false, 0);
        info!("proxy stopped");
        Ok(())
    }

    pub async fn restart(&self, port: u16) -> Result<u16, String> {
        self.stop().await?;
        self.start(port).await
    }

    fn emit_status(&self, running: bool, port: u16) {
        let payload = serde_json::json!({ "running": running, "port": port });
        if let Err(error) = self.inner.app.emit(events::PROXY_STATUS_CHANGED, payload) {
            warn!(%error, "failed to emit proxy status");
        }
    }
}

#[cfg(test)]
mod tests;

use std::sync::Arc;
use std::time::{Duration, Instant};

use chrono::{SecondsFormat, Utc};
use hudsucker::Proxy;
use tokio::net::TcpListener;
use tokio::sync::oneshot;
use tracing::{error, warn};

use crate::proxy::authority::CaAuthority;
use crate::proxy::config::ListenerConfig;
use crate::proxy::handler::{CaptureHandler, CaptureState};

use super::{ListenerRuntime, ProxyManager};

impl ProxyManager {
    pub(super) async fn start_internal(&self, listeners: &[ListenerConfig]) -> Result<(), String> {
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
        let ws_sessions = crate::proxy::ws_handler::WsSessionRegistry::new();
        let network_runtime = self.inner.network.snapshot();
        let upstream = crate::proxy::upstream::connectors(Arc::clone(&network_runtime));
        let mut client_builder =
            hyper_util::client::legacy::Builder::new(hyper_util::rt::TokioExecutor::new());
        if !network_runtime.http1_keep_alive {
            client_builder.pool_max_idle_per_host(0);
        }
        let network_bridge = Arc::new(crate::proxy::handler::NetworkBridge::new(
            Arc::clone(&self.inner.network),
            Arc::clone(&self.inner.scope),
        ));
        let mut prepared = Vec::with_capacity(bound.len());
        self.inner.proxy_auto.ensure_sweeper();
        for (listener_config, listener, actual_port) in bound {
            let capture_state = Arc::new(CaptureState {
                db: self.inner.db.clone(),
                network_bridge: Arc::clone(&network_bridge),
                emit: Arc::clone(&self.inner.emit),
                cert: Arc::clone(&self.inner.cert),
                intercept: Arc::clone(&self.inner.intercept),
                plugins: Arc::clone(&self.inner.plugins),
                traffic: Arc::clone(&self.inner.traffic),
                mock: Arc::clone(&self.inner.mock),
                proxy_auto: Arc::clone(&self.inner.proxy_auto),
                scope: Arc::clone(&self.inner.scope),
                session: Arc::clone(&self.inner.session),
                environment: Arc::clone(&self.inner.environment),
                pipeline: Arc::clone(&self.inner.pipeline),
                authz: self.inner.authz.clone(),
                proxy_port: actual_port,
                ws_sessions: ws_sessions.clone(),
                ws_intercept_wait: crate::proxy::ws_handler::DEFAULT_WS_INTERCEPT_WAIT,
            });
            let handler = CaptureHandler::new(Arc::clone(&capture_state));
            let ws_handler = crate::proxy::ws_handler::WsCaptureHandler::new(capture_state);
            let (shutdown_tx, shutdown_rx) = oneshot::channel();
            let proxy = Proxy::builder()
                .with_listener(listener)
                .with_ca(authority.clone())
                .with_http_connector(upstream.http.clone())
                .with_http_handler(handler)
                .with_websocket_handler(ws_handler)
                .with_websocket_connector(upstream.websocket.clone())
                .with_client(client_builder.clone())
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

    pub(super) async fn stop_internal(&self) -> bool {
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
}

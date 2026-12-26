//! HTTP/WebSocket bridge implementation with cached discovery (5-minute TTL, self-healing).

use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use tokio_tungstenite::connect_async;
use tokio_tungstenite::tungstenite::Message;

use super::Bridge;
use crate::client::Client;
use crate::discovery::{discover, Discovery, Env, Overrides};
use crate::error::{CliError, ErrorKind};
use crate::watch::{auth_frame, matches_filter, ws_url};

const DISCOVERY_TTL: Duration = Duration::from_secs(300);

struct CachedConnection {
    discovery: Discovery,
    client: Client,
    resolved_at: Instant,
}

/// Bridge backed by the Dingdong CLI control plane (`/invoke`, `/capabilities`, `/events`).
pub struct HttpBridge {
    overrides: Overrides,
    env: Env,
    cwd: PathBuf,
    timeout: Duration,
    cache: Mutex<Option<CachedConnection>>,
}

impl HttpBridge {
    pub fn new(overrides: Overrides, env: Env, cwd: PathBuf, timeout: Duration) -> Self {
        Self {
            overrides,
            env,
            cwd,
            timeout,
            cache: Mutex::new(None),
        }
    }

    fn connection(&self) -> Result<(Discovery, Client), CliError> {
        {
            let cache = self.cache.lock().expect("discovery cache poisoned");
            if let Some(cached) = cache.as_ref() {
                if cached.resolved_at.elapsed() < DISCOVERY_TTL {
                    return Ok((cached.discovery.clone(), cached.client.clone()));
                }
            }
        }
        let discovery = discover(&self.overrides, &self.env, &self.cwd)?;
        let client = Client::new(&discovery.endpoint, discovery.token.clone(), self.timeout)?;
        let mut cache = self.cache.lock().expect("discovery cache poisoned");
        *cache = Some(CachedConnection {
            discovery: discovery.clone(),
            client: client.clone(),
            resolved_at: Instant::now(),
        });
        Ok((discovery, client))
    }

    fn invalidate(&self) {
        let mut cache = self.cache.lock().expect("discovery cache poisoned");
        *cache = None;
    }
}

impl Bridge for HttpBridge {
    async fn capabilities(&self) -> Result<Value, CliError> {
        let (_, client) = self.connection()?;
        match client.capabilities().await {
            Ok(value) => Ok(value),
            Err(error) => {
                if error.kind == ErrorKind::Connection {
                    self.invalidate();
                }
                Err(error)
            }
        }
    }

    async fn invoke(&self, name: &str, args: Value) -> Result<Value, CliError> {
        let (_, client) = self.connection()?;
        match client.invoke(name, args).await {
            Ok(value) => Ok(value),
            Err(error) => {
                if error.kind == ErrorKind::Connection {
                    self.invalidate();
                }
                Err(error)
            }
        }
    }

    async fn events_tail(&self, seconds: u64, filter: Vec<String>) -> Result<Value, CliError> {
        let (discovery, _) = self.connection()?;
        let url = ws_url(&discovery.endpoint)?;
        let (mut socket, _) =
            match tokio::time::timeout(self.timeout, connect_async(url.as_str())).await {
                Err(_) => {
                    self.invalidate();
                    return Err(CliError::timeout(format!(
                        "websocket connection timed out after {} ms",
                        self.timeout.as_millis()
                    )));
                }
                Ok(Ok(pair)) => pair,
                Ok(Err(error)) => {
                    self.invalidate();
                    return Err(CliError::connection_failed(format!(
                        "failed to connect websocket: {error}"
                    )));
                }
            };
        let send = socket.send(Message::Text(auth_frame(discovery.token.as_deref()).into()));
        match tokio::time::timeout(self.timeout, send).await {
            Err(_) => {
                self.invalidate();
                return Err(CliError::timeout(format!(
                    "websocket auth frame send timed out after {} ms",
                    self.timeout.as_millis()
                )));
            }
            Ok(Err(error)) => {
                return Err(CliError::connection_failed(format!(
                    "failed to send websocket auth frame: {error}"
                )));
            }
            Ok(Ok(())) => {}
        }
        let deadline = Instant::now() + Duration::from_secs(seconds);
        let mut events: Vec<Value> = Vec::new();
        loop {
            let remaining = deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() {
                break;
            }
            let next = match tokio::time::timeout(remaining, socket.next()).await {
                Ok(next) => next,
                Err(_) => break,
            };
            let Some(Ok(Message::Text(text))) = next else {
                if matches!(next, Some(Ok(Message::Close(_))) | None) {
                    break;
                }
                continue;
            };
            let parsed = serde_json::from_str::<Value>(text.as_str());
            let event_name = parsed
                .as_ref()
                .ok()
                .and_then(|value| value.get("event"))
                .and_then(Value::as_str);
            if !matches_filter(event_name, &filter) {
                continue;
            }
            match parsed {
                Ok(value) => events.push(value),
                Err(_) => events.push(json!({ "raw": text.trim() })),
            }
        }
        let _ = socket.close(None).await;
        Ok(json!({
            "events": events,
            "count": events.len(),
            "seconds": seconds,
        }))
    }
}

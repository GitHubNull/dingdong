//! WebSocket event streaming (`watch` subcommand).

use std::io::{self, Write};
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use tokio_tungstenite::connect_async;
use tokio_tungstenite::tungstenite::error::Error as WsError;
use tokio_tungstenite::tungstenite::Message;

use crate::client::error_from_http_status;
use crate::error::CliError;

/// Derive the `/events` WebSocket URL from an http(s) endpoint.
pub fn ws_url(endpoint: &str) -> Result<String, CliError> {
    let base = endpoint.trim().trim_end_matches('/');
    let ws_base = if let Some(rest) = base.strip_prefix("https://") {
        format!("wss://{rest}")
    } else if let Some(rest) = base.strip_prefix("http://") {
        format!("ws://{rest}")
    } else {
        return Err(CliError::connection(
            "invalid_endpoint",
            format!("endpoint must start with http:// or https://: {base}"),
        ));
    };
    Ok(format!("{ws_base}/events"))
}

/// Build the mandatory first text frame (`{"type":"auth","token":...}`).
pub fn auth_frame(token: Option<&str>) -> String {
    json!({ "type": "auth", "token": token.unwrap_or("") }).to_string()
}

/// Decide whether an event passes the optional `--event` filter.
pub fn matches_filter(event_name: Option<&str>, filter: &[String]) -> bool {
    if filter.is_empty() {
        return true;
    }
    match event_name {
        Some(name) => filter.iter().any(|item| item == name),
        None => false,
    }
}

pub struct WatchOptions {
    pub endpoint: String,
    pub token: Option<String>,
    pub filter: Vec<String>,
    pub max: Option<usize>,
    pub timeout: Duration,
}

fn map_connect_error(error: WsError) -> CliError {
    match error {
        WsError::Http(response) => {
            let status = response.status().as_u16();
            let mapped = error_from_http_status(status, response.body().as_deref().unwrap_or(&[]));
            if matches!(status, 401 | 403) {
                mapped
            } else {
                CliError::connection_failed(format!(
                    "websocket handshake failed (HTTP {status}): {}",
                    mapped.message
                ))
            }
        }
        WsError::Url(error) => CliError::connection(
            "invalid_endpoint",
            format!("invalid websocket URL: {error}"),
        ),
        other => CliError::connection_failed(format!("failed to connect websocket: {other}")),
    }
}

/// Connect to `/events`, authenticate, and stream matching events as NDJSON.
pub async fn run_watch<W: Write + ?Sized>(
    options: WatchOptions,
    writer: &mut W,
) -> Result<(), CliError> {
    if options.max == Some(0) {
        return Ok(());
    }
    let url = ws_url(&options.endpoint)?;
    let filter: Vec<String> = options
        .filter
        .iter()
        .map(|name| name.trim().to_string())
        .filter(|name| !name.is_empty())
        .collect();

    let (mut socket, _) =
        match tokio::time::timeout(options.timeout, connect_async(url.as_str())).await {
            Err(_) => {
                return Err(CliError::timeout(format!(
                    "websocket connection timed out after {} ms",
                    options.timeout.as_millis()
                )))
            }
            Ok(Ok(pair)) => pair,
            Ok(Err(error)) => return Err(map_connect_error(error)),
        };

    let frame = auth_frame(options.token.as_deref());
    socket
        .send(Message::Text(frame.into()))
        .await
        .map_err(|error| {
            CliError::connection_failed(format!("failed to send websocket auth frame: {error}"))
        })?;

    let mut emitted: usize = 0;
    let mut saw_event = false;
    loop {
        let next = if saw_event {
            socket.next().await
        } else {
            match tokio::time::timeout(options.timeout, socket.next()).await {
                Ok(next) => next,
                Err(_) => {
                    return Err(CliError::timeout(format!(
                        "timed out waiting for first websocket event after {} ms",
                        options.timeout.as_millis()
                    )))
                }
            }
        };
        let Some(message) = next else {
            return if saw_event {
                Ok(())
            } else {
                Err(CliError::auth(
                    "auth_failed",
                    "websocket closed before any event (authentication failed)",
                ))
            };
        };
        let message = match message {
            Ok(message) => message,
            Err(error) => {
                return if saw_event {
                    Err(CliError::connection_failed(format!(
                        "websocket read failed: {error}"
                    )))
                } else {
                    Err(CliError::auth(
                        "auth_failed",
                        format!("websocket closed before any event: {error}"),
                    ))
                };
            }
        };
        match message {
            Message::Text(text) => {
                saw_event = true;
                let text = text.as_str();
                let parsed = serde_json::from_str::<Value>(text);
                let event_name = parsed
                    .as_ref()
                    .ok()
                    .and_then(|value| value.get("event"))
                    .and_then(Value::as_str);
                if !matches_filter(event_name, &filter) {
                    continue;
                }
                let line = match &parsed {
                    Ok(value) => serde_json::to_string(value).map_err(|error| {
                        CliError::server(
                            "serialization_error",
                            format!("failed to serialize event: {error}"),
                        )
                    })?,
                    Err(_) => text.trim().replace(['\r', '\n'], " "),
                };
                match writeln!(writer, "{line}").and_then(|_| writer.flush()) {
                    Ok(()) => {}
                    Err(error) if error.kind() == io::ErrorKind::BrokenPipe => return Ok(()),
                    Err(error) => {
                        return Err(CliError::server(
                            "output_error",
                            format!("failed to write event output: {error}"),
                        ))
                    }
                }
                emitted += 1;
                if options.max == Some(emitted) {
                    let _ = socket.close(None).await;
                    return Ok(());
                }
            }
            Message::Close(frame) => {
                if !saw_event {
                    let reason = frame
                        .as_ref()
                        .map(|frame| frame.reason.as_str().trim().to_string())
                        .filter(|reason| !reason.is_empty());
                    let message = match reason {
                        Some(reason) => {
                            format!("websocket closed before any event: {reason}")
                        }
                        None => {
                            "websocket closed before any event (authentication failed)".to_string()
                        }
                    };
                    return Err(CliError::auth("auth_failed", message));
                }
                return Ok(());
            }
            Message::Ping(_) | Message::Pong(_) | Message::Binary(_) | Message::Frame(_) => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_ws_url_from_http_and_https() {
        assert_eq!(
            ws_url("http://127.0.0.1:1421").unwrap(),
            "ws://127.0.0.1:1421/events"
        );
        assert_eq!(
            ws_url("http://127.0.0.1:1421/").unwrap(),
            "ws://127.0.0.1:1421/events"
        );
        assert_eq!(
            ws_url("https://example.com:8443").unwrap(),
            "wss://example.com:8443/events"
        );
        assert_eq!(ws_url("ftp://example.com").unwrap_err().exit_code(), 4);
    }

    #[test]
    fn auth_frame_always_includes_token_field() {
        assert_eq!(
            auth_frame(Some("secret")),
            r#"{"type":"auth","token":"secret"}"#
        );
        assert_eq!(auth_frame(None), r#"{"type":"auth","token":""}"#);
    }

    #[test]
    fn filters_events_by_name() {
        let all: Vec<String> = Vec::new();
        assert!(matches_filter(Some("debug:ready"), &all));
        assert!(matches_filter(None, &all));

        let filter = vec![
            "request:captured".to_string(),
            "response:captured".to_string(),
        ];
        assert!(matches_filter(Some("request:captured"), &filter));
        assert!(!matches_filter(Some("debug:ready"), &filter));
        assert!(!matches_filter(None, &filter));
    }
}

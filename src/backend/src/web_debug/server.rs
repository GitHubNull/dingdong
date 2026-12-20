use std::{sync::Arc, time::Duration};

use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::{
        header::{
            ACCESS_CONTROL_ALLOW_HEADERS, ACCESS_CONTROL_ALLOW_METHODS,
            ACCESS_CONTROL_ALLOW_ORIGIN, AUTHORIZATION, HOST, ORIGIN, VARY,
        },
        HeaderMap, HeaderValue, StatusCode,
    },
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Listener};
use tokio::{net::TcpListener, sync::broadcast, time::timeout};

use super::commands;
use crate::events;

pub(crate) const EVENT_NAMES: [&str; 21] = [
    events::REQUEST_CAPTURED,
    events::RESPONSE_CAPTURED,
    events::PROXY_STATUS_CHANGED,
    events::INTERCEPT_STATUS_CHANGED,
    events::INTERCEPT_QUEUE_UPDATED,
    events::WEBSOCKET_SESSION_CAPTURED,
    events::WEBSOCKET_FRAME_CAPTURED,
    events::WEBSOCKET_SESSION_CLOSED,
    events::TRAFFIC_ENTRY_PROMOTED,
    // 入侵器事件为只读转发；progress 高频且 payload 较大，浏览器端带宽与内存自担
    events::INTRUDER_PROGRESS,
    events::INTRUDER_FINISHED,
    // 权限测试事件为只读转发
    events::AUTHZ_PROGRESS,
    events::AUTHZ_FINISHED,
    events::AUTHZ_TARGETS_CHANGED,
    // 高并发测试事件为只读转发；progress 高频且 payload 较大，浏览器端带宽与内存自担
    events::HAMMER_STATUS_CHANGED,
    events::HAMMER_PROGRESS,
    events::HAMMER_LOG,
    events::HAMMER_ISSUE,
    events::HAMMER_FINISHED,
    // 流水线实时调试（仅 listenLive 的 debug 节点）
    events::PIPELINE_DEBUG,
    // 流水线实时轨迹（pipeline_set_trace 开启后推送）
    events::PIPELINE_TRACE,
];

struct DebugState {
    app: AppHandle,
    token: String,
    port: u16,
    events: broadcast::Sender<DebugEvent>,
}

#[derive(Clone, Serialize)]
struct DebugEvent {
    event: String,
    payload: Value,
}

#[derive(Deserialize)]
struct InvokeRequest {
    name: String,
    #[serde(default = "empty_args")]
    args: Value,
}

#[derive(Deserialize)]
struct AuthMessage {
    #[serde(rename = "type")]
    kind: String,
    token: String,
}

pub async fn serve(app: AppHandle, listener: TcpListener, token: String) -> Result<(), String> {
    let port = listener
        .local_addr()
        .map_err(|error| error.to_string())?
        .port();
    let (events_tx, _) = broadcast::channel(256);
    register_event_bridge(&app, &events_tx);
    let state = Arc::new(DebugState {
        app,
        token,
        port,
        events: events_tx,
    });
    let router = Router::new()
        .route("/invoke", post(invoke).options(preflight))
        .route("/events", get(events_handler))
        .with_state(state);
    axum::serve(listener, router.into_make_service())
        .await
        .map_err(|error| error.to_string())
}

fn register_event_bridge(app: &AppHandle, sender: &broadcast::Sender<DebugEvent>) {
    for name in EVENT_NAMES {
        let sender = sender.clone();
        app.listen(name, move |event| {
            let payload = serde_json::from_str(event.payload())
                .unwrap_or_else(|_| Value::String(event.payload().to_string()));
            let _ = sender.send(DebugEvent {
                event: name.to_string(),
                payload,
            });
        });
    }
}

async fn preflight(State(state): State<Arc<DebugState>>, headers: HeaderMap) -> Response {
    let Some(origin) = allowed_origin(&headers) else {
        return StatusCode::FORBIDDEN.into_response();
    };
    if !valid_host(&headers, state.port) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let mut response = api_response(StatusCode::NO_CONTENT, origin, Value::Null);
    response.headers_mut().insert(
        ACCESS_CONTROL_ALLOW_METHODS,
        HeaderValue::from_static("POST, OPTIONS"),
    );
    response.headers_mut().insert(
        ACCESS_CONTROL_ALLOW_HEADERS,
        HeaderValue::from_static("authorization, content-type"),
    );
    response
}

async fn invoke(
    State(state): State<Arc<DebugState>>,
    headers: HeaderMap,
    Json(request): Json<InvokeRequest>,
) -> Response {
    let Some(origin) = allowed_origin(&headers) else {
        return StatusCode::FORBIDDEN.into_response();
    };
    if !valid_host(&headers, state.port) {
        return StatusCode::FORBIDDEN.into_response();
    }
    if !authorized(&headers, &state.token) {
        return api_response(
            StatusCode::UNAUTHORIZED,
            origin,
            json!({ "error": "unauthorized" }),
        );
    }
    if !commands::is_supported(&request.name) {
        return api_response(
            StatusCode::NOT_FOUND,
            origin,
            json!({ "error": "unsupported command" }),
        );
    }
    match commands::dispatch(state.app.clone(), &request.name, request.args).await {
        Ok(result) => api_response(StatusCode::OK, origin, result),
        Err(error) => api_response(
            StatusCode::UNPROCESSABLE_ENTITY,
            origin,
            json!({ "error": error }),
        ),
    }
}

async fn events_handler(
    State(state): State<Arc<DebugState>>,
    headers: HeaderMap,
    upgrade: WebSocketUpgrade,
) -> Response {
    if allowed_origin(&headers).is_none() || !valid_host(&headers, state.port) {
        return StatusCode::FORBIDDEN.into_response();
    }
    upgrade
        .on_upgrade(move |socket| handle_socket(socket, state))
        .into_response()
}

async fn handle_socket(mut socket: WebSocket, state: Arc<DebugState>) {
    let authenticated = match timeout(Duration::from_secs(5), socket.recv()).await {
        Ok(Some(Ok(Message::Text(text)))) => serde_json::from_str::<AuthMessage>(text.as_str())
            .map(|message| message.kind == "auth" && message.token == state.token)
            .unwrap_or(false),
        _ => false,
    };
    if !authenticated {
        let _ = socket.send(Message::Close(None)).await;
        return;
    }
    let ready = DebugEvent {
        event: "debug:ready".to_string(),
        payload: json!({}),
    };
    if send_event(&mut socket, &ready).await.is_err() {
        return;
    }
    if send_snapshots(&mut socket, &state).await.is_err() {
        return;
    }

    let mut receiver = state.events.subscribe();
    loop {
        tokio::select! {
            received = receiver.recv() => {
                match received {
                    Ok(event) => {
                        if send_event(&mut socket, &event).await.is_err() {
                            break;
                        }
                    }
                    Err(broadcast::error::RecvError::Lagged(_)) => break,
                    Err(broadcast::error::RecvError::Closed) => break,
                }
            }
            incoming = socket.recv() => {
                match incoming {
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Ok(_)) => {}
                    Some(Err(_)) => break,
                }
            }
        }
    }
}

async fn send_snapshots(socket: &mut WebSocket, state: &Arc<DebugState>) -> Result<(), String> {
    for (command, event) in [
        ("get_proxy_status", events::PROXY_STATUS_CHANGED),
        ("get_intercept_status", events::INTERCEPT_STATUS_CHANGED),
        ("get_intercept_queue", events::INTERCEPT_QUEUE_UPDATED),
    ] {
        let payload = commands::dispatch(state.app.clone(), command, json!({})).await?;
        send_event(
            socket,
            &DebugEvent {
                event: event.to_string(),
                payload,
            },
        )
        .await?;
    }
    Ok(())
}

async fn send_event(socket: &mut WebSocket, event: &DebugEvent) -> Result<(), String> {
    let message = serde_json::to_string(event).map_err(|error| error.to_string())?;
    socket
        .send(Message::Text(message.into()))
        .await
        .map_err(|error| error.to_string())
}

fn api_response(status: StatusCode, origin: &str, payload: Value) -> Response {
    let mut response = (status, Json(payload)).into_response();
    if let Ok(origin) = HeaderValue::from_str(origin) {
        response
            .headers_mut()
            .insert(ACCESS_CONTROL_ALLOW_ORIGIN, origin);
    }
    response
        .headers_mut()
        .insert(VARY, HeaderValue::from_static("origin"));
    response
}

pub(crate) fn valid_host(headers: &HeaderMap, port: u16) -> bool {
    let Some(host) = headers.get(HOST).and_then(|value| value.to_str().ok()) else {
        return false;
    };
    host == format!("127.0.0.1:{port}") || host == format!("localhost:{port}")
}

pub(crate) fn allowed_origin(headers: &HeaderMap) -> Option<&str> {
    let origin = headers.get(ORIGIN)?.to_str().ok()?;
    matches!(origin, "http://localhost:1420" | "http://127.0.0.1:1420").then_some(origin)
}

pub(crate) fn authorized(headers: &HeaderMap, token: &str) -> bool {
    headers
        .get(AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .map(|value| value == format!("Bearer {token}"))
        .unwrap_or(false)
}

fn empty_args() -> Value {
    json!({})
}

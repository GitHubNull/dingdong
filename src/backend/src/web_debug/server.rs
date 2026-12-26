use std::net::{IpAddr, SocketAddr};
use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        ConnectInfo, State,
    },
    http::{
        header::{
            ACCESS_CONTROL_ALLOW_HEADERS, ACCESS_CONTROL_ALLOW_METHODS,
            ACCESS_CONTROL_ALLOW_ORIGIN, VARY,
        },
        HeaderMap, HeaderValue, StatusCode,
    },
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::AppHandle;
use tokio::{
    net::TcpListener,
    sync::{broadcast, oneshot},
    time::timeout,
};

use super::{
    audit, capabilities, commands,
    event_bridge::{register_event_bridge, DebugEvent, BROWSER_EVENT_NAMES},
    policy::{self, PolicyInput, RequestMode},
};
use crate::events;

#[derive(Clone)]
pub(crate) struct ServerAuth {
    pub bootstrap_token: String,
    pub remote_enabled: bool,
    pub remote_token: String,
}

struct DebugState {
    app: AppHandle,
    auth: ServerAuth,
    port: u16,
    events: broadcast::Sender<DebugEvent>,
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

pub(crate) async fn serve(
    app: AppHandle,
    listener: TcpListener,
    auth: ServerAuth,
    shutdown: oneshot::Receiver<()>,
) -> Result<(), String> {
    let port = listener
        .local_addr()
        .map_err(|error| error.to_string())?
        .port();
    let (events_tx, _) = broadcast::channel(256);
    register_event_bridge(&app, &events_tx);
    let state = Arc::new(DebugState {
        app,
        auth,
        port,
        events: events_tx,
    });
    let router = Router::new()
        .route("/invoke", post(invoke).options(preflight))
        .route("/events", get(events_handler))
        .route("/capabilities", get(capabilities_handler))
        .with_state(state);
    axum::serve(
        listener,
        router.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(async move {
        let _ = shutdown.await;
    })
    .await
    .map_err(|error| error.to_string())
}

fn policy_input<'a>(state: &'a DebugState, peer: SocketAddr) -> PolicyInput<'a> {
    PolicyInput {
        peer_is_loopback: peer.ip().is_loopback(),
        port: state.port,
        bootstrap_token: &state.auth.bootstrap_token,
        remote_enabled: state.auth.remote_enabled,
        remote_token: &state.auth.remote_token,
    }
}

fn browser_origin<'a>(headers: &'a HeaderMap, input: &PolicyInput<'_>) -> Option<&'a str> {
    if input.peer_is_loopback {
        policy::allowed_origin(headers)
    } else {
        None
    }
}

async fn preflight(
    State(state): State<Arc<DebugState>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Response {
    let input = policy_input(&state, peer);
    let origin = browser_origin(&headers, &input);
    if origin.is_none() || !policy::valid_host(&headers, state.port) {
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
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(request): Json<InvokeRequest>,
) -> Response {
    let input = policy_input(&state, peer);
    let origin = browser_origin(&headers, &input);
    let mode = match policy::evaluate(&headers, &input) {
        Ok(mode) => mode,
        Err(deny) => {
            audit::log_denied(
                peer.ip(),
                !input.peer_is_loopback,
                Some(&request.name),
                deny.code(),
            );
            return api_response(
                StatusCode::from_u16(deny.status()).unwrap_or(StatusCode::FORBIDDEN),
                origin,
                json!({ "error": deny.message() }),
            );
        }
    };
    let supported = match mode {
        RequestMode::BrowserLegacy => commands::is_supported(&request.name),
        RequestMode::Cli => capabilities::is_allowed(&request.name),
    };
    if !supported {
        return api_response(
            StatusCode::NOT_FOUND,
            origin,
            json!({ "error": "unsupported command" }),
        );
    }
    if mode == RequestMode::Cli
        && !input.peer_is_loopback
        && capabilities::is_local_only(&request.name)
    {
        audit::log_denied(peer.ip(), true, Some(&request.name), "local_only");
        return api_response(
            StatusCode::FORBIDDEN,
            origin,
            json!({ "error": "command is local-only and cannot be called remotely" }),
        );
    }
    let started = Instant::now();
    match commands::dispatch(state.app.clone(), &request.name, request.args).await {
        Ok(result) => {
            audit::log_invoke(
                peer.ip(),
                !input.peer_is_loopback,
                &request.name,
                true,
                None,
                started.elapsed(),
            );
            api_response(StatusCode::OK, origin, result)
        }
        Err(error) => {
            audit::log_invoke(
                peer.ip(),
                !input.peer_is_loopback,
                &request.name,
                false,
                Some("command_failed"),
                started.elapsed(),
            );
            api_response(
                StatusCode::UNPROCESSABLE_ENTITY,
                origin,
                json!({ "error": error }),
            )
        }
    }
}

async fn capabilities_handler(
    State(state): State<Arc<DebugState>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Response {
    let input = policy_input(&state, peer);
    let origin = browser_origin(&headers, &input);
    if let Err(deny) = policy::evaluate(&headers, &input) {
        audit::log_denied(
            peer.ip(),
            !input.peer_is_loopback,
            Some("capabilities"),
            deny.code(),
        );
        return api_response(
            StatusCode::from_u16(deny.status()).unwrap_or(StatusCode::FORBIDDEN),
            origin,
            json!({ "error": deny.message() }),
        );
    }
    audit::log_invoke(
        peer.ip(),
        !input.peer_is_loopback,
        "capabilities",
        true,
        None,
        Duration::ZERO,
    );
    api_response(StatusCode::OK, origin, capabilities::catalog())
}

async fn events_handler(
    State(state): State<Arc<DebugState>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    upgrade: WebSocketUpgrade,
) -> Response {
    let input = policy_input(&state, peer);
    if let Err(deny) = policy::evaluate_events(&headers, &input) {
        audit::log_denied(
            peer.ip(),
            !input.peer_is_loopback,
            Some("events"),
            deny.code(),
        );
        return api_response(
            StatusCode::from_u16(deny.status()).unwrap_or(StatusCode::FORBIDDEN),
            browser_origin(&headers, &input),
            json!({ "error": deny.message() }),
        );
    }
    let peer_ip = peer.ip();
    let peer_is_loopback = input.peer_is_loopback;
    let browser_only = headers
        .get(axum::http::header::ORIGIN)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| !value.trim().is_empty());
    upgrade
        .on_upgrade(move |socket| {
            handle_socket(socket, state, peer_ip, peer_is_loopback, browser_only)
        })
        .into_response()
}

async fn handle_socket(
    mut socket: WebSocket,
    state: Arc<DebugState>,
    peer_ip: IpAddr,
    peer_is_loopback: bool,
    browser_only: bool,
) {
    let authenticated = match timeout(Duration::from_secs(5), socket.recv()).await {
        Ok(Some(Ok(Message::Text(text)))) => serde_json::from_str::<AuthMessage>(text.as_str())
            .map(|message| {
                if message.kind != "auth" {
                    return false;
                }
                let input = PolicyInput {
                    peer_is_loopback,
                    port: state.port,
                    bootstrap_token: &state.auth.bootstrap_token,
                    remote_enabled: state.auth.remote_enabled,
                    remote_token: &state.auth.remote_token,
                };
                policy::ws_auth_token_allowed(&message.token, peer_is_loopback, &input)
            })
            .unwrap_or(false),
        _ => false,
    };
    if !authenticated {
        audit::log_denied(
            peer_ip,
            !peer_is_loopback,
            Some("events.auth"),
            "unauthorized",
        );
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
                        if browser_only && !BROWSER_EVENT_NAMES.contains(&event.event.as_str()) {
                            continue;
                        }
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

fn api_response(status: StatusCode, origin: Option<&str>, payload: Value) -> Response {
    let mut response = (status, Json(payload)).into_response();
    if let Some(origin) = origin.and_then(|origin| HeaderValue::from_str(origin).ok()) {
        response
            .headers_mut()
            .insert(ACCESS_CONTROL_ALLOW_ORIGIN, origin);
        response
            .headers_mut()
            .insert(VARY, HeaderValue::from_static("origin"));
    }
    response
}

fn empty_args() -> Value {
    json!({})
}

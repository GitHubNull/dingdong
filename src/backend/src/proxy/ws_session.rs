use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};

use hudsucker::hyper::Request;
use hudsucker::{Body, HttpContext, RequestOrResponse, WebSocketContext};
use tracing::warn;

use crate::db::{RequestInsert, ResponseInsert, WsSessionInsert};
use crate::dto::{RequestDto, ResponseDto, WsSessionDto};
use crate::events;
use crate::traffic::{CaptureDecision, RequestFacts, ResponseFacts, TrafficService};

use super::handler::CaptureState;
use super::meta::{headers_to_map, now, request_dto, request_meta, traffic_path};

#[derive(Clone, Default)]
pub struct WsSessionRegistry {
    sessions: Arc<Mutex<HashMap<String, Arc<WsSession>>>>,
    pub ping_pong: super::ws_handler::PingPongDedup,
}

pub struct WsSession {
    pub db_id: i64,
    pub request_id: Option<i64>,
    pub url: String,
    pub host: String,
    pub is_tls: bool,
    runtime: Mutex<WsSessionRuntime>,
}

#[derive(Default)]
struct WsSessionRuntime {
    finalized: bool,
    /// 终结时已拿到关闭码（干净关闭）；false 表示错误/断流终结。
    closed_clean: bool,
}

impl WsSessionRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn get(&self, key: &str) -> Option<Arc<WsSession>> {
        self.sessions.lock().unwrap().get(key).cloned()
    }
    pub fn register(&self, key: String, session: Arc<WsSession>) {
        self.sessions.lock().unwrap().insert(key, session);
    }
    pub fn remove(&self, key: &str) {
        self.sessions.lock().unwrap().remove(key);
        self.ping_pong.remove_session(key);
    }
}

pub fn session_key(addr: SocketAddr, url: &str) -> String {
    format!("{addr}|{url}")
}

#[allow(unreachable_patterns)]
pub fn context_info(ctx: &WebSocketContext) -> (&'static str, String, String) {
    match ctx {
        WebSocketContext::ClientToServer { src, dst, .. } => c2s_info(*src, dst),
        WebSocketContext::ServerToClient { src, dst, .. } => s2c_info(*dst, src),
        _ => ("c2s", String::new(), String::new()),
    }
}

pub fn c2s_info(addr: SocketAddr, uri: &hudsucker::hyper::Uri) -> (&'static str, String, String) {
    let url = normalize_ws_uri(uri);
    ("c2s", session_key(addr, &url), url)
}

pub fn s2c_info(addr: SocketAddr, uri: &hudsucker::hyper::Uri) -> (&'static str, String, String) {
    let url = normalize_ws_uri(uri);
    ("s2c", session_key(addr, &url), url)
}

pub fn normalize_ws_uri(uri: &hudsucker::hyper::Uri) -> String {
    let scheme = match uri.scheme_str() {
        Some("http") | Some("ws") | None => "ws",
        _ => "wss",
    };
    let authority = uri.authority().map(|a| a.as_str()).unwrap_or_default();
    let path = uri.path_and_query().map(|p| p.as_str()).unwrap_or("/");
    format!("{scheme}://{authority}{path}")
}

pub fn to_ws_url(url: &str) -> String {
    let rest = url
        .strip_prefix("https://")
        .map(|value| format!("wss://{value}"))
        .or_else(|| {
            url.strip_prefix("http://")
                .map(|value| format!("ws://{value}"))
        });
    rest.unwrap_or_else(|| url.to_string())
}

pub fn url_host(url: &str) -> String {
    url.split("://")
        .nth(1)
        .unwrap_or_default()
        .split('/')
        .next()
        .unwrap_or_default()
        .split(':')
        .next()
        .unwrap_or_default()
        .to_string()
}

pub async fn create_session(
    state: &CaptureState,
    key: &str,
    url: &str,
    request_id: Option<i64>,
) -> Arc<WsSession> {
    if let Some(existing) = state.ws_sessions.get(key) {
        return existing;
    }
    let is_tls = url.starts_with("wss://");
    let host = url_host(url);
    let started_at = now();
    let db_id = match state
        .db
        .insert_ws_session(WsSessionInsert {
            request_id,
            project_id: 1,
            url: url.to_string(),
            host: host.clone(),
            path: url
                .split("://")
                .nth(1)
                .unwrap_or_default()
                .split('/')
                .skip(1)
                .collect::<Vec<_>>()
                .join("/")
                .trim_start_matches('/')
                .to_string(),
            is_tls,
            client_addr: key.split('|').next().map(str::to_string),
            listen_port: Some(i64::from(state.proxy_port)),
            started_at: started_at.clone(),
        })
        .await
    {
        Ok(id) => Some(id),
        Err(error) => {
            warn!(%error, url, "failed to persist websocket session");
            None
        }
    };
    let dto = WsSessionDto {
        id: db_id.unwrap_or(0),
        request_id,
        url: url.to_string(),
        host,
        path: String::new(),
        is_tls,
        client_addr: key.split('|').next().map(str::to_string),
        listen_port: Some(i64::from(state.proxy_port)),
        status: "open".to_string(),
        close_code: None,
        close_reason: None,
        frame_count_c2s: 0,
        frame_count_s2c: 0,
        byte_count_c2s: 0,
        byte_count_s2c: 0,
        started_at,
        ended_at: None,
    };
    if let Ok(payload) = serde_json::to_value(&dto) {
        (state.emit)(events::WEBSOCKET_SESSION_CAPTURED, payload);
    }
    let session = Arc::new(WsSession {
        db_id: db_id.unwrap_or(0),
        request_id,
        url: url.to_string(),
        host: dto.host.clone(),
        is_tls,
        runtime: Mutex::new(WsSessionRuntime::default()),
    });
    if db_id.is_some() {
        state
            .ws_sessions
            .register(key.to_string(), Arc::clone(&session));
    }
    session
}

pub async fn finalize_session(
    state: &CaptureState,
    session: &Arc<WsSession>,
    key: &str,
    close_code: Option<u16>,
    close_reason: Option<String>,
    error: bool,
) {
    let close_reason = close_reason.filter(|reason| !reason.is_empty());
    let upgrade = {
        let mut runtime = session.runtime.lock().unwrap();
        if runtime.finalized {
            // 关闭码晚于错误终结到达（双向共享状态机的关闭竞争）：升级为干净关闭。
            let upgrade = !runtime.closed_clean && close_code.is_some();
            if upgrade {
                runtime.closed_clean = true;
            }
            upgrade
        } else {
            runtime.finalized = true;
            runtime.closed_clean = close_code.is_some();
            state.ws_sessions.remove(key);
            false
        }
    };
    if upgrade {
        if let (Some(code), true) = (close_code, session.db_id > 0) {
            if let Err(cause) = state
                .db
                .upgrade_ws_session_close(session.db_id, code, close_reason.clone())
                .await
            {
                warn!(%cause, session_id = session.db_id, "failed to upgrade websocket session close");
                return;
            }
            emit_session_closed(state, session, "closed", Some(code), close_reason);
        }
        return;
    }
    if session.db_id > 0 {
        if let Err(cause) = state
            .db
            .close_ws_session(session.db_id, close_code, close_reason.clone(), error)
            .await
        {
            warn!(%cause, session_id = session.db_id, "failed to finalize websocket session");
        }
    }
    emit_session_closed(
        state,
        session,
        if error { "error" } else { "closed" },
        close_code,
        close_reason,
    );
}

fn emit_session_closed(
    state: &CaptureState,
    session: &Arc<WsSession>,
    status: &str,
    close_code: Option<u16>,
    close_reason: Option<String>,
) {
    let payload = serde_json::json!({
        "id": session.db_id,
        "requestId": session.request_id,
        "status": status,
        "closeCode": close_code,
        "closeReason": close_reason,
        "endedAt": now(),
    });
    (state.emit)(events::WEBSOCKET_SESSION_CLOSED, payload);
}

/// WS 升级握手捕获：入库握手 GET（参与 HTTP 历史）+ 合成 101 响应入库 + 预注册会话。
pub async fn capture_handshake(
    state: &CaptureState,
    context: &HttpContext,
    request: Request<Body>,
) -> RequestOrResponse {
    let (mut parts, _body) = request.into_parts();
    let headers = headers_to_map(&parts.headers);
    let meta = request_meta(&parts, &headers);
    let ws_url = to_ws_url(&meta.url);
    let timestamp = now();
    let is_tls = meta.scheme.eq_ignore_ascii_case("https");
    let content_type = crate::utils::http_decode::header_value(&headers, "content-type");
    let content_type = crate::proxy::meta::non_empty(content_type);
    let user_agent = crate::utils::http_decode::header_value(&headers, "user-agent");
    let extension = crate::proxy::meta::file_extension(&meta.path);
    let synthetic_headers = HashMap::from([
        ("connection".to_string(), "upgrade".to_string()),
        ("upgrade".to_string(), "websocket".to_string()),
    ]);
    // 握手在捕获时即已知合成的 101 响应，响应依赖条件一次性判定，不走 Pending。
    // 来源归并到 proxy（代理模块涵盖 HTTP 与 WebSocket 历史），WS 身份由 kind 列承载。
    let logger_captured = match state.traffic.evaluate_request(&RequestFacts {
        source: "proxy",
        method: "GET",
        host: &meta.host,
        path: &traffic_path(&meta.path, meta.query.as_deref()),
        extension: extension.as_deref(),
        has_params: meta.query.is_some(),
        has_body_params: false,
        content_type: content_type.as_deref(),
        headers: &headers,
        body: &[],
    }) {
        CaptureDecision::Discard => false,
        CaptureDecision::IncludeNow => true,
        CaptureDecision::Pending(snapshot) => TrafficService::evaluate_response(
            &snapshot,
            &ResponseFacts {
                status_code: 101,
                content_type: None,
                headers: &synthetic_headers,
                body: &[],
            },
        ),
    };
    let data = RequestInsert {
        project_id: 1,
        method: "GET".to_string(),
        url: meta.url.clone(),
        host: meta.host.clone(),
        path: meta.path.clone(),
        query: meta.query.clone(),
        headers: headers.clone(),
        body: Vec::new(),
        content_type,
        timestamp: timestamp.clone(),
        port: i64::from(meta.port),
        listen_port: Some(i64::from(state.proxy_port)),
        ip_address: Some(context.client_addr.ip().to_string()),
        is_tls,
        has_params: meta.query.is_some(),
        has_body_params: false,
        is_modified: false,
        file_extension: extension,
        user_agent: crate::proxy::meta::non_empty(user_agent),
        referrer: None,
        start_time: Some(timestamp.clone()),
        end_time: None,
        page_title: None,
        note: None,
        color: None,
        source: "proxy".to_string(),
        logger_captured,
    };

    let mut request_id = None;
    match state.db.insert_request(data.clone()).await {
        Ok((id, sequence)) => {
            request_id = Some(id);
            let response = ResponseInsert {
                request_id: id,
                status_code: 101,
                status: "101 Switching Protocols".to_string(),
                headers: synthetic_headers,
                body: Vec::new(),
                content_type: None,
                size: 0,
                duration: 0,
                timestamp: timestamp.clone(),
                promote_logger: false,
            };
            if let Err(error) = state.db.insert_response(response).await {
                warn!(%error, "failed to persist synthesized websocket handshake response");
            }
            let dto: RequestDto = request_dto(&data, id, sequence);
            if let Ok(payload) = serde_json::to_value(&dto) {
                (state.emit)(events::REQUEST_CAPTURED, payload);
            }
            let response_dto = ResponseDto {
                id: 0,
                request_id: id,
                status_code: 101,
                status: "101 Switching Protocols".to_string(),
                headers: HashMap::new(),
                body: String::new(),
                content_type: String::new(),
                size: 0,
                duration: 0,
                timestamp: timestamp.clone(),
                created_at: timestamp.clone(),
                updated_at: timestamp,
            };
            if let Ok(payload) = serde_json::to_value(&response_dto) {
                (state.emit)(events::RESPONSE_CAPTURED, payload);
            }
        }
        Err(error) => warn!(%error, "failed to persist websocket handshake request"),
    }

    let key = session_key(context.client_addr, &ws_url);
    create_session(state, &key, &ws_url, request_id).await;

    // 中间 tungstenite 编解码不支持 permessage-deflate；按 misc 开关（默认开，对标
    // Burp Strip Sec-WebSocket-Extensions）剥掉扩展协商头，避免协商出压缩帧断流。
    if state.proxy_auto.snapshot().misc.strip_websocket_extensions {
        parts
            .headers
            .remove(hudsucker::hyper::header::SEC_WEBSOCKET_EXTENSIONS);
    }

    RequestOrResponse::Request(Request::from_parts(parts, Body::empty()))
}

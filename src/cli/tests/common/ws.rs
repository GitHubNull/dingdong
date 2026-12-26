//! WebSocket test server helpers.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use serde_json::Value;
use tokio::net::{TcpListener, TcpStream};
use tokio_tungstenite::tungstenite::handshake::server::{
    ErrorResponse, Request as WsRequest, Response as WsResponse,
};
use tokio_tungstenite::tungstenite::http::{Response as HttpResponse, StatusCode};
use tokio_tungstenite::tungstenite::Message;

#[derive(Clone)]
pub enum WsMode {
    Events(Vec<Value>),
    CloseAfterAuth,
    CloseAbruptlyAfterAuth,
    RejectHandshake(u16),
}

pub struct WsTestServer {
    pub endpoint: String,
    pub auth_frames: Arc<Mutex<Vec<Value>>>,
}

pub async fn start_ws_server(mode: WsMode) -> WsTestServer {
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind ws test server");
    let addr = listener.local_addr().expect("local addr");
    let auth_frames = Arc::new(Mutex::new(Vec::new()));
    let frames_for_server = auth_frames.clone();
    tokio::spawn(async move {
        while let Ok((stream, _)) = listener.accept().await {
            let auth_frames = frames_for_server.clone();
            let mode = mode.clone();
            tokio::spawn(async move {
                handle_ws(stream, mode, auth_frames).await;
            });
        }
    });
    WsTestServer {
        endpoint: format!("http://{addr}"),
        auth_frames,
    }
}

async fn handle_ws(stream: TcpStream, mode: WsMode, auth_frames: Arc<Mutex<Vec<Value>>>) {
    let reject_status = match &mode {
        WsMode::RejectHandshake(status) => Some(*status),
        _ => None,
    };
    let callback =
        move |request: &WsRequest, response: WsResponse| -> Result<WsResponse, ErrorResponse> {
            if request.uri().path() != "/events" {
                let error = HttpResponse::builder()
                    .status(StatusCode::NOT_FOUND)
                    .body(Some("not found".to_string()))
                    .expect("error response");
                return Err(error);
            }
            if let Some(status) = reject_status {
                let error = HttpResponse::builder()
                    .status(StatusCode::from_u16(status).unwrap_or(StatusCode::FORBIDDEN))
                    .body(Some("handshake rejected".to_string()))
                    .expect("error response");
                return Err(error);
            }
            Ok(response)
        };
    let mut ws = match tokio_tungstenite::accept_hdr_async(stream, callback).await {
        Ok(ws) => ws,
        Err(_) => return,
    };
    let first = tokio::time::timeout(Duration::from_secs(5), ws.next()).await;
    let Ok(Some(Ok(Message::Text(text)))) = first else {
        let _ = ws.close(None).await;
        return;
    };
    let parsed: Value = serde_json::from_str(text.as_str()).unwrap_or(Value::Null);
    auth_frames.lock().unwrap().push(parsed);
    match mode {
        WsMode::CloseAfterAuth => {
            let _ = ws.close(None).await;
        }
        WsMode::CloseAbruptlyAfterAuth => {
            drop(ws);
        }
        WsMode::Events(events) => {
            for event in events {
                if ws
                    .send(Message::Text(event.to_string().into()))
                    .await
                    .is_err()
                {
                    return;
                }
            }
            let _ = tokio::time::timeout(Duration::from_secs(3), async {
                while let Some(message) = ws.next().await {
                    match message {
                        Ok(Message::Close(_)) | Err(_) => break,
                        Ok(_) => {}
                    }
                }
            })
            .await;
        }
        WsMode::RejectHandshake(_) => {}
    }
}

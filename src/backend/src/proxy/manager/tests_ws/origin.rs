use std::sync::Arc;

use hudsucker::futures::{SinkExt, StreamExt};
use hudsucker::tokio_tungstenite::accept_hdr_async;
use hudsucker::tokio_tungstenite::tungstenite::handshake::server::{
    ErrorResponse, Request as WsRequest, Response as WsResponse,
};
use hudsucker::tokio_tungstenite::tungstenite::Message;
use tokio::net::TcpListener;

use super::harness::{SeenFrames, SeenHeaders};

pub(super) async fn spawn_origin(seen_headers: SeenHeaders, seen_frames: SeenFrames) -> u16 {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let port = listener.local_addr().unwrap().port();
    tokio::spawn(async move {
        loop {
            let Ok((stream, _)) = listener.accept().await else {
                break;
            };
            let headers = Arc::clone(&seen_headers);
            let frames = Arc::clone(&seen_frames);
            tokio::spawn(async move {
                #[allow(clippy::result_large_err)]
                let callback = move |request: &WsRequest, response: WsResponse| {
                    headers.lock().unwrap().push(request.headers().clone());
                    Ok::<WsResponse, ErrorResponse>(response)
                };
                let Ok(mut socket) = accept_hdr_async(stream, callback).await else {
                    return;
                };
                while let Some(message) = socket.next().await {
                    let Ok(message) = message else {
                        break;
                    };
                    match message {
                        Message::Text(text) => {
                            frames.lock().unwrap().push(text.to_string());
                            if socket.send(Message::Text(text)).await.is_err() {
                                break;
                            }
                        }
                        Message::Binary(data) => {
                            frames.lock().unwrap().push(binary_marker(&data));
                            if socket.send(Message::Binary(data)).await.is_err() {
                                break;
                            }
                        }
                        Message::Close(_) => {
                            // 与 hudsucker 默认循环一致：不手动回发 Close（tungstenite 已自动排队），
                            // 继续下一轮 socket.next() 刷出回执直到流结束返回 None。
                        }
                        Message::Ping(_) | Message::Pong(_) | Message::Frame(_) => {}
                    }
                }
            });
        }
    });
    port
}

fn binary_marker(data: &[u8]) -> String {
    if data.len() <= 128 {
        let hex: String = data.iter().map(|byte| format!("{byte:02x}")).collect();
        format!("binary:{hex}")
    } else {
        format!("binary:{} bytes", data.len())
    }
}

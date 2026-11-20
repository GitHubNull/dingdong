use std::collections::VecDeque;
use std::sync::Arc;
use std::time::Duration;

mod auto_rules;

use hudsucker::futures::{Sink, SinkExt, Stream, StreamExt};
use hudsucker::tokio_tungstenite::tungstenite::{error::ProtocolError, Error as WsError, Message};
use hudsucker::{WebSocketContext, WebSocketHandler};
use tracing::{debug, warn};

use crate::intercept::InterceptAction;

use super::handler::CaptureState;
use super::meta::now;
use super::ws_frame::{
    apply_frame_modification, build_ws_intercept_view, capture_frame, close_frame_parts,
    message_payload,
};
use super::ws_session::{context_info, create_session, finalize_session, WsSession};

pub use super::ws_session::{capture_handshake, WsSessionRegistry};

use auto_rules::apply_auto_ws_rules;

const MAX_WS_INTERCEPT_BYTES: usize = 8 * 1024 * 1024;
pub const DEFAULT_WS_INTERCEPT_WAIT: Duration = Duration::from_secs(30);
const WS_BACKLOG_CAP: usize = 256;

// 两个方向共享同一个 tungstenite 状态机：一方收到/发出 Close 后，另一方
// 竞争中的写入会报 SendAfterClosing。这是正常关闭握手的副作用，不是连接故障。
fn is_benign_close_error(error: &WsError) -> bool {
    matches!(
        error,
        WsError::Protocol(ProtocolError::SendAfterClosing | ProtocolError::ReceivedAfterClosing)
    )
}

enum FrameDisposition {
    Continue,
    ConnectionClosed,
}

struct FrameCtx<'a> {
    session: &'a Arc<WsSession>,
    key: &'a str,
    direction: &'static str,
    frame_type: &'a str,
}

#[derive(Clone)]
pub struct WsCaptureHandler {
    state: Arc<CaptureState>,
}

impl WsCaptureHandler {
    pub fn new(state: Arc<CaptureState>) -> Self {
        Self { state }
    }

    async fn process_data_frame<S, K>(
        &self,
        frame: &FrameCtx<'_>,
        message: Message,
        stream: &mut S,
        sink: &mut K,
    ) -> FrameDisposition
    where
        S: Stream<Item = Result<Message, hudsucker::tokio_tungstenite::tungstenite::Error>> + Unpin,
        K: Sink<Message, Error = hudsucker::tokio_tungstenite::tungstenite::Error> + Unpin,
    {
        let FrameCtx {
            session,
            key,
            direction,
            frame_type,
        } = frame;
        let payload = message_payload(&message);
        let frame_id =
            capture_frame(&self.state, session, direction, frame_type, &payload, false).await;

        let interceptable = payload.len() <= MAX_WS_INTERCEPT_BYTES
            && self.state.intercept.ws_matches(&session.url, direction);
        if !interceptable {
            let message =
                apply_auto_ws_rules(&self.state, session, direction, frame_id, message).await;
            return match sink.send(message).await {
                Ok(()) => FrameDisposition::Continue,
                Err(error) if is_benign_close_error(&error) => FrameDisposition::Continue,
                Err(error) => {
                    warn!(%error, direction = ?direction, "websocket passthrough send failed");
                    FrameDisposition::ConnectionClosed
                }
            };
        }

        if let Some(id) = frame_id {
            let _ = self
                .state
                .db
                .update_ws_frame(id, None, true, false, false, None)
                .await;
        }

        let timestamp = now();
        let view = build_ws_intercept_view(
            session, direction, frame_type, frame_id, &payload, &timestamp,
        );
        let (intercept_id, mut action_rx) = self.state.intercept.enqueue(view);

        enum WaitOutcome {
            Action(Box<InterceptAction>),
            Gone,
        }

        let mut backlog: VecDeque<Message> = VecDeque::new();
        let wait = async {
            loop {
                tokio::select! {
                    biased;
                    action = &mut action_rx => {
                        break match action {
                            Ok(action) => WaitOutcome::Action(Box::new(action)),
                            Err(_) => WaitOutcome::Gone,
                        };
                    }
                    next = stream.next(), if backlog.len() < WS_BACKLOG_CAP => {
                        match next {
                            Some(Ok(Message::Ping(p))) => {
                                capture_frame(&self.state, session, direction, "ping", &p, false).await;
                                match sink.send(Message::Ping(p)).await {
                                    Ok(()) => {}
                                    Err(error) if is_benign_close_error(&error) => {}
                                    Err(_) => break WaitOutcome::Gone,
                                }
                            }
                            Some(Ok(m @ Message::Pong(_))) => {
                                let p = match &m {
                                    Message::Pong(p) => p.clone(),
                                    _ => unreachable!(),
                                };
                                capture_frame(&self.state, session, direction, "pong", &p, false).await;
                                match sink.send(m).await {
                                    Ok(()) => {}
                                    Err(error) if is_benign_close_error(&error) => {}
                                    Err(_) => break WaitOutcome::Gone,
                                }
                            }
                            Some(Ok(Message::Close(frame))) => {
                                let (code, reason) = close_frame_parts(frame.as_ref());
                                let p = reason.as_bytes().to_vec();
                                capture_frame(&self.state, session, direction, "close", &p, false).await;
                                finalize_session(&self.state, session, key, code, Some(reason), false)
                                    .await;
                                let _ = sink.send(Message::Close(frame)).await;
                                break WaitOutcome::Gone;
                            }
                            Some(Ok(m @ (Message::Text(_) | Message::Binary(_)))) => {
                                backlog.push_back(m);
                            }
                            Some(Ok(other)) => {
                                if sink.send(other).await.is_err() {
                                    break WaitOutcome::Gone;
                                }
                            }
                            Some(Err(_)) | None => break WaitOutcome::Gone,
                        }
                    }
                }
            }
        };
        let outcome = match tokio::time::timeout(self.state.ws_intercept_wait, wait).await {
            Ok(outcome) => outcome,
            Err(_) => WaitOutcome::Gone,
        };

        let mut closed = false;
        match outcome {
            WaitOutcome::Gone => {
                // 30s 超时/对端断开/关闭帧：移除队列残留并自动放行原始帧
                self.state.intercept.remove(&intercept_id);
                let message =
                    apply_auto_ws_rules(&self.state, session, direction, frame_id, message).await;
                match sink.send(message).await {
                    Ok(()) => {}
                    Err(error) if is_benign_close_error(&error) => {}
                    Err(_) => closed = true,
                }
            }
            WaitOutcome::Action(action) if action.action == "drop" => {
                if let Some(id) = frame_id {
                    let _ = self
                        .state
                        .db
                        .update_ws_frame(id, None, false, false, true, None)
                        .await;
                }
            }
            WaitOutcome::Action(action) => {
                let (final_message, modified_payload) = match &action.modified_frame {
                    Some(modified) => apply_frame_modification(message, modified),
                    None => (message, None),
                };
                let final_message =
                    apply_auto_ws_rules(&self.state, session, direction, frame_id, final_message)
                        .await;
                if let (Some(id), Some(bytes)) = (frame_id, modified_payload) {
                    let _ = self
                        .state
                        .db
                        .update_ws_frame(id, Some(bytes), false, true, false, None)
                        .await;
                }
                if let Err(error) = sink.send(final_message).await {
                    if !is_benign_close_error(&error) {
                        closed = true;
                    }
                }
            }
        }

        // 挂起期间积压的数据帧按序直通（不再二次拦截）
        while let Some(pending_msg) = backlog.pop_front() {
            let send_result = match pending_msg {
                Message::Text(text) => {
                    let p = text.as_bytes().to_vec();
                    capture_frame(&self.state, session, direction, "text", &p, false).await;
                    sink.send(Message::Text(text)).await
                }
                Message::Binary(data) => {
                    let p = data.to_vec();
                    capture_frame(&self.state, session, direction, "binary", &p, false).await;
                    sink.send(Message::Binary(data)).await
                }
                other => sink.send(other).await,
            };
            if let Err(error) = send_result {
                if !is_benign_close_error(&error) {
                    closed = true;
                    break;
                }
            }
        }

        if closed {
            FrameDisposition::ConnectionClosed
        } else {
            FrameDisposition::Continue
        }
    }
}

impl WebSocketHandler for WsCaptureHandler {
    async fn handle_websocket(
        self,
        ctx: WebSocketContext,
        mut stream: impl Stream<Item = Result<Message, hudsucker::tokio_tungstenite::tungstenite::Error>>
            + Unpin
            + Send
            + 'static,
        mut sink: impl Sink<Message, Error = hudsucker::tokio_tungstenite::tungstenite::Error>
            + Unpin
            + Send
            + 'static,
    ) {
        let (direction, key, url) = context_info(&ctx);
        let session = create_session(&self.state, &key, &url, None).await;
        let mut key = Some(key);

        loop {
            let message = match stream.next().await {
                Some(Ok(message)) => message,
                Some(Err(error)) => {
                    warn!(%error, direction = ?direction, "websocket stream error");
                    if let Some(key) = key.take() {
                        finalize_session(&self.state, &session, &key, None, None, true).await;
                    }
                    let _ = sink.send(Message::Close(None)).await;
                    break;
                }
                None => {
                    debug!(direction = ?direction, "websocket stream ended");
                    if let Some(key) = key.take() {
                        finalize_session(&self.state, &session, &key, None, None, false).await;
                    }
                    break;
                }
            };

            let kind = match &message {
                Message::Text(_) => "text",
                Message::Binary(_) => "binary",
                Message::Ping(_) => "ping",
                Message::Pong(_) => "pong",
                Message::Close(_) => "close",
                Message::Frame(_) => "frame",
            };
            debug!(direction = ?direction, kind, "websocket message received");

            let disposition = match message {
                Message::Ping(payload) => {
                    capture_frame(&self.state, &session, direction, "ping", &payload, false).await;
                    match sink.send(Message::Ping(payload)).await {
                        Ok(()) => FrameDisposition::Continue,
                        Err(error) if is_benign_close_error(&error) => FrameDisposition::Continue,
                        Err(error) => {
                            warn!(%error, direction = ?direction, "websocket ping send failed");
                            FrameDisposition::ConnectionClosed
                        }
                    }
                }
                Message::Pong(payload) => {
                    capture_frame(&self.state, &session, direction, "pong", &payload, false).await;
                    match sink.send(Message::Pong(payload)).await {
                        Ok(()) => FrameDisposition::Continue,
                        Err(error) if is_benign_close_error(&error) => FrameDisposition::Continue,
                        Err(error) => {
                            warn!(%error, direction = ?direction, "websocket pong send failed");
                            FrameDisposition::ConnectionClosed
                        }
                    }
                }
                Message::Close(frame) => {
                    let (code, reason) = close_frame_parts(frame.as_ref());
                    debug!(direction = ?direction, ?code, "websocket close received");
                    let payload = reason.as_bytes().to_vec();
                    capture_frame(&self.state, &session, direction, "close", &payload, false).await;
                    if let Some(key) = key.take() {
                        finalize_session(&self.state, &session, &key, code, Some(reason), false)
                            .await;
                    }
                    let _ = sink.send(Message::Close(frame)).await;
                    FrameDisposition::ConnectionClosed
                }
                Message::Text(text) => {
                    let frame = FrameCtx {
                        session: &session,
                        key: key.as_deref().unwrap_or_default(),
                        direction,
                        frame_type: "text",
                    };
                    self.process_data_frame(&frame, Message::Text(text), &mut stream, &mut sink)
                        .await
                }
                Message::Binary(data) => {
                    let frame = FrameCtx {
                        session: &session,
                        key: key.as_deref().unwrap_or_default(),
                        direction,
                        frame_type: "binary",
                    };
                    self.process_data_frame(&frame, Message::Binary(data), &mut stream, &mut sink)
                        .await
                }
                Message::Frame(frame) => match sink.send(Message::Frame(frame)).await {
                    Ok(()) => FrameDisposition::Continue,
                    Err(error) if is_benign_close_error(&error) => FrameDisposition::Continue,
                    Err(_) => FrameDisposition::ConnectionClosed,
                },
            };

            if matches!(disposition, FrameDisposition::ConnectionClosed) {
                if let Some(key) = key.take() {
                    debug!(
                        direction = ?direction,
                        "websocket forwarder ended with connection failure"
                    );
                    finalize_session(&self.state, &session, &key, None, None, true).await;
                } else {
                    debug!(
                        direction = ?direction,
                        "websocket forwarder ended after close frame"
                    );
                }
                break;
            }
        }
    }
}

#[cfg(test)]
#[path = "ws_handler/tests.rs"]
mod tests;

use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};

use hudsucker::futures::{Sink, SinkExt};
use hudsucker::tokio_tungstenite::tungstenite::{Error as WsError, Message};
use tracing::warn;

use crate::proxy::handler::CaptureState;
use crate::proxy::ws_frame::capture_frame;
use crate::proxy::ws_session::WsSession;

use super::{is_benign_close_error, FrameDisposition};

const MAX_PENDING_PONGS: usize = 64;

// tungstenite 读到 Ping 时会在本 socket 的 additional_send 自动排入一个 Pong（公开 API 无法关闭）。
// 若再把 Ping 端到端转发给对端，对端也会回一个 Pong，导致发起方每个 Ping 收到两个 Pong。
// 策略：Ping 照常端到端转发，对端回复的 Pong 照常捕获入库，但与本地已自动发出的 Pong
// 重复的那一份不再二次转发，保证发起方线上恰收 1 个 Pong 且 DB 中 Ping/Pong 帧对完整。
#[derive(Clone, Default)]
pub(crate) struct PingPongDedup {
    queues: Arc<Mutex<HashMap<String, SessionQueues>>>,
}

#[derive(Default)]
struct SessionQueues {
    // c2s 方向到达的 Pong（回复服务端 Ping）：上游 socket 的 tungstenite 已自动回过 Pong
    c2s_pongs: VecDeque<Vec<u8>>,
    // s2c 方向到达的 Pong（回复客户端 Ping）：下游 socket 的 tungstenite 已自动回过 Pong
    s2c_pongs: VecDeque<Vec<u8>>,
}

impl PingPongDedup {
    pub(crate) fn note_ping(&self, key: &str, ping_direction: &str, payload: &[u8]) {
        let pong_direction = opposite(ping_direction);
        let mut map = self.queues.lock().unwrap();
        let queue = queue_mut(map.entry(key.to_string()).or_default(), pong_direction);
        if queue.len() >= MAX_PENDING_PONGS {
            queue.pop_front();
        }
        queue.push_back(payload.to_vec());
    }

    pub(crate) fn is_duplicate_pong(
        &self,
        key: &str,
        pong_direction: &str,
        payload: &[u8],
    ) -> bool {
        let mut map = self.queues.lock().unwrap();
        let Some(queues) = map.get_mut(key) else {
            return false;
        };
        let queue = queue_mut(queues, pong_direction);
        if let Some(pos) = queue.iter().position(|pending| pending == payload) {
            queue.remove(pos);
            return true;
        }
        false
    }

    pub(crate) fn remove_session(&self, key: &str) {
        self.queues.lock().unwrap().remove(key);
    }
}

fn opposite(direction: &str) -> &'static str {
    if direction == "s2c" {
        "c2s"
    } else {
        "s2c"
    }
}

fn queue_mut<'a>(queues: &'a mut SessionQueues, direction: &str) -> &'a mut VecDeque<Vec<u8>> {
    if direction == "c2s" {
        &mut queues.c2s_pongs
    } else {
        &mut queues.s2c_pongs
    }
}

pub(super) async fn handle_ping_pong<S>(
    state: &CaptureState,
    session: &Arc<WsSession>,
    key: &str,
    direction: &'static str,
    message: Message,
    sink: &mut S,
) -> FrameDisposition
where
    S: Sink<Message, Error = WsError> + Unpin,
{
    let is_ping = matches!(message, Message::Ping(_));
    let payload: &[u8] = match &message {
        Message::Ping(p) | Message::Pong(p) => p.as_ref(),
        _ => return FrameDisposition::Continue,
    };
    let kind = if is_ping { "ping" } else { "pong" };
    capture_frame(state, session, direction, kind, payload, false).await;
    let dedup = &state.ws_sessions.ping_pong;
    if !key.is_empty() {
        if is_ping {
            dedup.note_ping(key, direction, payload);
        } else if dedup.is_duplicate_pong(key, direction, payload) {
            return FrameDisposition::Continue;
        }
    }
    match sink.send(message).await {
        Ok(()) => FrameDisposition::Continue,
        Err(error) if is_benign_close_error(&error) => FrameDisposition::Continue,
        Err(error) => {
            warn!(%error, direction, kind, "websocket ping/pong forward failed");
            FrameDisposition::ConnectionClosed
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dedups_only_first_matching_pong_per_forwarded_ping() {
        let dedup = PingPongDedup::default();
        dedup.note_ping("k", "s2c", b"a");
        assert!(dedup.is_duplicate_pong("k", "c2s", b"a"));
        assert!(!dedup.is_duplicate_pong("k", "c2s", b"a"));
        assert!(!dedup.is_duplicate_pong("k", "s2c", b"a"));
    }

    #[test]
    fn forwards_unsolicited_and_other_session_pongs() {
        let dedup = PingPongDedup::default();
        dedup.note_ping("k1", "c2s", b"x");
        assert!(!dedup.is_duplicate_pong("k2", "s2c", b"x"));
        assert!(!dedup.is_duplicate_pong("k1", "s2c", b"y"));
        assert!(dedup.is_duplicate_pong("k1", "s2c", b"x"));
    }

    #[test]
    fn caps_queue_and_clears_on_session_remove() {
        let dedup = PingPongDedup::default();
        for i in 0..(MAX_PENDING_PONGS + 10) {
            dedup.note_ping("k", "c2s", format!("p{i}").as_bytes());
        }
        assert!(!dedup.is_duplicate_pong("k", "s2c", b"p0"));
        assert!(!dedup.is_duplicate_pong("k", "s2c", b"p9"));
        assert!(dedup.is_duplicate_pong("k", "s2c", b"p10"));
        dedup.remove_session("k");
        assert!(!dedup.is_duplicate_pong("k", "s2c", b"p11"));
    }
}

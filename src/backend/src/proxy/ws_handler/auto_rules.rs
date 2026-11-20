use std::sync::Arc;

use hudsucker::tokio_tungstenite::tungstenite::Message;
use tracing::warn;

use super::super::handler::CaptureState;
use super::super::ws_session::WsSession;

/// 代理自动化 WS 匹配替换：仅文本帧（binary 直通防破坏二进制数据）；
/// 命中后同步更新已捕获的帧记录，保持库中字节与线上字节一致。
pub(super) async fn apply_auto_ws_rules(
    state: &CaptureState,
    session: &Arc<WsSession>,
    direction: &str,
    frame_id: Option<i64>,
    message: Message,
) -> Message {
    let Message::Text(text) = &message else {
        return message;
    };
    if text.is_empty() {
        return message;
    }
    let auto = state.proxy_auto.snapshot();
    if auto.ws_rules.is_empty() {
        return message;
    }
    let mut payload = text.as_bytes().to_vec();
    let client_to_server = direction == "c2s";
    let in_scope = state.intercept.in_scope(&session.url);
    if !crate::proxy_auto::ws::apply_ws_rules(
        &auto.ws_rules,
        client_to_server,
        &mut payload,
        in_scope,
        auto.ws_only_in_scope,
    ) {
        return message;
    }
    let Ok(new_text) = String::from_utf8(payload) else {
        warn!(
            direction,
            "ws auto rule produced non-utf8 text; frame passthrough"
        );
        return message;
    };
    if let Some(id) = frame_id {
        let bytes = new_text.as_bytes().to_vec();
        let _ = state
            .db
            .update_ws_frame(id, Some(bytes), false, true, false, None)
            .await;
    }
    Message::Text(new_text.into())
}

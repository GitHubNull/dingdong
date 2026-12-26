//! 调试桥事件转发：21 个应用事件桥接到 WS 广播通道。

use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Listener};
use tokio::sync::broadcast;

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
    // 入侵器事件为只读转发；progress 高频且 payload 较大，客户端带宽与内存自担
    events::INTRUDER_PROGRESS,
    events::INTRUDER_FINISHED,
    // 权限测试事件为只读转发
    events::AUTHZ_PROGRESS,
    events::AUTHZ_FINISHED,
    events::AUTHZ_TARGETS_CHANGED,
    // 高并发测试事件为只读转发；progress 高频且 payload 较大，客户端带宽与内存自担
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

#[derive(Clone, Serialize)]
pub(crate) struct DebugEvent {
    pub event: String,
    pub payload: Value,
}

pub(crate) fn register_event_bridge(app: &AppHandle, sender: &broadcast::Sender<DebugEvent>) {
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

//! 调试桥事件转发：21 个应用事件桥接到 WS 广播通道。

use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Listener};
use tokio::sync::broadcast;

use crate::events;

pub(crate) const EVENT_NAMES: [&str; 30] = [
    events::REQUEST_CAPTURED,
    events::RESPONSE_CAPTURED,
    events::PROXY_STATUS_CHANGED,
    events::INTERCEPT_STATUS_CHANGED,
    events::INTERCEPT_QUEUE_UPDATED,
    events::PLUGIN_STATUS_CHANGED,
    events::PLUGIN_OUTPUT,
    events::PLUGIN_FINDING,
    events::REQUEST_UPDATED,
    events::WEBSOCKET_SESSION_CAPTURED,
    events::WEBSOCKET_FRAME_CAPTURED,
    events::WEBSOCKET_SESSION_CLOSED,
    events::TRAFFIC_ENTRY_PROMOTED,
    events::INTRUDER_PROGRESS,
    events::INTRUDER_FINISHED,
    events::AUTHZ_PROGRESS,
    events::AUTHZ_FINISHED,
    events::AUTHZ_TARGETS_CHANGED,
    events::HAMMER_STATUS_CHANGED,
    events::HAMMER_PROGRESS,
    events::HAMMER_LOG,
    events::HAMMER_ISSUE,
    events::HAMMER_FINISHED,
    events::NETWORK_CREDENTIALS_REQUIRED,
    events::NETWORK_CONFIG_CHANGED,
    events::REPLAY_STREAM_CHUNK,
    events::REPLAY_STREAM_END,
    events::PROJECT_STATUS_CHANGED,
    events::PIPELINE_DEBUG,
    events::PIPELINE_TRACE,
];

/// 旧浏览器调试桥（带 Vite Origin）仍只转发 21 个只读事件；CLI 接收全部 30 个。
pub(crate) const BROWSER_EVENT_NAMES: [&str; 21] = [
    events::REQUEST_CAPTURED,
    events::RESPONSE_CAPTURED,
    events::PROXY_STATUS_CHANGED,
    events::INTERCEPT_STATUS_CHANGED,
    events::INTERCEPT_QUEUE_UPDATED,
    events::WEBSOCKET_SESSION_CAPTURED,
    events::WEBSOCKET_FRAME_CAPTURED,
    events::WEBSOCKET_SESSION_CLOSED,
    events::TRAFFIC_ENTRY_PROMOTED,
    events::INTRUDER_PROGRESS,
    events::INTRUDER_FINISHED,
    events::AUTHZ_PROGRESS,
    events::AUTHZ_FINISHED,
    events::AUTHZ_TARGETS_CHANGED,
    events::HAMMER_STATUS_CHANGED,
    events::HAMMER_PROGRESS,
    events::HAMMER_LOG,
    events::HAMMER_ISSUE,
    events::HAMMER_FINISHED,
    events::PIPELINE_DEBUG,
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

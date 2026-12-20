#![allow(dead_code)]

use std::sync::Arc;

use serde_json::Value;
use tauri::{AppHandle, Emitter};

pub const REQUEST_CAPTURED: &str = "request:captured";
pub const RESPONSE_CAPTURED: &str = "response:captured";
pub const PROXY_STATUS_CHANGED: &str = "proxy:statusChanged";
pub const INTERCEPT_STATUS_CHANGED: &str = "intercept:statusChanged";
pub const INTERCEPT_QUEUE_UPDATED: &str = "intercept:queueUpdated";
pub const PLUGIN_STATUS_CHANGED: &str = "plugin:statusChanged";
pub const PLUGIN_OUTPUT: &str = "plugin:output";
pub const PLUGIN_FINDING: &str = "plugin:finding";
pub const REQUEST_UPDATED: &str = "request:updated";
pub const WEBSOCKET_SESSION_CAPTURED: &str = "websocket:sessionCaptured";
pub const WEBSOCKET_FRAME_CAPTURED: &str = "websocket:frameCaptured";
pub const WEBSOCKET_SESSION_CLOSED: &str = "websocket:sessionClosed";
pub const TRAFFIC_ENTRY_PROMOTED: &str = "traffic:entryPromoted";
pub const INTRUDER_PROGRESS: &str = "intruder:progress";
pub const INTRUDER_FINISHED: &str = "intruder:finished";
pub const AUTHZ_PROGRESS: &str = "authz:progress";
pub const AUTHZ_FINISHED: &str = "authz:finished";
pub const AUTHZ_TARGETS_CHANGED: &str = "authz:targetsChanged";
pub const HAMMER_STATUS_CHANGED: &str = "hammer:statusChanged";
pub const HAMMER_PROGRESS: &str = "hammer:progress";
pub const HAMMER_LOG: &str = "hammer:log";
pub const HAMMER_ISSUE: &str = "hammer:issue";
pub const HAMMER_FINISHED: &str = "hammer:finished";
pub const NETWORK_CREDENTIALS_REQUIRED: &str = "network:credentialsRequired";
pub const NETWORK_CONFIG_CHANGED: &str = "network:configChanged";
pub const REPLAY_STREAM_CHUNK: &str = "replay:streamChunk";
pub const REPLAY_STREAM_END: &str = "replay:streamEnd";
pub const PROJECT_STATUS_CHANGED: &str = "project:statusChanged";
pub const PIPELINE_DEBUG: &str = "pipeline:debug";
pub const PIPELINE_TRACE: &str = "pipeline:trace";

pub type EventSink = Arc<dyn Fn(&'static str, Value) + Send + Sync>;

pub fn app_event_sink(app: AppHandle) -> EventSink {
    Arc::new(move |event, payload| {
        if let Err(error) = app.emit(event, payload) {
            tracing::warn!(%error, event, "failed to emit tauri event");
        }
    })
}

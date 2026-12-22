//! WebSocket 命令的调试桥分发（保持 commands.rs 体量）。

use serde_json::Value;
use tauri::State;

use crate::{commands, state::AppState};

use super::support::{optional, parse, serialize};

pub const SUPPORTED: [&str; 6] = [
    "get_websocket_sessions",
    "get_websocket_frames",
    "list_websocket_frame_feed",
    "get_websocket_frame",
    "get_websocket_stats",
    "clear_websocket_history",
];

pub async fn dispatch(
    state: State<'_, AppState>,
    name: &str,
    args: Value,
) -> Result<Value, String> {
    match name {
        "get_websocket_sessions" => serialize(
            commands::websocket::get_websocket_sessions(
                state,
                parse(&args, "limit")?,
                parse(&args, "offset")?,
            )
            .await?,
        ),
        "get_websocket_frames" => serialize(
            commands::websocket::get_websocket_frames(
                state,
                parse(&args, "session_id")?,
                optional(&args, "direction")?,
                optional(&args, "frame_type")?,
                parse(&args, "limit")?,
                parse(&args, "offset")?,
            )
            .await?,
        ),
        "list_websocket_frame_feed" => serialize(
            commands::websocket::list_websocket_frame_feed(
                state,
                optional(&args, "direction")?,
                optional(&args, "frame_type")?,
                optional(&args, "session_id")?,
                optional(&args, "search")?,
                optional(&args, "sort")?,
                optional(&args, "order")?,
                parse(&args, "limit")?,
                parse(&args, "offset")?,
            )
            .await?,
        ),
        "get_websocket_frame" => {
            serialize(commands::websocket::get_websocket_frame(state, parse(&args, "id")?).await?)
        }
        "get_websocket_stats" => serialize(commands::websocket::get_websocket_stats(state).await?),
        "clear_websocket_history" => {
            serialize(commands::websocket::clear_websocket_history(state).await?)
        }
        _ => Err(format!("unsupported web debug command: {name}")),
    }
}

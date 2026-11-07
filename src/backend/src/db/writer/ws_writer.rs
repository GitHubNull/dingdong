use chrono::{SecondsFormat, Utc};
use rusqlite::{params, Connection};

#[derive(Debug, Clone)]
pub struct WsSessionInsert {
    pub request_id: Option<i64>,
    pub project_id: i64,
    pub url: String,
    pub host: String,
    pub path: String,
    pub is_tls: bool,
    pub client_addr: Option<String>,
    pub listen_port: Option<i64>,
    pub started_at: String,
}

#[derive(Debug)]
pub struct WsFrameInsert {
    pub session_id: i64,
    pub direction: String,
    pub frame_type: String,
    pub payload: Vec<u8>,
    pub size: i64,
    pub truncated: bool,
    pub is_intercepted: bool,
    pub timestamp: String,
}

pub fn insert_ws_session(connection: &Connection, data: &WsSessionInsert) -> Result<i64, String> {
    let started_at = if data.started_at.is_empty() {
        Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
    } else {
        data.started_at.clone()
    };
    connection
        .execute(
            "INSERT INTO websocket_sessions (
                request_id, project_id, url, host, path, is_tls, client_addr, listen_port,
                status, started_at, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'open', ?9, ?9, ?9)",
            params![
                data.request_id,
                data.project_id,
                data.url.as_str(),
                data.host.as_str(),
                data.path.as_str(),
                data.is_tls,
                data.client_addr.as_deref(),
                data.listen_port,
                started_at.as_str(),
            ],
        )
        .map_err(|error| format!("failed to insert websocket session: {error}"))?;
    Ok(connection.last_insert_rowid())
}

pub fn insert_ws_frame(connection: &Connection, data: &WsFrameInsert) -> Result<i64, String> {
    let timestamp = if data.timestamp.is_empty() {
        Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
    } else {
        data.timestamp.clone()
    };
    let tx = connection
        .unchecked_transaction()
        .map_err(|error| error.to_string())?;
    tx.execute(
        "INSERT INTO websocket_frames (
            session_id, direction, frame_type, payload, size,
            is_intercepted, truncated, timestamp, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8, ?8)",
        params![
            data.session_id,
            data.direction.as_str(),
            data.frame_type.as_str(),
            data.payload.as_slice(),
            data.size,
            data.is_intercepted,
            data.truncated,
            timestamp.as_str(),
        ],
    )
    .map_err(|error| format!("failed to insert websocket frame: {error}"))?;
    let counter_column = if data.direction == "c2s" {
        "frame_count_c2s"
    } else {
        "frame_count_s2c"
    };
    let byte_column = if data.direction == "c2s" {
        "byte_count_c2s"
    } else {
        "byte_count_s2c"
    };
    tx.execute(
        &format!(
            "UPDATE websocket_sessions
             SET {counter_column} = {counter_column} + 1,
                 {byte_column} = {byte_column} + ?1,
                 updated_at = ?2
             WHERE id = ?3"
        ),
        params![data.size, timestamp.as_str(), data.session_id],
    )
    .map_err(|error| format!("failed to update websocket session counters: {error}"))?;
    tx.commit().map_err(|error| error.to_string())?;
    Ok(connection.last_insert_rowid())
}

pub fn close_ws_session(
    connection: &Connection,
    id: i64,
    close_code: Option<u16>,
    close_reason: Option<String>,
    error: bool,
) -> Result<(), String> {
    let ended_at = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
    let status = if error { "error" } else { "closed" };
    connection
        .execute(
            "UPDATE websocket_sessions
             SET status = ?1, close_code = ?2, close_reason = ?3, ended_at = ?4, updated_at = ?4
             WHERE id = ?5 AND status = 'open'",
            params![
                status,
                close_code,
                close_reason.as_deref(),
                ended_at.as_str(),
                id
            ],
        )
        .map_err(|error| format!("failed to close websocket session: {error}"))?;
    Ok(())
}

pub fn upgrade_ws_session_close(
    connection: &Connection,
    id: i64,
    close_code: u16,
    close_reason: Option<String>,
) -> Result<(), String> {
    // 错误终结后对端关闭帧才到达时，以干净关闭结果覆盖（terminated 状态保留原 ended_at）。
    let now = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
    connection
        .execute(
            "UPDATE websocket_sessions
             SET status = 'closed', close_code = ?1, close_reason = ?2,
                 ended_at = COALESCE(ended_at, ?3), updated_at = ?3
             WHERE id = ?4",
            params![close_code, close_reason.as_deref(), now.as_str(), id],
        )
        .map_err(|error| format!("failed to upgrade websocket session close: {error}"))?;
    Ok(())
}

pub fn update_ws_frame(
    connection: &Connection,
    id: i64,
    payload: Option<Vec<u8>>,
    set_intercepted: bool,
    set_modified: bool,
    set_dropped: bool,
    truncated: Option<bool>,
) -> Result<(), String> {
    let updated_at = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
    if let Some(payload) = payload {
        let size = payload.len() as i64;
        connection
            .execute(
                "UPDATE websocket_frames SET payload = ?, size = ?, updated_at = ? WHERE id = ?",
                params![payload.as_slice(), size, updated_at.as_str(), id],
            )
            .map_err(|error| error.to_string())?;
    }
    if set_intercepted {
        connection
            .execute(
                "UPDATE websocket_frames SET is_intercepted = 1, updated_at = ? WHERE id = ?",
                params![updated_at.as_str(), id],
            )
            .map_err(|error| error.to_string())?;
    }
    if set_modified {
        connection
            .execute(
                "UPDATE websocket_frames SET is_modified = 1, updated_at = ? WHERE id = ?",
                params![updated_at.as_str(), id],
            )
            .map_err(|error| error.to_string())?;
    }
    if set_dropped {
        connection
            .execute(
                "UPDATE websocket_frames SET is_dropped = 1, updated_at = ? WHERE id = ?",
                params![updated_at.as_str(), id],
            )
            .map_err(|error| error.to_string())?;
    }
    if let Some(truncated) = truncated {
        connection
            .execute(
                "UPDATE websocket_frames SET truncated = ?, updated_at = ? WHERE id = ?",
                params![truncated, updated_at.as_str(), id],
            )
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

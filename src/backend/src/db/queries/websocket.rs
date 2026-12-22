use rusqlite::{params, Connection, Row};

use crate::dto::{
    WsFrameDetailDto, WsFrameDto, WsFrameFeedPageDto, WsFrameFeedRowDto, WsSessionDto, WsStatsDto,
};

use super::common::{get_bool, get_i64, get_opt_string, get_string};

const LIST_SESSIONS_SQL: &str = r#"
SELECT
    id, request_id, url, host, path, is_tls, client_addr, listen_port, status,
    close_code, close_reason, frame_count_c2s, frame_count_s2c,
    byte_count_c2s, byte_count_s2c, started_at, ended_at
FROM websocket_sessions
ORDER BY started_at DESC, id DESC
LIMIT ? OFFSET ?
"#;

pub fn list_websocket_sessions(
    connection: &Connection,
    limit: i64,
    offset: i64,
) -> Result<Vec<WsSessionDto>, String> {
    let limit = if limit <= 0 { 100 } else { limit.min(5000) };
    let offset = offset.max(0);
    let mut statement = connection
        .prepare(LIST_SESSIONS_SQL)
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(params![limit, offset], map_session_row)
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn map_session_row(row: &Row<'_>) -> rusqlite::Result<WsSessionDto> {
    Ok(WsSessionDto {
        id: get_i64(row, 0),
        request_id: row.get(1)?,
        url: get_string(row, 2),
        host: get_string(row, 3),
        path: get_string(row, 4),
        is_tls: get_bool(row, 5),
        client_addr: get_opt_string(row, 6),
        listen_port: row.get(7)?,
        status: get_string(row, 8),
        close_code: row.get(9)?,
        close_reason: get_opt_string(row, 10),
        frame_count_c2s: get_i64(row, 11),
        frame_count_s2c: get_i64(row, 12),
        byte_count_c2s: get_i64(row, 13),
        byte_count_s2c: get_i64(row, 14),
        started_at: get_string(row, 15),
        ended_at: get_opt_string(row, 16),
    })
}

const LIST_FRAMES_SQL: &str = r#"
SELECT
    id, session_id, direction, frame_type, size,
    is_intercepted, is_modified, is_dropped, truncated, timestamp
FROM websocket_frames
WHERE session_id = ?1
  AND (?2 = '' OR direction = ?2)
  AND (?3 = '' OR frame_type = ?3)
ORDER BY id DESC
LIMIT ?4 OFFSET ?5
"#;

pub struct WsFrameFilter<'a> {
    pub session_id: i64,
    pub direction: Option<&'a str>,
    pub frame_type: Option<&'a str>,
    pub limit: i64,
    pub offset: i64,
}

pub fn list_websocket_frames(
    connection: &Connection,
    filter: &WsFrameFilter<'_>,
) -> Result<Vec<WsFrameDto>, String> {
    let direction = filter.direction.unwrap_or("");
    let frame_type = filter.frame_type.unwrap_or("");
    let limit = if filter.limit <= 0 {
        100
    } else {
        filter.limit.min(5000)
    };
    let offset = filter.offset.max(0);
    let mut statement = connection
        .prepare(LIST_FRAMES_SQL)
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(
            params![filter.session_id, direction, frame_type, limit, offset],
            map_frame_row,
        )
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn map_frame_row(row: &Row<'_>) -> rusqlite::Result<WsFrameDto> {
    Ok(WsFrameDto {
        id: get_i64(row, 0),
        session_id: get_i64(row, 1),
        direction: get_string(row, 2),
        frame_type: get_string(row, 3),
        size: get_i64(row, 4),
        is_intercepted: get_bool(row, 5),
        is_modified: get_bool(row, 6),
        is_dropped: get_bool(row, 7),
        truncated: get_bool(row, 8),
        preview: None,
        timestamp: get_string(row, 9),
    })
}

pub fn get_websocket_frame(
    connection: &Connection,
    id: i64,
) -> Result<Option<WsFrameDetailDto>, String> {
    let detail = (|| -> rusqlite::Result<Option<WsFrameDetailDto>> {
        let mut statement = connection.prepare(
            "SELECT session_id, direction, frame_type, payload, size, is_modified, is_dropped,
                    truncated, timestamp
             FROM websocket_frames WHERE id = ?",
        )?;
        let mut rows = statement.query(params![id])?;
        let Some(row) = rows.next()? else {
            return Ok(None);
        };
        let session_id: i64 = row.get(0)?;
        let direction: String = row.get(1)?;
        let frame_type: String = row.get(2)?;
        let payload: Vec<u8> = row.get(3).unwrap_or_default();
        let size: i64 = row.get(4)?;
        let is_modified: bool = row.get(5)?;
        let is_dropped: bool = row.get(6)?;
        let truncated: bool = row.get(7)?;
        let timestamp: String = row.get(8)?;
        let (text, payload_base64) = if frame_type == "text" {
            (Some(String::from_utf8_lossy(&payload).into_owned()), None)
        } else {
            (None, Some(base64_encode(&payload)))
        };
        Ok(Some(WsFrameDetailDto {
            id,
            session_id,
            direction,
            frame_type,
            text,
            payload_base64,
            size,
            is_modified,
            is_dropped,
            truncated,
            timestamp,
        }))
    })();
    detail.map_err(|error| error.to_string())
}

pub struct WsFrameFeedFilter<'a> {
    pub direction: Option<&'a str>,
    pub frame_type: Option<&'a str>,
    pub session_id: Option<i64>,
    pub search: Option<&'a str>,
    pub sort: Option<&'a str>,
    pub order: Option<&'a str>,
    pub limit: i64,
    pub offset: i64,
}

/// 帧列表排序子句：字段白名单映射为固定 SQL 表达式，非法/缺失回退默认 id 倒序。
fn feed_order_clause(sort: Option<&str>, order: Option<&str>) -> String {
    let expression = match sort {
        Some("id") => "f.id",
        Some("direction") => "f.direction",
        Some("type") | Some("frame_type") => "f.frame_type",
        Some("size") => "f.size",
        Some("timestamp") => "COALESCE(julianday(f.timestamp), 0)",
        Some("flags") => "(f.is_modified + f.is_dropped + f.is_intercepted + f.truncated)",
        _ => return "f.id DESC".to_string(),
    };
    let direction = if order == Some("asc") { "ASC" } else { "DESC" };
    format!("{expression} {direction}, f.id DESC")
}

const FRAME_FEED_FROM: &str = r#"
FROM websocket_frames f
JOIN websocket_sessions s ON s.id = f.session_id
WHERE (?1 = '' OR f.direction = ?1)
  AND (?2 = '' OR f.frame_type = ?2)
  AND (?3 = 0 OR f.session_id = ?3)
  AND (?4 = '' OR s.url LIKE '%' || ?4 || '%' OR s.host LIKE '%' || ?4 || '%')
"#;

/// 跨会话帧列表（Burp 风格扁平表格）：只查元数据，不读 payload。
pub fn list_websocket_frame_feed(
    connection: &Connection,
    filter: &WsFrameFeedFilter<'_>,
) -> Result<WsFrameFeedPageDto, String> {
    let direction = filter.direction.unwrap_or("");
    let frame_type = filter.frame_type.unwrap_or("");
    let session_id = filter.session_id.unwrap_or(0);
    let search = filter.search.unwrap_or("");
    let limit = if filter.limit <= 0 {
        100
    } else {
        filter.limit.min(5000)
    };
    let offset = filter.offset.max(0);

    let total: i64 = connection
        .query_row(
            &format!("SELECT COUNT(*) {FRAME_FEED_FROM}"),
            params![direction, frame_type, session_id, search],
            |row| row.get(0),
        )
        .map_err(|error| error.to_string())?;

    let order_clause = feed_order_clause(filter.sort, filter.order);
    let sql = format!(
        "SELECT f.id, f.session_id, f.direction, f.frame_type, f.size,
                f.is_intercepted, f.is_modified, f.is_dropped, f.truncated, f.timestamp,
                s.url, s.host, s.is_tls, s.listen_port
         {FRAME_FEED_FROM}
         ORDER BY {order_clause}
         LIMIT ?5 OFFSET ?6"
    );
    let mut statement = connection
        .prepare(&sql)
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(
            params![direction, frame_type, session_id, search, limit, offset],
            map_frame_feed_row,
        )
        .map_err(|error| error.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;
    Ok(WsFrameFeedPageDto { rows, total })
}

fn map_frame_feed_row(row: &Row<'_>) -> rusqlite::Result<WsFrameFeedRowDto> {
    Ok(WsFrameFeedRowDto {
        id: get_i64(row, 0),
        session_id: get_i64(row, 1),
        direction: get_string(row, 2),
        frame_type: get_string(row, 3),
        size: get_i64(row, 4),
        is_intercepted: get_bool(row, 5),
        is_modified: get_bool(row, 6),
        is_dropped: get_bool(row, 7),
        truncated: get_bool(row, 8),
        timestamp: get_string(row, 9),
        url: get_string(row, 10),
        host: get_string(row, 11),
        is_tls: get_bool(row, 12),
        listen_port: row.get(13)?,
    })
}

pub fn websocket_stats(connection: &Connection) -> Result<WsStatsDto, String> {
    let (total_frames, c2s_frames, s2c_frames): (i64, i64, i64) = connection
        .query_row(
            "SELECT COUNT(*),
                    COALESCE(SUM(CASE WHEN direction = 'c2s' THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN direction = 's2c' THEN 1 ELSE 0 END), 0)
             FROM websocket_frames",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .map_err(|error| error.to_string())?;
    let (open_sessions, total_sessions): (i64, i64) = connection
        .query_row(
            "SELECT COALESCE(SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END), 0), COUNT(*)
             FROM websocket_sessions",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map_err(|error| error.to_string())?;
    Ok(WsStatsDto {
        total_frames,
        c2s_frames,
        s2c_frames,
        open_sessions,
        total_sessions,
    })
}

fn base64_encode(data: &[u8]) -> String {
    use base64::Engine;
    base64::engine::general_purpose::STANDARD.encode(data)
}

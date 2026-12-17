use chrono::{SecondsFormat, Utc};
use rusqlite::{params, Connection};

use super::ReplayRecordInsert;

pub fn insert_replay(
    connection: &Connection,
    data: &ReplayRecordInsert,
) -> Result<(i64, i64), String> {
    let headers = serde_json::to_string(&data.headers).unwrap_or_else(|_| "{}".to_string());
    let seq: i64 = connection
        .query_row(
            "SELECT COALESCE(MAX(seq), 0) + 1 FROM replay_records WHERE project_id = ?1",
            params![data.project_id],
            |row| row.get(0),
        )
        .map_err(|error| format!("failed to allocate replay seq: {error}"))?;
    connection
        .execute(
            "INSERT INTO replay_records (
                project_id, original_request_id, method, url, host, path, query, headers, body,
                replay_count, concurrency, delay, timeout, executed_at, duration, status_code,
                response_size, response_body, success, error_message, created_at, updated_at, seq
             ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9,
                ?10, ?11, ?12, ?13, ?14, ?15, ?16,
                ?17, ?18, ?19, ?20, ?14, ?14, ?21
             )",
            params![
                data.project_id,
                data.original_request_id,
                data.method.as_str(),
                data.url.as_str(),
                data.host.as_str(),
                data.path.as_str(),
                data.query.as_deref(),
                headers.as_str(),
                data.body.as_slice(),
                data.replay_count,
                data.concurrency,
                data.delay,
                data.timeout,
                data.executed_at.as_str(),
                data.duration,
                data.status_code,
                data.response_size,
                data.response_body.as_slice(),
                data.success,
                data.error_message.as_deref(),
                seq,
            ],
        )
        .map_err(|error| format!("failed to insert replay record: {error}"))?;
    Ok((connection.last_insert_rowid(), seq))
}

pub fn update_metadata(
    connection: &Connection,
    id: i64,
    note: Option<String>,
    color: Option<String>,
) -> Result<(), String> {
    let updated_at = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
    if let Some(note) = note {
        connection
            .execute(
                "UPDATE requests SET note = ?, updated_at = ? WHERE id = ?",
                params![note.as_str(), updated_at.as_str(), id],
            )
            .map_err(|error| error.to_string())?;
    }
    if let Some(color) = color {
        let value = if color.is_empty() { None } else { Some(color) };
        connection
            .execute(
                "UPDATE requests SET color = ?, updated_at = ? WHERE id = ?",
                params![value.as_deref(), updated_at.as_str(), id],
            )
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

use chrono::{SecondsFormat, Utc};
use rusqlite::{params, Connection};

use super::{RequestInsert, ResponseInsert};

pub fn insert_request(
    connection: &Connection,
    data: &RequestInsert,
    sequence: i64,
) -> Result<i64, String> {
    let timestamp = if data.timestamp.is_empty() {
        Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
    } else {
        data.timestamp.clone()
    };
    let headers = serde_json::to_string(&data.headers).unwrap_or_else(|_| "{}".to_string());

    connection
        .execute(
            "INSERT INTO requests (
                project_id, sequence_number, method, url, host, path, query, headers, body, content_type,
                note, color, display_index, port, ip_address, is_tls, has_params, has_body_params,
                listen_port, is_modified, file_extension, page_title, user_agent, referrer, start_time,
                end_time, data_sequence, status_code, date_time, response_length, timestamp, created_at,
                updated_at, source, logger_captured
             ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10,
                ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18,
                ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26,
                ?27, 0, ?28, 0, ?28, ?28, ?28, ?29, ?30
             )",
            params![
                data.project_id,
                sequence,
                data.method.as_str(),
                data.url.as_str(),
                data.host.as_str(),
                data.path.as_str(),
                data.query.as_deref(),
                headers.as_str(),
                data.body.as_slice(),
                data.content_type.as_deref(),
                data.note.as_deref(),
                data.color.as_deref(),
                sequence,
                data.port,
                data.ip_address.as_deref(),
                data.is_tls,
                data.has_params,
                data.has_body_params,
                data.listen_port,
                data.is_modified,
                data.file_extension.as_deref(),
                data.page_title.as_deref(),
                data.user_agent.as_deref(),
                data.referrer.as_deref(),
                data.start_time.as_deref(),
                data.end_time.as_deref(),
                sequence,
                timestamp.as_str(),
                data.source.as_str(),
                data.logger_captured,
            ],
        )
        .map_err(|error| format!("failed to insert request: {error}"))?;
    Ok(connection.last_insert_rowid())
}

pub fn insert_response(connection: &Connection, data: &ResponseInsert) -> Result<i64, String> {
    let timestamp = if data.timestamp.is_empty() {
        Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
    } else {
        data.timestamp.clone()
    };
    let headers = serde_json::to_string(&data.headers).unwrap_or_else(|_| "{}".to_string());

    connection
        .execute(
            "INSERT INTO responses (
                request_id, status_code, status, headers, body, content_type,
                size, duration, timestamp, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, ?9)",
            params![
                data.request_id,
                data.status_code,
                data.status.as_str(),
                headers.as_str(),
                data.body.as_slice(),
                data.content_type.as_deref(),
                data.size,
                data.duration,
                timestamp.as_str(),
            ],
        )
        .map_err(|error| format!("failed to insert response: {error}"))?;
    let id = connection.last_insert_rowid();
    let sql = if data.promote_logger {
        "UPDATE requests SET status_code = ?, response_length = ?, updated_at = ?, logger_captured = 1 WHERE id = ?"
    } else {
        "UPDATE requests SET status_code = ?, response_length = ?, updated_at = ? WHERE id = ?"
    };
    connection
        .execute(
            sql,
            params![
                data.status_code,
                data.size,
                timestamp.as_str(),
                data.request_id
            ],
        )
        .map_err(|error| format!("failed to update request response metadata: {error}"))?;
    Ok(id)
}

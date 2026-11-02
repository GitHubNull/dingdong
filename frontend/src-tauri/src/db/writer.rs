use std::collections::HashMap;
use std::path::PathBuf;

use chrono::{SecondsFormat, Utc};
use rusqlite::{params, Connection};
use tokio::sync::{mpsc, oneshot};
use tracing::{error, warn};

type Reply<T> = oneshot::Sender<Result<T, String>>;

#[derive(Debug, Clone)]
pub struct RequestInsert {
    pub project_id: i64,
    pub method: String,
    pub url: String,
    pub host: String,
    pub path: String,
    pub query: Option<String>,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
    pub content_type: Option<String>,
    pub timestamp: String,
    pub port: i64,
    pub listen_port: Option<i64>,
    pub ip_address: Option<String>,
    pub is_tls: bool,
    pub has_params: bool,
    pub has_body_params: bool,
    pub is_modified: bool,
    pub file_extension: Option<String>,
    pub user_agent: Option<String>,
    pub referrer: Option<String>,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub page_title: Option<String>,
    pub note: Option<String>,
    pub color: Option<String>,
}

#[derive(Debug)]
pub struct ResponseInsert {
    pub request_id: i64,
    pub status_code: i64,
    pub status: String,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
    pub content_type: Option<String>,
    pub size: i64,
    pub duration: i64,
    pub timestamp: String,
}

#[derive(Debug)]
pub struct ReplayRecordInsert {
    pub project_id: i64,
    pub original_request_id: i64,
    pub method: String,
    pub url: String,
    pub host: String,
    pub path: String,
    pub query: Option<String>,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
    pub replay_count: i64,
    pub concurrency: i64,
    pub delay: i64,
    pub timeout: i64,
    pub executed_at: String,
    pub duration: i64,
    pub status_code: i64,
    pub response_size: i64,
    pub response_body: Vec<u8>,
    pub success: bool,
    pub error_message: Option<String>,
}

#[allow(dead_code)]
pub enum WriteJob {
    InsertRequest {
        data: Box<RequestInsert>,
        reply: Reply<(i64, i64)>,
    },
    InsertResponse {
        data: Box<ResponseInsert>,
        reply: Reply<i64>,
    },
    InsertReplay {
        data: Box<ReplayRecordInsert>,
        reply: Reply<i64>,
    },
    DeleteRequest {
        id: i64,
        reply: Reply<()>,
    },
    DeleteRequests {
        ids: Vec<i64>,
        reply: Reply<i64>,
    },
    Clear {
        reply: Reply<()>,
    },
    UpdateMetadata {
        id: i64,
        note: Option<String>,
        color: Option<String>,
        reply: Reply<()>,
    },
    InsertLogs {
        logs: Vec<crate::db::log_writer::LogInsert>,
        db_limit: i64,
    },
    ClearLogs {
        reply: Reply<()>,
    },
}

pub fn run(path: PathBuf, mut receiver: mpsc::Receiver<WriteJob>) {
    let connection = match open_writer(&path) {
        Ok(connection) => connection,
        Err(error) => {
            error!(%error, "failed to open storage writer");
            return;
        }
    };
    let mut next_sequence: i64 = connection
        .query_row(
            "SELECT COALESCE(MAX(sequence_number), 0) FROM requests",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    let mut log_batches: u32 = 0;

    while let Some(job) = receiver.blocking_recv() {
        match job {
            WriteJob::InsertRequest { data, reply } => {
                next_sequence += 1;
                let sequence = next_sequence;
                let result = insert_request(&connection, &data, sequence);
                let _ = reply.send(result.map(|id| (id, sequence)));
            }
            WriteJob::InsertResponse { data, reply } => {
                let result = insert_response(&connection, &data);
                let _ = reply.send(result);
            }
            WriteJob::InsertReplay { data, reply } => {
                let result = insert_replay(&connection, &data);
                let _ = reply.send(result);
            }
            WriteJob::DeleteRequest { id, reply } => {
                let result = connection
                    .execute("DELETE FROM requests WHERE id = ?", params![id])
                    .map(|_| ())
                    .map_err(|error| error.to_string());
                let _ = reply.send(result);
            }
            WriteJob::DeleteRequests { ids, reply } => {
                let mut deleted = 0;
                for id in ids {
                    match connection.execute("DELETE FROM requests WHERE id = ?", params![id]) {
                        Ok(count) => deleted += count as i64,
                        Err(error) => warn!(%error, id, "failed to delete request"),
                    }
                }
                let _ = reply.send(Ok(deleted));
            }
            WriteJob::Clear { reply } => {
                let result = connection
                    .execute_batch(
                        "DELETE FROM responses;
                         DELETE FROM requests;
                         DELETE FROM sqlite_sequence WHERE name IN ('requests', 'responses');",
                    )
                    .map_err(|error| error.to_string());
                if result.is_ok() {
                    next_sequence = 0;
                }
                let _ = reply.send(result);
            }
            WriteJob::UpdateMetadata {
                id,
                note,
                color,
                reply,
            } => {
                let result = update_metadata(&connection, id, note, color);
                let _ = reply.send(result);
            }
            WriteJob::InsertLogs { logs, db_limit } => {
                if crate::db::log_writer::insert_logs(&connection, &logs).is_ok() {
                    log_batches += 1;
                    if log_batches >= 64 {
                        log_batches = 0;
                        let _ = crate::db::log_writer::trim_to_limit(&connection, db_limit);
                    }
                }
            }
            WriteJob::ClearLogs { reply } => {
                let result = crate::db::log_writer::clear_logs(&connection);
                let _ = reply.send(result);
            }
        }
    }
}

fn open_writer(path: &PathBuf) -> Result<Connection, String> {
    let connection = Connection::open(path).map_err(|error| error.to_string())?;
    connection
        .execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA busy_timeout = 5000;
             PRAGMA foreign_keys = ON;",
        )
        .map_err(|error| error.to_string())?;
    Ok(connection)
}

fn insert_request(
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
                updated_at
             ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10,
                ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18,
                ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26,
                ?27, 0, ?28, 0, ?28, ?28, ?28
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
            ],
        )
        .map_err(|error| format!("failed to insert request: {error}"))?;
    Ok(connection.last_insert_rowid())
}

fn insert_response(connection: &Connection, data: &ResponseInsert) -> Result<i64, String> {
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
    connection
        .execute(
            "UPDATE requests SET status_code = ?, response_length = ?, updated_at = ? WHERE id = ?",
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

fn insert_replay(connection: &Connection, data: &ReplayRecordInsert) -> Result<i64, String> {
    let headers = serde_json::to_string(&data.headers).unwrap_or_else(|_| "{}".to_string());
    connection
        .execute(
            "INSERT INTO replay_records (
                project_id, original_request_id, method, url, host, path, query, headers, body,
                replay_count, concurrency, delay, timeout, executed_at, duration, status_code,
                response_size, response_body, success, error_message, created_at, updated_at
             ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9,
                ?10, ?11, ?12, ?13, ?14, ?15, ?16,
                ?17, ?18, ?19, ?20, ?14, ?14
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
            ],
        )
        .map_err(|error| format!("failed to insert replay record: {error}"))?;
    Ok(connection.last_insert_rowid())
}

fn update_metadata(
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

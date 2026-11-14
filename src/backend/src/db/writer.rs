use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use rusqlite::{params, Connection};
use tokio::sync::{mpsc, oneshot};
use tracing::{error, warn};

mod http_writer;
mod replay_writer;
mod switch;
mod ws_writer;

pub use http_writer::{insert_request, insert_response};
pub use replay_writer::{insert_replay, update_metadata};
pub use ws_writer::{
    close_ws_session, insert_ws_frame, insert_ws_session, update_ws_frame,
    upgrade_ws_session_close, WsFrameInsert, WsSessionInsert,
};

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
    pub source: String,
    pub logger_captured: bool,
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
    pub promote_logger: bool,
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
    InsertWsSession {
        data: Box<WsSessionInsert>,
        reply: Reply<i64>,
    },
    InsertWsFrame {
        data: Box<WsFrameInsert>,
        reply: Reply<i64>,
    },
    CloseWsSession {
        id: i64,
        close_code: Option<u16>,
        close_reason: Option<String>,
        error: bool,
        reply: Reply<()>,
    },
    UpgradeWsSessionClose {
        id: i64,
        close_code: u16,
        close_reason: Option<String>,
        reply: Reply<()>,
    },
    UpdateWsFrame {
        id: i64,
        payload: Option<Vec<u8>>,
        set_intercepted: bool,
        set_modified: bool,
        set_dropped: bool,
        truncated: Option<bool>,
        reply: Reply<()>,
    },
    DeleteWsSessions {
        ids: Vec<i64>,
        reply: Reply<i64>,
    },
    ClearWebsocket {
        reply: Reply<()>,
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
    RemoveTrafficEntries {
        ids: Vec<i64>,
        reply: Reply<i64>,
    },
    ClearTraffic {
        reply: Reply<i64>,
    },
    InsertLogs {
        logs: Vec<crate::db::log_writer::LogInsert>,
        db_limit: i64,
    },
    ClearLogs {
        reply: Reply<()>,
    },
    Switch {
        path: PathBuf,
        reply: Reply<()>,
    },
}

pub fn run(path: PathBuf, mut receiver: mpsc::Receiver<WriteJob>, mutation_epoch: Arc<AtomicU64>) {
    let mut connection = match open_writer(&path) {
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
        let counts_as_mutation = !matches!(
            job,
            WriteJob::InsertLogs { .. } | WriteJob::ClearLogs { .. } | WriteJob::Switch { .. }
        );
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
            WriteJob::InsertWsSession { data, reply } => {
                let result = insert_ws_session(&connection, &data);
                let _ = reply.send(result);
            }
            WriteJob::InsertWsFrame { data, reply } => {
                let result = insert_ws_frame(&connection, &data);
                let _ = reply.send(result);
            }
            WriteJob::CloseWsSession {
                id,
                close_code,
                close_reason,
                error,
                reply,
            } => {
                let result = close_ws_session(&connection, id, close_code, close_reason, error);
                let _ = reply.send(result);
            }
            WriteJob::UpgradeWsSessionClose {
                id,
                close_code,
                close_reason,
                reply,
            } => {
                let result = upgrade_ws_session_close(&connection, id, close_code, close_reason);
                let _ = reply.send(result);
            }
            WriteJob::UpdateWsFrame {
                id,
                payload,
                set_intercepted,
                set_modified,
                set_dropped,
                truncated,
                reply,
            } => {
                let result = update_ws_frame(
                    &connection,
                    id,
                    payload,
                    set_intercepted,
                    set_modified,
                    set_dropped,
                    truncated,
                );
                let _ = reply.send(result);
            }
            WriteJob::DeleteWsSessions { ids, reply } => {
                let mut deleted = 0;
                for id in ids {
                    match connection
                        .execute("DELETE FROM websocket_sessions WHERE id = ?", params![id])
                    {
                        Ok(count) => deleted += count as i64,
                        Err(error) => warn!(%error, id, "failed to delete websocket session"),
                    }
                }
                let _ = reply.send(Ok(deleted));
            }
            WriteJob::ClearWebsocket { reply } => {
                let result = connection
                    .execute_batch(
                        "DELETE FROM websocket_frames;
                         DELETE FROM websocket_sessions;
                         DELETE FROM sqlite_sequence WHERE name IN ('websocket_sessions', 'websocket_frames');",
                    )
                    .map_err(|error| error.to_string());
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
            WriteJob::RemoveTrafficEntries { ids, reply } => {
                let mut updated = 0;
                for id in ids {
                    match connection.execute(
                        "UPDATE requests SET logger_captured = 0 WHERE id = ? AND logger_captured = 1",
                        params![id],
                    ) {
                        Ok(count) => updated += count as i64,
                        Err(error) => warn!(%error, id, "failed to remove traffic entry"),
                    }
                }
                let _ = reply.send(Ok(updated));
            }
            WriteJob::ClearTraffic { reply } => {
                let result = connection
                    .execute(
                        "UPDATE requests SET logger_captured = 0 WHERE logger_captured = 1",
                        [],
                    )
                    .map(|count| count as i64)
                    .map_err(|error| error.to_string());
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
            WriteJob::Switch { path, reply } => {
                let result = switch::switch_database(&mut connection, &path, &mut next_sequence);
                if result.is_ok() {
                    log_batches = 0;
                }
                let _ = reply.send(result);
            }
        }
        if counts_as_mutation {
            mutation_epoch.fetch_add(1, Ordering::Relaxed);
        }
    }
}

fn open_writer(path: &Path) -> Result<Connection, String> {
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

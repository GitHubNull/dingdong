use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use rusqlite::{params, Connection};
use tokio::sync::mpsc;
use tracing::{error, warn};

mod authz_ext_writer;
mod authz_writer;
mod http_writer;
mod jobs;
mod replay_writer;
mod switch;
mod ws_writer;

pub use http_writer::{insert_request, insert_response};
pub use jobs::{ReplayRecordInsert, RequestInsert, ResponseInsert, WriteJob};
pub use replay_writer::{insert_replay, update_metadata};
pub use ws_writer::{
    close_ws_session, insert_ws_frame, insert_ws_session, update_ws_frame,
    upgrade_ws_session_close, WsFrameInsert, WsSessionInsert,
};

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
            WriteJob::AuthzSaveTarget { data, reply } => {
                let result = authz_writer::save_target(&connection, &data);
                let _ = reply.send(result);
            }
            WriteJob::AuthzDeleteTarget { id, reply } => {
                let result = authz_writer::delete_target(&connection, id);
                let _ = reply.send(result);
            }
            WriteJob::AuthzSaveRule { rule, reply } => {
                let result = authz_writer::save_rule(&connection, &rule);
                let _ = reply.send(result);
            }
            WriteJob::AuthzDeleteRule { id, reply } => {
                let result = authz_writer::delete_rule(&connection, id);
                let _ = reply.send(result);
            }
            WriteJob::AuthzSaveConfig { config, reply } => {
                let result = authz_ext_writer::save_config(&connection, &config);
                let _ = reply.send(result);
            }
            WriteJob::AuthzSaveScopeEntry { entry, reply } => {
                let result = authz_ext_writer::save_scope_entry(&connection, &entry);
                let _ = reply.send(result);
            }
            WriteJob::AuthzDeleteScopeEntry { id, reply } => {
                let result = authz_ext_writer::delete_scope_entry(&connection, id);
                let _ = reply.send(result);
            }
            WriteJob::AuthzSaveDedupConfig { config, reply } => {
                let result = authz_ext_writer::save_dedup_config(&connection, &config);
                let _ = reply.send(result);
            }
            WriteJob::AuthzDeleteDedupConfig { id, reply } => {
                let result = authz_ext_writer::delete_dedup_config(&connection, id);
                let _ = reply.send(result);
            }
            WriteJob::AuthzClearDedupConfigs { reply } => {
                let result = authz_ext_writer::clear_dedup_configs(&connection);
                let _ = reply.send(result);
            }
            WriteJob::AuthzSaveApiRule { rule, reply } => {
                let result = authz_ext_writer::save_api_rule(&connection, &rule);
                let _ = reply.send(result);
            }
            WriteJob::AuthzDeleteApiRule { id, reply } => {
                let result = authz_ext_writer::delete_api_rule(&connection, id);
                let _ = reply.send(result);
            }
            WriteJob::AuthzClearApiRules { reply } => {
                let result = authz_ext_writer::clear_api_rules(&connection);
                let _ = reply.send(result);
            }
            WriteJob::AuthzUpdateTargetApi { id, api, reply } => {
                let result = authz_ext_writer::update_target_api(&connection, id, &api);
                let _ = reply.send(result);
            }
            WriteJob::AuthzSaveTestInfo { info, reply } => {
                let result = authz_ext_writer::save_test_info(&connection, &info);
                let _ = reply.send(result);
            }
            WriteJob::AuthzDeleteTestInfo { reply } => {
                let result = authz_ext_writer::delete_test_info(&connection);
                let _ = reply.send(result);
            }
            WriteJob::AuthzCreateRun { run, reply } => {
                let result = authz_writer::create_run(&connection, &run);
                let _ = reply.send(result);
            }
            WriteJob::AuthzUpdateRun {
                id,
                status,
                completed,
                escalated,
                finished_at,
                reply,
            } => {
                let result = authz_writer::update_run(
                    &connection,
                    id,
                    &status,
                    completed,
                    escalated,
                    finished_at.as_deref(),
                );
                let _ = reply.send(result);
            }
            WriteJob::AuthzDeleteRun { id, reply } => {
                let result = authz_writer::delete_run(&connection, id);
                let _ = reply.send(result);
            }
            WriteJob::AuthzClearRuns { reply } => {
                let result = authz_writer::clear_runs(&connection);
                let _ = reply.send(result);
            }
            WriteJob::AuthzInsertResult { result, reply } => {
                let insert_result = authz_writer::insert_result(&connection, &result);
                let _ = reply.send(insert_result);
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

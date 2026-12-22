use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, RwLock};
use std::time::Duration;

use rusqlite::{Connection, OpenFlags};
use tokio::sync::{mpsc, oneshot};

mod authz_ext_impl;
mod authz_impl;
pub mod layout;
pub mod log_writer;
pub mod queries;
pub mod schema;
pub(crate) mod schema_authz;
mod switch;
mod traffic_store;
mod writer;

pub use layout::StorageLayout;
pub use log_writer::LogInsert;
pub use writer::{
    ReplayRecordInsert, RequestInsert, ResponseInsert, WsFrameInsert, WsSessionInsert,
};

use crate::dto::{
    ReplayRecordDto, RequestDto, RequestWithResponse, SiteMapHostDto, SiteMapRequestDto,
    Statistics, WsFrameDetailDto, WsFrameDto, WsSessionDto, WsStatsDto,
};

#[derive(Clone)]
pub struct Db {
    inner: Arc<Inner>,
}

struct Inner {
    path: RwLock<PathBuf>,
    writer_tx: mpsc::Sender<writer::WriteJob>,
    mutation_epoch: Arc<AtomicU64>,
}

impl Db {
    pub fn new(path: PathBuf) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|error| format!("failed to create database directory: {error}"))?;
        }

        switch::initialize_database(&path)?;

        let (writer_tx, writer_rx) = mpsc::channel(4096);
        let writer_path = path.clone();
        let mutation_epoch = Arc::new(AtomicU64::new(0));
        let writer_epoch = Arc::clone(&mutation_epoch);
        std::thread::Builder::new()
            .name("dingdong-db-writer".to_string())
            .spawn(move || writer::run(writer_path, writer_rx, writer_epoch))
            .map_err(|error| format!("failed to spawn storage writer: {error}"))?;

        Ok(Self {
            inner: Arc::new(Inner {
                path: RwLock::new(path),
                writer_tx,
                mutation_epoch,
            }),
        })
    }

    pub fn mutation_epoch(&self) -> u64 {
        self.inner.mutation_epoch.load(Ordering::Relaxed)
    }

    async fn send_job<T>(
        &self,
        build: impl FnOnce(oneshot::Sender<Result<T, String>>) -> writer::WriteJob,
    ) -> Result<T, String> {
        let (reply_tx, reply_rx) = oneshot::channel();
        self.inner
            .writer_tx
            .send(build(reply_tx))
            .await
            .map_err(|_| "storage writer stopped".to_string())?;
        reply_rx
            .await
            .map_err(|_| "storage writer dropped reply".to_string())?
    }

    #[allow(dead_code)]
    pub async fn insert_request(&self, data: RequestInsert) -> Result<(i64, i64), String> {
        self.send_job(|reply| writer::WriteJob::InsertRequest {
            data: Box::new(data),
            reply,
        })
        .await
    }

    #[allow(dead_code)]
    pub async fn insert_response(&self, data: ResponseInsert) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::InsertResponse {
            data: Box::new(data),
            reply,
        })
        .await
    }

    pub async fn insert_replay(&self, data: ReplayRecordInsert) -> Result<(i64, i64), String> {
        self.send_job(|reply| writer::WriteJob::InsertReplay {
            data: Box::new(data),
            reply,
        })
        .await
    }

    pub async fn get_replay_history(
        &self,
        limit: i64,
        offset: i64,
    ) -> Result<Vec<ReplayRecordDto>, String> {
        self.read(move |connection| queries::list_replay_history(connection, limit, offset))
            .await
    }

    pub async fn delete_request(&self, id: i64) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::DeleteRequest { id, reply })
            .await
    }

    pub async fn delete_requests(&self, ids: Vec<i64>) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::DeleteRequests { ids, reply })
            .await
    }

    pub async fn clear_requests(&self) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::Clear { reply })
            .await
    }

    pub async fn update_metadata(
        &self,
        id: i64,
        note: Option<String>,
        color: Option<String>,
    ) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::UpdateMetadata {
            id,
            note,
            color,
            reply,
        })
        .await
    }

    pub async fn read<T, F>(&self, query: F) -> Result<T, String>
    where
        T: Send + 'static,
        F: FnOnce(&Connection) -> Result<T, String> + Send + 'static,
    {
        let path = self.path();
        tokio::task::spawn_blocking(move || {
            let connection = open_read(&path)?;
            query(&connection)
        })
        .await
        .map_err(|error| error.to_string())?
    }

    pub async fn get_requests(&self, limit: i64, offset: i64) -> Result<Vec<RequestDto>, String> {
        self.read(move |connection| queries::list_requests(connection, limit, offset))
            .await
    }

    pub async fn get_request(&self, id: i64) -> Result<Option<RequestWithResponse>, String> {
        self.read(move |connection| queries::get_request(connection, id))
            .await
    }

    pub async fn get_filter_records(
        &self,
        ids: Vec<i64>,
        include_bodies: bool,
    ) -> Result<Vec<queries::FilterRecord>, String> {
        self.read(move |connection| queries::get_filter_records(connection, &ids, include_bodies))
            .await
    }

    pub async fn request_count(&self) -> Result<i64, String> {
        self.read(queries::request_count).await
    }

    pub async fn statistics(&self) -> Result<Statistics, String> {
        self.read(queries::statistics).await
    }

    pub async fn list_site_map(&self) -> Result<Vec<SiteMapHostDto>, String> {
        self.read(queries::list_site_map).await
    }

    pub async fn list_site_map_requests(
        &self,
        host: String,
        path_prefix: Option<String>,
        limit: i64,
    ) -> Result<Vec<SiteMapRequestDto>, String> {
        self.read(move |connection| {
            queries::list_site_map_requests(connection, &host, path_prefix.as_deref(), limit)
        })
        .await
    }

    pub fn submit_logs(&self, logs: Vec<LogInsert>, db_limit: i64) -> Result<(), String> {
        self.inner
            .writer_tx
            .try_send(writer::WriteJob::InsertLogs { logs, db_limit })
            .map_err(|_| "storage writer queue full".to_string())
    }

    pub async fn clear_logs(&self) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::ClearLogs { reply })
            .await
    }

    pub async fn query_logs(&self, query: queries::LogQuery) -> Result<queries::LogPage, String> {
        self.read(move |connection| queries::query_logs(connection, &query))
            .await
    }

    pub async fn last_log_id(&self) -> Result<i64, String> {
        self.read(queries::last_log_id).await
    }

    pub async fn insert_ws_session(&self, data: WsSessionInsert) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::InsertWsSession {
            data: Box::new(data),
            reply,
        })
        .await
    }

    pub async fn insert_ws_frame(&self, data: WsFrameInsert) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::InsertWsFrame {
            data: Box::new(data),
            reply,
        })
        .await
    }

    pub async fn close_ws_session(
        &self,
        id: i64,
        close_code: Option<u16>,
        close_reason: Option<String>,
        error: bool,
    ) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::CloseWsSession {
            id,
            close_code,
            close_reason,
            error,
            reply,
        })
        .await
    }

    pub async fn upgrade_ws_session_close(
        &self,
        id: i64,
        close_code: u16,
        close_reason: Option<String>,
    ) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::UpgradeWsSessionClose {
            id,
            close_code,
            close_reason,
            reply,
        })
        .await
    }

    pub async fn update_ws_frame(
        &self,
        id: i64,
        payload: Option<Vec<u8>>,
        set_intercepted: bool,
        set_modified: bool,
        set_dropped: bool,
        truncated: Option<bool>,
    ) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::UpdateWsFrame {
            id,
            payload,
            set_intercepted,
            set_modified,
            set_dropped,
            truncated,
            reply,
        })
        .await
    }

    #[allow(dead_code)]
    pub async fn delete_ws_sessions(&self, ids: Vec<i64>) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::DeleteWsSessions { ids, reply })
            .await
    }

    pub async fn clear_websocket(&self) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::ClearWebsocket { reply })
            .await
    }

    pub async fn list_websocket_sessions(
        &self,
        limit: i64,
        offset: i64,
    ) -> Result<Vec<WsSessionDto>, String> {
        self.read(move |connection| queries::list_websocket_sessions(connection, limit, offset))
            .await
    }

    pub async fn list_websocket_frames(
        &self,
        session_id: i64,
        direction: Option<String>,
        frame_type: Option<String>,
        limit: i64,
        offset: i64,
    ) -> Result<Vec<WsFrameDto>, String> {
        self.read(move |connection| {
            queries::list_websocket_frames(
                connection,
                &queries::WsFrameFilter {
                    session_id,
                    direction: direction.as_deref(),
                    frame_type: frame_type.as_deref(),
                    limit,
                    offset,
                },
            )
        })
        .await
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn list_websocket_frame_feed(
        &self,
        direction: Option<String>,
        frame_type: Option<String>,
        session_id: Option<i64>,
        search: Option<String>,
        sort: Option<String>,
        order: Option<String>,
        limit: i64,
        offset: i64,
    ) -> Result<crate::dto::WsFrameFeedPageDto, String> {
        self.read(move |connection| {
            queries::list_websocket_frame_feed(
                connection,
                &queries::WsFrameFeedFilter {
                    direction: direction.as_deref(),
                    frame_type: frame_type.as_deref(),
                    session_id,
                    search: search.as_deref(),
                    sort: sort.as_deref(),
                    order: order.as_deref(),
                    limit,
                    offset,
                },
            )
        })
        .await
    }

    pub async fn get_websocket_frame(&self, id: i64) -> Result<Option<WsFrameDetailDto>, String> {
        self.read(move |connection| queries::get_websocket_frame(connection, id))
            .await
    }

    pub async fn websocket_stats(&self) -> Result<WsStatsDto, String> {
        self.read(queries::websocket_stats).await
    }
}

fn open_read(path: &Path) -> Result<Connection, String> {
    let connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|error| error.to_string())?;
    connection
        .busy_timeout(Duration::from_secs(5))
        .map_err(|error| error.to_string())?;
    Ok(connection)
}
#[cfg(test)]
#[path = "authz_flat_tests.rs"]
mod authz_flat_tests;
#[cfg(test)]
#[path = "authz_tests.rs"]
mod authz_tests;
#[cfg(test)]
#[path = "tests.rs"]
mod tests;

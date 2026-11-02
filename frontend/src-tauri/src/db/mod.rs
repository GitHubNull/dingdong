use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use rusqlite::{Connection, OpenFlags};
use tokio::sync::{mpsc, oneshot};

pub mod import;
pub mod log_writer;
pub mod queries;
pub mod schema;
pub mod time;
mod writer;

pub use import::StorageLayout;
pub use log_writer::LogInsert;
pub use writer::{ReplayRecordInsert, RequestInsert, ResponseInsert};

use crate::dto::{
    ReplayRecordDto, RequestDto, RequestWithResponse, SiteMapHostDto, SiteMapRequestDto, Statistics,
};

#[derive(Clone)]
pub struct Db {
    inner: Arc<Inner>,
}

struct Inner {
    path: PathBuf,
    writer_tx: mpsc::Sender<writer::WriteJob>,
}

impl Db {
    pub fn new(path: PathBuf) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|error| format!("failed to create database directory: {error}"))?;
        }

        let connection = Connection::open(&path).map_err(|error| error.to_string())?;
        configure(&connection)?;
        schema::initialize(&connection)?;
        time::normalize_timestamps(&connection)?;
        drop(connection);

        let (writer_tx, writer_rx) = mpsc::channel(4096);
        let writer_path = path.clone();
        std::thread::Builder::new()
            .name("dingdong-db-writer".to_string())
            .spawn(move || writer::run(writer_path, writer_rx))
            .map_err(|error| format!("failed to spawn storage writer: {error}"))?;

        Ok(Self {
            inner: Arc::new(Inner { path, writer_tx }),
        })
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

    pub async fn insert_replay(&self, data: ReplayRecordInsert) -> Result<i64, String> {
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
        let path = self.inner.path.clone();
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
        self.read(|connection| {
            connection
                .query_row("SELECT COUNT(*) FROM requests", [], |row| row.get(0))
                .map_err(|error| error.to_string())
        })
        .await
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
}

fn configure(connection: &Connection) -> Result<(), String> {
    connection
        .execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA busy_timeout = 5000;
             PRAGMA foreign_keys = ON;",
        )
        .map_err(|error| error.to_string())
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
mod tests {
    use std::collections::HashMap;

    use super::*;

    fn sample_request() -> RequestInsert {
        RequestInsert {
            project_id: 1,
            method: "POST".to_string(),
            url: "https://example.com/api".to_string(),
            host: "example.com".to_string(),
            path: "/api".to_string(),
            query: Some("a=1".to_string()),
            headers: HashMap::from([("Content-Type".to_string(), "application/json".to_string())]),
            body: br#"{"hello":"world"}"#.to_vec(),
            content_type: Some("application/json".to_string()),
            timestamp: "2026-10-25T12:00:00.000Z".to_string(),
            port: 443,
            ip_address: Some("127.0.0.1".to_string()),
            is_tls: true,
            has_params: true,
            has_body_params: false,
            listen_port: Some(8888),
            is_modified: false,
            file_extension: None,
            user_agent: Some("test-agent".to_string()),
            referrer: None,
            start_time: Some("2026-10-25T12:00:00.000Z".to_string()),
            end_time: Some("2026-10-25T12:00:01.000Z".to_string()),
            page_title: None,
            note: None,
            color: None,
        }
    }

    #[tokio::test]
    async fn stores_reads_updates_and_deletes_requests() {
        let temp = tempfile::tempdir().unwrap();
        let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();

        let (request_id, sequence) = db.insert_request(sample_request()).await.unwrap();
        assert_eq!(sequence, 1);
        db.insert_response(ResponseInsert {
            request_id,
            status_code: 201,
            status: "Created".to_string(),
            headers: HashMap::new(),
            body: b"created".to_vec(),
            content_type: Some("text/plain".to_string()),
            size: 7,
            duration: 42,
            timestamp: "2026-10-25T12:00:01.000Z".to_string(),
        })
        .await
        .unwrap();

        let list = db.get_requests(100, 0).await.unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].status_code, 201);
        assert_eq!(list[0].body, "");

        let detail = db.get_request(request_id).await.unwrap().unwrap();
        assert_eq!(detail.request.status_code, 201);
        assert_eq!(detail.response.unwrap().body, "Y3JlYXRlZA==");

        db.update_metadata(
            request_id,
            Some("note".to_string()),
            Some("red".to_string()),
        )
        .await
        .unwrap();
        let detail = db.get_request(request_id).await.unwrap().unwrap();
        assert_eq!(detail.request.note.as_deref(), Some("note"));
        assert_eq!(detail.request.color.as_deref(), Some("red"));

        assert_eq!(db.statistics().await.unwrap().total_requests, 1);
        assert_eq!(db.request_count().await.unwrap(), 1);
        db.delete_request(request_id).await.unwrap();
        assert_eq!(db.request_count().await.unwrap(), 0);
    }
}

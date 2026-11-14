use std::path::{Path, PathBuf};

use rusqlite::Connection;

use super::writer;
use super::{schema, time, Db};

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

pub(super) fn initialize_database(path: &Path) -> Result<(), String> {
    let connection = Connection::open(path).map_err(|error| error.to_string())?;
    configure(&connection)?;
    schema::initialize(&connection)?;
    time::normalize_timestamps(&connection)?;
    Ok(())
}

impl Db {
    pub fn path(&self) -> PathBuf {
        self.inner
            .path
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone()
    }

    pub async fn switch_to(&self, path: PathBuf) -> Result<(), String> {
        if !path.is_file() {
            return Err(format!("工程数据库不存在: {}", path.display()));
        }
        initialize_database(&path)?;
        let switch_path = path.clone();
        self.send_job(move |reply| writer::WriteJob::Switch {
            path: switch_path,
            reply,
        })
        .await?;
        *self
            .inner
            .path
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = path;
        Ok(())
    }
}

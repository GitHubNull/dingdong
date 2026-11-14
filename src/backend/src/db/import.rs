use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use rusqlite::backup::Backup;
use rusqlite::{Connection, OpenFlags};
use tracing::{info, warn};

const LEGACY_IDENTIFIER: &str = "com.goditing.desktop";
const LEGACY_DB_NAME: &str = "goditing.db";
const CURRENT_DB_NAME: &str = "dingdong.db";

#[derive(Debug, Clone)]
pub struct StorageLayout {
    pub root: PathBuf,
    pub db_path: PathBuf,
    pub cert_dir: PathBuf,
    pub config_dir: PathBuf,
    pub log_dir: PathBuf,
}

impl StorageLayout {
    pub fn resolve(app_data_dir: &Path) -> Result<Self, String> {
        let root = env::var("DINGDONG_DATA_DIR")
            .ok()
            .filter(|value| !value.trim().is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| app_data_dir.to_path_buf());

        let layout = Self {
            root: root.clone(),
            db_path: root.join("data").join(CURRENT_DB_NAME),
            cert_dir: root.join("certs"),
            config_dir: root.join("config"),
            log_dir: root.join("logs"),
        };

        for directory in [
            layout.db_path.parent(),
            Some(layout.cert_dir.as_path()),
            Some(layout.config_dir.as_path()),
            Some(layout.log_dir.as_path()),
        ]
        .into_iter()
        .flatten()
        {
            fs::create_dir_all(directory)
                .map_err(|error| format!("failed to create {}: {error}", directory.display()))?;
        }
        Ok(layout)
    }

    pub fn import_legacy(&self, app_data_dir: &Path) -> Result<(), String> {
        let Some(legacy_root) = find_legacy_root(app_data_dir) else {
            return Ok(());
        };

        if !self.db_path.exists() {
            if let Some(legacy_db) = legacy_database(&legacy_root) {
                info!(source = %legacy_db.display(), target = %self.db_path.display(), "importing legacy database");
                copy_database(&legacy_db, &self.db_path)?;
            }
        }

        let legacy_cert_dir = legacy_root.join("certs");
        for name in ["ca.crt", "ca.key"] {
            let source = legacy_cert_dir.join(name);
            let target = self.cert_dir.join(name);
            if source.exists() && !target.exists() {
                fs::copy(&source, &target)
                    .map_err(|error| format!("failed to import {}: {error}", source.display()))?;
                info!(source = %source.display(), target = %target.display(), "imported legacy CA file");
            }
        }

        Ok(())
    }
}

fn find_legacy_root(app_data_dir: &Path) -> Option<PathBuf> {
    if let Ok(value) = env::var("DINGDONG_LEGACY_DIR") {
        let root = PathBuf::from(value);
        if has_legacy_data(&root) {
            return Some(root);
        }
    }

    let mut candidates = Vec::new();
    if let Some(parent) = app_data_dir.parent() {
        candidates.push(parent.join(LEGACY_IDENTIFIER));
    }
    if let Ok(current_dir) = env::current_dir() {
        candidates.extend(current_dir.ancestors().take(4).map(Path::to_path_buf));
    }
    if let Ok(executable) = env::current_exe() {
        if let Some(parent) = executable.parent() {
            candidates.extend(parent.ancestors().take(3).map(Path::to_path_buf));
        }
    }

    candidates.into_iter().find(|root| has_legacy_data(root))
}

fn legacy_database(root: &Path) -> Option<PathBuf> {
    [LEGACY_DB_NAME, CURRENT_DB_NAME]
        .into_iter()
        .map(|name| root.join("data").join(name))
        .find(|path| path.exists())
}

fn has_legacy_data(root: &Path) -> bool {
    legacy_database(root).is_some() || root.join("certs").join("ca.crt").exists()
}

pub(crate) fn copy_database(source: &Path, target: &Path) -> Result<(), String> {
    let source_connection = Connection::open_with_flags(source, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|error| format!("failed to open legacy database: {error}"))?;
    source_connection
        .busy_timeout(Duration::from_secs(5))
        .map_err(|error| error.to_string())?;

    let mut target_connection = Connection::open(target)
        .map_err(|error| format!("failed to create target database: {error}"))?;
    let backup = Backup::new(&source_connection, &mut target_connection)
        .map_err(|error| format!("failed to start database backup: {error}"))?;
    backup
        .run_to_completion(10, Duration::from_millis(20), None)
        .map_err(|error| format!("failed to copy legacy database: {error}"))?;
    drop(backup);
    drop(target_connection);
    drop(source_connection);

    if !target.exists() {
        warn!(target = %target.display(), "legacy database backup finished without target file");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write_database(path: &Path, value: &str) {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).unwrap();
        }
        let connection = Connection::open(path).unwrap();
        connection
            .execute_batch(&format!(
                "CREATE TABLE IF NOT EXISTS sample (id INTEGER PRIMARY KEY, value TEXT);
                 DELETE FROM sample;
                 INSERT INTO sample(value) VALUES ('{value}');"
            ))
            .unwrap();
    }

    fn read_value(path: &Path) -> String {
        let target = Connection::open(path).unwrap();
        target
            .query_row("SELECT value FROM sample", [], |row| row.get(0))
            .unwrap()
    }

    #[test]
    fn imports_previous_brand_data_and_preserves_existing_target() {
        let temp = tempfile::tempdir().unwrap();
        let app_data = temp.path().join("app-data").join("com.dingdong.desktop");
        let legacy = temp.path().join("legacy");
        fs::create_dir_all(legacy.join("certs")).unwrap();
        write_database(&legacy.join("data").join(LEGACY_DB_NAME), "explicit");
        fs::write(legacy.join("certs").join("ca.crt"), b"cert").unwrap();
        fs::write(legacy.join("certs").join("ca.key"), b"key").unwrap();

        env::set_var("DINGDONG_LEGACY_DIR", &legacy);
        let layout = StorageLayout::resolve(&app_data).unwrap();
        layout.import_legacy(&app_data).unwrap();

        assert_eq!(read_value(&layout.db_path), "explicit");
        assert_eq!(fs::read(layout.cert_dir.join("ca.crt")).unwrap(), b"cert");
        assert_eq!(fs::read(layout.cert_dir.join("ca.key")).unwrap(), b"key");

        write_database(&legacy.join("data").join(LEGACY_DB_NAME), "changed");
        layout.import_legacy(&app_data).unwrap();
        env::remove_var("DINGDONG_LEGACY_DIR");
        assert_eq!(read_value(&layout.db_path), "explicit");

        let sibling = app_data.parent().unwrap().join(LEGACY_IDENTIFIER);
        write_database(&sibling.join("data").join(LEGACY_DB_NAME), "sibling");
        let sibling_app_data = app_data
            .parent()
            .unwrap()
            .join("com.dingdong.desktop-other");
        let sibling_layout = StorageLayout::resolve(&sibling_app_data).unwrap();
        sibling_layout.import_legacy(&sibling_app_data).unwrap();
        assert_eq!(read_value(&sibling_layout.db_path), "sibling");
    }
}

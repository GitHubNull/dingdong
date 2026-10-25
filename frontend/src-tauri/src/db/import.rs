use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use rusqlite::backup::Backup;
use rusqlite::{Connection, OpenFlags};
use tracing::{info, warn};

#[derive(Debug, Clone)]
pub struct StorageLayout {
    pub db_path: PathBuf,
    pub cert_dir: PathBuf,
    pub log_dir: PathBuf,
}

impl StorageLayout {
    pub fn resolve(app_data_dir: &Path) -> Result<Self, String> {
        let root = env::var("GODITING_DATA_DIR")
            .ok()
            .filter(|value| !value.trim().is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| app_data_dir.to_path_buf());

        let layout = Self {
            db_path: root.join("data").join("goditing.db"),
            cert_dir: root.join("certs"),
            log_dir: root.join("logs"),
        };

        for directory in [
            layout.db_path.parent(),
            Some(layout.cert_dir.as_path()),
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

    pub fn import_legacy(&self) -> Result<(), String> {
        let Some(legacy_root) = find_legacy_root() else {
            return Ok(());
        };

        if !self.db_path.exists() {
            let legacy_db = legacy_root.join("data").join("goditing.db");
            if legacy_db.exists() {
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

fn find_legacy_root() -> Option<PathBuf> {
    if let Ok(value) = env::var("GODITING_LEGACY_DIR") {
        let root = PathBuf::from(value);
        if has_legacy_data(&root) {
            return Some(root);
        }
    }

    let mut candidates = Vec::new();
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

fn has_legacy_data(root: &Path) -> bool {
    root.join("data").join("goditing.db").exists() || root.join("certs").join("ca.crt").exists()
}

fn copy_database(source: &Path, target: &Path) -> Result<(), String> {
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

    #[test]
    fn imports_legacy_database_and_cert_files() {
        let temp = tempfile::tempdir().unwrap();
        let legacy = temp.path().join("legacy");
        fs::create_dir_all(legacy.join("data")).unwrap();
        fs::create_dir_all(legacy.join("certs")).unwrap();
        let source_db = legacy.join("data").join("goditing.db");
        let connection = Connection::open(&source_db).unwrap();
        connection.execute_batch("CREATE TABLE sample (id INTEGER PRIMARY KEY, value TEXT); INSERT INTO sample(value) VALUES ('ok');").unwrap();
        drop(connection);
        fs::write(legacy.join("certs").join("ca.crt"), b"cert").unwrap();
        fs::write(legacy.join("certs").join("ca.key"), b"key").unwrap();

        env::set_var("GODITING_LEGACY_DIR", &legacy);
        let layout = StorageLayout::resolve(&temp.path().join("app-data")).unwrap();
        layout.import_legacy().unwrap();
        env::remove_var("GODITING_LEGACY_DIR");

        assert!(layout.db_path.exists());
        assert_eq!(fs::read(layout.cert_dir.join("ca.crt")).unwrap(), b"cert");
        assert_eq!(fs::read(layout.cert_dir.join("ca.key")).unwrap(), b"key");
        let target = Connection::open(&layout.db_path).unwrap();
        let value: String = target
            .query_row("SELECT value FROM sample", [], |row| row.get(0))
            .unwrap();
        assert_eq!(value, "ok");
    }
}

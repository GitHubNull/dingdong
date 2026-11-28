use std::env;
use std::fs;
use std::path::{Path, PathBuf};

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
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_under_app_data_dir() {
        let temp = tempfile::tempdir().unwrap();
        let layout = StorageLayout::resolve(temp.path()).unwrap();
        assert_eq!(layout.root, temp.path());
        assert!(layout.db_path.parent().unwrap().is_dir());
        assert!(layout.cert_dir.is_dir());
        assert!(layout.config_dir.is_dir());
        assert!(layout.log_dir.is_dir());
    }
}

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::utils::config_io::read_yaml_file;

pub const PENDING_FILE: &str = "pending-project.yaml";
const PENDING_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingProject {
    #[serde(default = "pending_version")]
    pub version: u32,
    pub action: String,
    pub path: String,
    #[serde(default)]
    pub work_dir: Option<String>,
    #[serde(default)]
    pub resume_proxy: bool,
    #[serde(default)]
    pub resume_intercept: bool,
}

impl PendingProject {
    pub fn project_path(&self) -> PathBuf {
        PathBuf::from(&self.path)
    }

    pub fn prepared_work_dir(&self) -> Option<PathBuf> {
        self.work_dir.as_ref().map(PathBuf::from)
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.version != PENDING_VERSION {
            return Err(format!("不支持的待打开工程版本: {}", self.version));
        }
        if self.action != "open" {
            return Err(format!("不支持的待打开工程动作: {}", self.action));
        }
        if self.path.trim().is_empty() {
            return Err("待打开工程路径为空".to_string());
        }
        Ok(())
    }
}

pub fn load(config_dir: &Path) -> Result<Option<PendingProject>, String> {
    let path = config_dir.join(PENDING_FILE);
    let pending = read_yaml_file::<PendingProject>(&path, 256 * 1024)?;
    if let Some(pending) = &pending {
        pending.validate()?;
    }
    Ok(pending)
}

pub fn remove(config_dir: &Path) {
    let _ = fs::remove_file(config_dir.join(PENDING_FILE));
}

fn pending_version() -> u32 {
    PENDING_VERSION
}

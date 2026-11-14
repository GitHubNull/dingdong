use std::path::Path;

use chrono::Local;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::utils::config_io::{read_yaml_file, write_bytes_atomic};

use super::format::format_local;

pub const STATE_VERSION: u32 = 1;
pub const MAX_REPEATER_STATE_BYTES: u64 = 64 * 1024 * 1024;
pub const REPEATER_STATE_FILE: &str = "state/repeater.yaml";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RepeaterStateFile {
    pub version: u32,
    pub updated_at: String,
    pub data: Value,
}

impl RepeaterStateFile {
    pub fn read(path: &Path) -> Result<Option<Self>, String> {
        let Some(state) = read_yaml_file::<Self>(path, MAX_REPEATER_STATE_BYTES)? else {
            return Ok(None);
        };
        if state.version > STATE_VERSION {
            return Err(format!(
                "Repeater 状态版本 {} 高于应用支持的 {}",
                state.version, STATE_VERSION
            ));
        }
        if !state.data.is_object() {
            return Err("Repeater 状态数据必须是 mapping".to_string());
        }
        Ok(Some(state))
    }

    pub fn write(path: &Path, data: Value) -> Result<Self, String> {
        if !data.is_object() {
            return Err("Repeater 状态数据必须是 mapping".to_string());
        }
        let state = Self {
            version: STATE_VERSION,
            updated_at: format_local(Local::now()),
            data,
        };
        let serialized = serde_yaml::to_string(&state)
            .map_err(|error| format!("序列化 Repeater 状态失败: {error}"))?;
        if serialized.len() as u64 > MAX_REPEATER_STATE_BYTES {
            return Err(format!(
                "Repeater 状态超过 {} MiB 上限",
                MAX_REPEATER_STATE_BYTES / 1024 / 1024
            ));
        }
        write_bytes_atomic(path, serialized.as_bytes())?;
        Ok(state)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_repeater_state() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join(REPEATER_STATE_FILE);
        let data = serde_json::json!({"originalRequests": [], "selectedOriginalId": null});
        let written = RepeaterStateFile::write(&path, data.clone()).unwrap();
        assert_eq!(written.data, data);
        let loaded = RepeaterStateFile::read(&path).unwrap().unwrap();
        assert_eq!(loaded.data, data);
        assert_eq!(loaded.version, STATE_VERSION);
    }

    #[test]
    fn rejects_non_mapping_and_newer_version() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("repeater.yaml");
        assert!(RepeaterStateFile::write(&path, serde_json::json!([])).is_err());
        std::fs::write(
            &path,
            b"version: 2\nupdatedAt: '2026-11-14T16:07:12+08:00'\ndata: {}\n",
        )
        .unwrap();
        assert!(RepeaterStateFile::read(&path).is_err());
    }
}

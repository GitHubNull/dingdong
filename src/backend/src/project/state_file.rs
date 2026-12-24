use std::path::Path;

use chrono::Local;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::utils::config_io::{read_yaml_file, write_bytes_atomic};

use super::format::format_local;

pub const STATE_VERSION: u32 = 1;
pub const MAX_REPEATER_STATE_BYTES: u64 = 64 * 1024 * 1024;
pub const REPEATER_STATE_FILE: &str = "state/repeater.yaml";
pub const HIGHLIGHTS_STATE_FILE: &str = "state/highlights.yaml";
pub const BOOKMARKS_STATE_FILE: &str = "state/bookmarks.yaml";

fn read_state(path: &Path, label: &str) -> Result<Option<VersionedState>, String> {
    let Some(state) = read_yaml_file::<VersionedState>(path, MAX_REPEATER_STATE_BYTES)? else {
        return Ok(None);
    };
    if state.version > STATE_VERSION {
        return Err(format!(
            "{label}版本 {} 高于应用支持的 {}",
            state.version, STATE_VERSION
        ));
    }
    if !state.data.is_object() {
        return Err(format!("{label}数据必须是 mapping"));
    }
    Ok(Some(state))
}

fn write_state(path: &Path, data: Value, label: &str) -> Result<VersionedState, String> {
    if !data.is_object() {
        return Err(format!("{label}数据必须是 mapping"));
    }
    let state = VersionedState {
        version: STATE_VERSION,
        updated_at: format_local(Local::now()),
        data,
    };
    let serialized =
        serde_yaml::to_string(&state).map_err(|error| format!("序列化{label}失败: {error}"))?;
    if serialized.len() as u64 > MAX_REPEATER_STATE_BYTES {
        return Err(format!(
            "{label}超过 {} MiB 上限",
            MAX_REPEATER_STATE_BYTES / 1024 / 1024
        ));
    }
    write_bytes_atomic(path, serialized.as_bytes())?;
    Ok(state)
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionedState {
    pub version: u32,
    pub updated_at: String,
    pub data: Value,
}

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

/** 高亮标记状态（state/highlights.yaml）：data 为 键 → { request: [...], response: [...] } 映射 */
pub struct HighlightsStateFile;

impl HighlightsStateFile {
    pub fn read(path: &Path) -> Result<Option<VersionedState>, String> {
        read_state(path, "高亮标记状态")
    }

    pub fn write(path: &Path, data: Value) -> Result<VersionedState, String> {
        write_state(path, data, "高亮标记状态")
    }
}

/** 书签注释状态（state/bookmarks.yaml）：data 为 键 → { request: [...], response: [...] } 映射 */
pub struct BookmarksStateFile;

impl BookmarksStateFile {
    pub fn read(path: &Path) -> Result<Option<VersionedState>, String> {
        read_state(path, "书签注释状态")
    }

    pub fn write(path: &Path, data: Value) -> Result<VersionedState, String> {
        write_state(path, data, "书签注释状态")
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

    #[test]
    fn highlights_state_round_trip() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join(HIGHLIGHTS_STATE_FILE);
        let data = serde_json::json!({
            "history:2": {
                "response": [
                    { "start": 206, "end": 237, "color": "rgb(253 224 71)", "view": "pretty" }
                ]
            }
        });
        HighlightsStateFile::write(&path, data.clone()).unwrap();
        let loaded = HighlightsStateFile::read(&path).unwrap().unwrap();
        assert_eq!(loaded.data, data);
        assert_eq!(loaded.version, STATE_VERSION);
        assert!(HighlightsStateFile::write(&path, serde_json::json!([])).is_err());
    }

    #[test]
    fn bookmarks_state_round_trip() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join(BOOKMARKS_STATE_FILE);
        let data = serde_json::json!({
            "history:2": {
                "response": [
                    { "line": 8, "note": "关键安全响应头", "view": "pretty" }
                ]
            }
        });
        BookmarksStateFile::write(&path, data.clone()).unwrap();
        let loaded = BookmarksStateFile::read(&path).unwrap().unwrap();
        assert_eq!(loaded.data, data);
        assert!(BookmarksStateFile::write(&path, serde_json::json!([])).is_err());
    }
}

use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::Path;

use serde::de::DeserializeOwned;
use serde::Serialize;
use tracing::warn;

pub const MAX_CONFIG_BYTES: u64 = 32 * 1024 * 1024;

pub struct ConfigLoad<T> {
    pub value: Option<T>,
    pub warning: Option<String>,
}

impl<T> ConfigLoad<T> {
    fn missing() -> Self {
        Self {
            value: None,
            warning: None,
        }
    }

    fn found(value: T, warning: Option<String>) -> Self {
        Self {
            value: Some(value),
            warning,
        }
    }

    fn failed(warning: String) -> Self {
        Self {
            value: None,
            warning: Some(warning),
        }
    }
}

/// Reads YAML when present. When YAML is missing, reads the legacy JSON file and
/// best-effort writes the same value back as YAML. Legacy JSON is left untouched.
pub fn load_yaml_or_legacy<T: DeserializeOwned + Serialize>(
    yaml_path: &Path,
    legacy_json_path: &Path,
    max_bytes: u64,
) -> ConfigLoad<T> {
    match read_limited(yaml_path, max_bytes) {
        Ok(Some(bytes)) => match serde_yaml::from_slice::<T>(&bytes) {
            Ok(value) => ConfigLoad::found(value, None),
            Err(error) => ConfigLoad::failed(format!("解析 {} 失败: {error}", yaml_path.display())),
        },
        Ok(None) => load_legacy(yaml_path, legacy_json_path, max_bytes),
        Err(error) => ConfigLoad::failed(error),
    }
}

pub fn read_yaml_file<T: DeserializeOwned>(
    path: &Path,
    max_bytes: u64,
) -> Result<Option<T>, String> {
    match read_limited(path, max_bytes)? {
        Some(bytes) => serde_yaml::from_slice::<T>(&bytes)
            .map(Some)
            .map_err(|error| format!("解析 {} 失败: {error}", path.display())),
        None => Ok(None),
    }
}

fn load_legacy<T: DeserializeOwned + Serialize>(
    yaml_path: &Path,
    legacy_json_path: &Path,
    max_bytes: u64,
) -> ConfigLoad<T> {
    let bytes = match read_limited(legacy_json_path, max_bytes) {
        Ok(Some(bytes)) => bytes,
        Ok(None) => return ConfigLoad::missing(),
        Err(error) => return ConfigLoad::failed(error),
    };
    let value = match serde_json::from_slice::<T>(&bytes) {
        Ok(value) => value,
        Err(error) => {
            return ConfigLoad::failed(format!("解析 {} 失败: {error}", legacy_json_path.display()))
        }
    };
    let warning = write_yaml_atomic(yaml_path, &value)
        .err()
        .map(|error| format!("配置已按旧 JSON 加载，但迁移 YAML 失败: {error}"));
    if warning.is_some() {
        warn!(
            target = %legacy_json_path.display(),
            output = %yaml_path.display(),
            "failed to migrate legacy JSON config to YAML"
        );
    }
    ConfigLoad::found(value, warning)
}

pub fn write_yaml_atomic<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    let serialized =
        serde_yaml::to_string(value).map_err(|error| format!("序列化 YAML 失败: {error}"))?;
    write_bytes_atomic(path, serialized.as_bytes())
}

pub fn write_bytes_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("创建配置目录 {} 失败: {error}", parent.display()))?;
    }
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| format!("无效的配置文件路径: {}", path.display()))?;
    let temporary = path.with_file_name(format!("{file_name}.tmp"));
    let result = (|| {
        let mut file = OpenOptions::new()
            .create(true)
            .truncate(true)
            .write(true)
            .open(&temporary)
            .map_err(|error| format!("写入临时配置 {} 失败: {error}", temporary.display()))?;
        file.write_all(bytes)
            .map_err(|error| format!("写入临时配置 {} 失败: {error}", temporary.display()))?;
        file.sync_all()
            .map_err(|error| format!("同步临时配置 {} 失败: {error}", temporary.display()))?;
        set_private_permissions(&temporary)?;
        replace_file(&temporary, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

fn read_limited(path: &Path, max_bytes: u64) -> Result<Option<Vec<u8>>, String> {
    let metadata = match fs::metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(format!("读取 {} 失败: {error}", path.display())),
    };
    if metadata.len() > max_bytes {
        return Err(format!(
            "配置文件 {} 超过 {} 字节上限",
            path.display(),
            max_bytes
        ));
    }
    fs::read(path)
        .map(Some)
        .map_err(|error| format!("读取 {} 失败: {error}", path.display()))
}

#[cfg(unix)]
fn set_private_permissions(path: &Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(path, fs::Permissions::from_mode(0o600))
        .map_err(|error| format!("设置权限 {} 失败: {error}", path.display()))
}

#[cfg(not(unix))]
fn set_private_permissions(_path: &Path) -> Result<(), String> {
    Ok(())
}

#[cfg(unix)]
fn replace_file(source: &Path, target: &Path) -> Result<(), String> {
    fs::rename(source, target)
        .map_err(|error| format!("替换配置 {} 失败: {error}", target.display()))
}

#[cfg(not(unix))]
fn replace_file(source: &Path, target: &Path) -> Result<(), String> {
    if fs::rename(source, target).is_ok() {
        return Ok(());
    }
    let file_name = target
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| format!("无效的配置文件路径: {}", target.display()))?;
    let backup = target.with_file_name(format!("{file_name}.replace-bak"));
    let _ = fs::remove_file(&backup);
    if target.exists() {
        fs::rename(target, &backup)
            .map_err(|error| format!("备份配置 {} 失败: {error}", target.display()))?;
    }
    match fs::rename(source, target) {
        Ok(()) => {
            let _ = fs::remove_file(&backup);
            Ok(())
        }
        Err(error) => {
            if backup.exists() {
                let _ = fs::rename(&backup, target);
            }
            Err(format!("替换配置 {} 失败: {error}", target.display()))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde::{Deserialize, Serialize};

    #[derive(Debug, PartialEq, Serialize, Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Sample {
        version: u32,
        values: Vec<String>,
    }

    fn sample() -> Sample {
        Sample {
            version: 1,
            values: vec!["a".to_string(), "b".to_string()],
        }
    }

    #[test]
    fn yaml_round_trip() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("config").join("sample.yaml");
        write_yaml_atomic(&path, &sample()).unwrap();
        assert!(path.exists());
        let loaded: Sample = read_yaml_file(&path, MAX_CONFIG_BYTES).unwrap().unwrap();
        assert_eq!(loaded, sample());
    }

    #[test]
    fn legacy_json_is_migrated_without_deleting_source() {
        let temp = tempfile::tempdir().unwrap();
        let yaml = temp.path().join("scope.yaml");
        let json = temp.path().join("scope.json");
        fs::write(&json, serde_json::to_vec(&sample()).unwrap()).unwrap();

        let loaded = load_yaml_or_legacy::<Sample>(&yaml, &json, MAX_CONFIG_BYTES);
        assert!(loaded.warning.is_none());
        assert_eq!(loaded.value, Some(sample()));
        assert!(yaml.exists());
        assert!(json.exists());
        assert!(yaml_file_contains(&yaml, "values:"));
    }

    #[test]
    fn corrupt_yaml_returns_warning() {
        let temp = tempfile::tempdir().unwrap();
        let yaml = temp.path().join("broken.yaml");
        fs::write(&yaml, b"version: [").unwrap();
        let loaded = load_yaml_or_legacy::<Sample>(&yaml, &temp.path().join("none.json"), 4096);
        assert!(loaded.value.is_none());
        assert!(loaded.warning.is_some());
    }

    #[test]
    fn missing_files_return_none_without_warning() {
        let temp = tempfile::tempdir().unwrap();
        let loaded = load_yaml_or_legacy::<Sample>(
            &temp.path().join("none.yaml"),
            &temp.path().join("none.json"),
            4096,
        );
        assert!(loaded.value.is_none());
        assert!(loaded.warning.is_none());
    }

    #[test]
    fn oversized_file_is_rejected() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("large.yaml");
        fs::write(&path, vec![b'a'; 2048]).unwrap();
        let loaded = load_yaml_or_legacy::<Sample>(&path, &temp.path().join("none.json"), 1024);
        assert!(loaded.value.is_none());
        assert!(loaded.warning.unwrap().contains("上限"));
    }

    fn yaml_file_contains(path: &Path, needle: &str) -> bool {
        fs::read_to_string(path)
            .map(|content| content.contains(needle))
            .unwrap_or(false)
    }
}

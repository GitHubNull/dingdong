//! 用户级快捷键绑定（config/shortcuts.yaml）：内置动作与插件动作两张表。

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use serde::{Deserialize, Serialize};

use crate::utils::config_io::{load_yaml, write_yaml_atomic, MAX_CONFIG_BYTES};

pub const SHORTCUTS_VERSION: u32 = 1;
const MAX_BINDINGS: usize = 512;
const MAX_ACTION_KEY_LEN: usize = 128;
const MAX_COMBO_LEN: usize = 64;
const PLUGIN_KEY_SEPARATOR: &str = "::";

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutBinding {
    /// canonical 组合键；空串表示未绑定。
    #[serde(default)]
    pub combo: String,
    #[serde(default)]
    pub global: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ShortcutsData {
    pub version: u32,
    pub builtin: BTreeMap<String, ShortcutBinding>,
    /// 插件动作绑定，键为 `${pluginId}::${actionId}`。
    pub plugin: BTreeMap<String, ShortcutBinding>,
}

impl Default for ShortcutsData {
    fn default() -> Self {
        Self {
            version: SHORTCUTS_VERSION,
            builtin: BTreeMap::new(),
            plugin: BTreeMap::new(),
        }
    }
}

impl ShortcutsData {
    pub fn validate(&self) -> Result<(), String> {
        if self.version != SHORTCUTS_VERSION {
            return Err(format!(
                "不支持的快捷键配置版本 {}，期望 {SHORTCUTS_VERSION}",
                self.version
            ));
        }
        validate_map("内置", &self.builtin, false)?;
        validate_map("插件", &self.plugin, true)
    }

    pub fn normalized(mut self) -> Result<Self, String> {
        if self.version > SHORTCUTS_VERSION {
            return Err(format!(
                "快捷键配置版本 {} 高于支持的 {SHORTCUTS_VERSION}",
                self.version
            ));
        }
        self.version = SHORTCUTS_VERSION;
        self.validate()?;
        Ok(self)
    }
}

fn validate_map(
    label: &str,
    bindings: &BTreeMap<String, ShortcutBinding>,
    plugin_keys: bool,
) -> Result<(), String> {
    if bindings.len() > MAX_BINDINGS {
        return Err(format!("{label}快捷键绑定不能超过 {MAX_BINDINGS} 条"));
    }
    for (key, binding) in bindings {
        if key.trim().is_empty() {
            return Err(format!("{label}快捷键动作键不能为空"));
        }
        if key.len() > MAX_ACTION_KEY_LEN {
            return Err(format!(
                "{label}快捷键动作键不能超过 {MAX_ACTION_KEY_LEN} 字节"
            ));
        }
        if key.contains(PLUGIN_KEY_SEPARATOR) != plugin_keys {
            return Err(if plugin_keys {
                format!("插件快捷键动作键必须以 pluginId::actionId 形式命名: {key}")
            } else {
                format!("内置快捷键动作键不能包含「::」: {key}")
            });
        }
        if binding.combo.len() > MAX_COMBO_LEN {
            return Err(format!("快捷键组合不能超过 {MAX_COMBO_LEN} 字节: {key}"));
        }
        if binding.combo.chars().any(char::is_control) {
            return Err(format!("快捷键组合不能包含控制字符: {key}"));
        }
    }
    Ok(())
}

pub struct ShortcutsStore {
    path: PathBuf,
    data: Mutex<ShortcutsData>,
}

impl ShortcutsStore {
    pub fn load(path: impl Into<PathBuf>) -> Self {
        let path = path.into();
        let loaded = load_yaml::<ShortcutsData>(&path, MAX_CONFIG_BYTES);
        let mut warning = loaded.warning;
        let data = match loaded.value {
            Some(data) => match data.normalized() {
                Ok(data) => data,
                Err(error) => {
                    warning = Some(format!("{error}; 已回退空快捷键绑定"));
                    ShortcutsData::default()
                }
            },
            None => ShortcutsData::default(),
        };
        if let Some(warning) = warning {
            tracing::warn!(path = %path.display(), %warning, "failed to load shortcuts; using defaults");
        }
        Self {
            path,
            data: Mutex::new(data),
        }
    }

    pub fn snapshot(&self) -> ShortcutsData {
        self.lock().clone()
    }

    /// 校验并原子写盘，成功后发布到内存。
    pub fn replace(&self, data: ShortcutsData) -> Result<ShortcutsData, String> {
        let data = data.normalized()?;
        write_yaml_atomic(&self.path, &data)
            .map_err(|error| format!("保存快捷键配置失败: {error}"))?;
        *self.lock() = data.clone();
        Ok(data)
    }

    fn lock(&self) -> MutexGuard<'_, ShortcutsData> {
        self.data
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn binding(combo: &str, global: bool) -> ShortcutBinding {
        ShortcutBinding {
            combo: combo.to_string(),
            global,
        }
    }

    #[test]
    fn missing_file_yields_empty_bindings() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("shortcuts.yaml");
        let store = ShortcutsStore::load(path.clone());
        assert_eq!(store.snapshot(), ShortcutsData::default());
        assert!(!path.exists());
    }

    #[test]
    fn replace_round_trips_and_survives_restart() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("config").join("shortcuts.yaml");
        let store = ShortcutsStore::load(path.clone());
        let data = ShortcutsData {
            version: SHORTCUTS_VERSION,
            builtin: BTreeMap::from([
                ("module.proxy".to_string(), binding("Ctrl+1", false)),
                ("action.sendToComparer".to_string(), binding("", false)),
            ]),
            plugin: BTreeMap::from([("sqlmap::scan".to_string(), binding("Ctrl+Alt+S", true))]),
        };
        store.replace(data.clone()).unwrap();
        assert_eq!(store.snapshot(), data);
        assert_eq!(ShortcutsStore::load(path).snapshot(), data);
    }

    #[test]
    fn rejects_invalid_structure() {
        let temp = tempfile::tempdir().unwrap();
        let store = ShortcutsStore::load(temp.path().join("shortcuts.yaml"));
        let invalid = [
            ShortcutsData {
                version: 2,
                ..ShortcutsData::default()
            },
            ShortcutsData {
                builtin: BTreeMap::from([("bad::key".to_string(), binding("Ctrl+1", false))]),
                ..ShortcutsData::default()
            },
            ShortcutsData {
                plugin: BTreeMap::from([("noSeparator".to_string(), binding("Ctrl+1", false))]),
                ..ShortcutsData::default()
            },
            ShortcutsData {
                builtin: BTreeMap::from([("  ".to_string(), binding("Ctrl+1", false))]),
                ..ShortcutsData::default()
            },
            ShortcutsData {
                builtin: BTreeMap::from([("module.proxy".to_string(), binding("Ctrl+\n1", false))]),
                ..ShortcutsData::default()
            },
        ];
        for data in invalid {
            assert!(store.replace(data).is_err());
        }
        assert_eq!(store.snapshot(), ShortcutsData::default());
    }

    #[test]
    fn corrupted_file_falls_back_to_empty_bindings() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("shortcuts.yaml");
        std::fs::write(&path, b"builtin: [").unwrap();
        assert_eq!(
            ShortcutsStore::load(path).snapshot(),
            ShortcutsData::default()
        );
    }
}

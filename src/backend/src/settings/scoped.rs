//! 双作用域设置（用户全局 / 当前项目）：五类分层配置的统一读取、写入与清除。
//! 用户级文件常驻 `config/`，工程级文件位于当前工程工作目录的 `config/`；
//! 工程级存在时覆盖用户级，清除工程级后回退用户级。

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::intercept::{InterceptConfig, RULES_VERSION};
use crate::mock::{MockConfig, MOCK_CONFIG_VERSION};
use crate::project::manager::ProjectDirty;
use crate::proxy_auto::{ProxyAutoConfig, PROXY_AUTO_VERSION};
use crate::scope::{ScopeConfig, SCOPE_CONFIG_VERSION};
use crate::session::{SessionConfig, SESSION_CONFIG_VERSION};
use crate::traffic::{TrafficConfig, TRAFFIC_CONFIG_VERSION};
use crate::utils::config_io::{read_yaml_file, write_yaml_atomic, MAX_CONFIG_BYTES};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ScopedKind {
    Scope,
    Intercept,
    Traffic,
    Mock,
    ProxyAuto,
    Session,
}

impl ScopedKind {
    pub fn file_name(self) -> &'static str {
        match self {
            Self::Scope => "scope.yaml",
            Self::Intercept => "intercept.yaml",
            Self::Traffic => "traffic.yaml",
            Self::Mock => "mock.yaml",
            Self::ProxyAuto => "proxy_auto.yaml",
            Self::Session => "session.yaml",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Scope => "目标域",
            Self::Intercept => "拦截规则",
            Self::Traffic => "流量日志",
            Self::Mock => "Mock",
            Self::ProxyAuto => "代理自动化",
            Self::Session => "会话",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SettingsScope {
    User,
    Project,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ScopedPaths {
    pub user: PathBuf,
    pub project: PathBuf,
}

impl ScopedPaths {
    pub fn new(user_dir: &Path, project_dir: &Path, kind: ScopedKind) -> Self {
        Self {
            user: user_dir.join(kind.file_name()),
            project: project_dir.join(kind.file_name()),
        }
    }

    pub fn level(&self, scope: SettingsScope) -> &Path {
        match scope {
            SettingsScope::User => &self.user,
            SettingsScope::Project => &self.project,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct ScopedLevels {
    /// 用户级文件内容；文件缺失或非法时为 `None`。
    pub user: Option<Value>,
    /// 工程级覆盖内容；无覆盖或非法时为 `None`。
    pub project: Option<Value>,
    pub warnings: Vec<String>,
}

pub fn load_levels(kind: ScopedKind, paths: &ScopedPaths) -> ScopedLevels {
    let mut warnings = Vec::new();
    let user = load_level(kind, &paths.user, &mut warnings);
    let project = load_level(kind, &paths.project, &mut warnings);
    ScopedLevels {
        user,
        project,
        warnings,
    }
}

fn load_level(kind: ScopedKind, path: &Path, warnings: &mut Vec<String>) -> Option<Value> {
    if !path.exists() {
        return None;
    }
    match read_yaml_file::<serde_yaml::Value>(path, MAX_CONFIG_BYTES) {
        Ok(Some(value)) => match decode(kind, value) {
            Ok(value) => Some(value),
            Err(error) => {
                warnings.push(format!("{error}; 已忽略该级{}配置", kind.label()));
                None
            }
        },
        Ok(None) => None,
        Err(error) => {
            warnings.push(error);
            None
        }
    }
}

/// 校验并写入指定层级的配置文件；返回规范化后的配置（补齐版本/ID/名称）。
pub fn save_level(
    kind: ScopedKind,
    scope: SettingsScope,
    paths: &ScopedPaths,
    config: Value,
    dirty: Option<&Arc<ProjectDirty>>,
) -> Result<Value, String> {
    let normalized = normalize_level(kind, config)?;
    let yaml = serde_yaml::to_value(&normalized)
        .map_err(|error| format!("序列化{}配置失败: {error}", kind.label()))?;
    write_yaml_atomic(paths.level(scope), &yaml)
        .map_err(|error| format!("保存{}失败: {error}", kind.label()))?;
    if let (SettingsScope::Project, Some(dirty)) = (scope, dirty) {
        dirty.mark();
    }
    Ok(normalized)
}

/// 校验并规范化配置但不写入（导入预校验、保存前归一）。
pub fn normalize_level(kind: ScopedKind, config: Value) -> Result<Value, String> {
    let yaml = serde_yaml::to_value(&config)
        .map_err(|error| format!("解析{}配置失败: {error}", kind.label()))?;
    decode(kind, yaml)
}

/// 删除指定层级的配置文件；返回是否确有文件被删除。
pub fn clear_level(
    kind: ScopedKind,
    scope: SettingsScope,
    paths: &ScopedPaths,
) -> Result<bool, String> {
    match fs::remove_file(paths.level(scope)) {
        Ok(()) => Ok(true),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(false),
        Err(error) => Err(format!(
            "删除{}级{}失败: {error}",
            if scope == SettingsScope::User {
                "用户"
            } else {
                "工程"
            },
            kind.label()
        )),
    }
}

/// 删除工程级覆盖文件；返回是否确有文件被删除。
pub fn clear_project_level(kind: ScopedKind, paths: &ScopedPaths) -> Result<bool, String> {
    clear_level(kind, SettingsScope::Project, paths)
}

fn decode(kind: ScopedKind, value: serde_yaml::Value) -> Result<Value, String> {
    match kind {
        ScopedKind::Scope => {
            guard_version(&value, SCOPE_CONFIG_VERSION, kind.label())?;
            let mut config: ScopeConfig = from_yaml(value)?;
            config.version = SCOPE_CONFIG_VERSION;
            config.validate().map_err(|error| error.to_string())?;
            to_json(config)
        }
        ScopedKind::Intercept => {
            guard_version(&value, RULES_VERSION, kind.label())?;
            let mut config: InterceptConfig = from_yaml(value)?;
            config.version = RULES_VERSION;
            config.ensure_ids();
            config.validate()?;
            to_json(config)
        }
        ScopedKind::Traffic => {
            guard_version(&value, TRAFFIC_CONFIG_VERSION, kind.label())?;
            let mut config: TrafficConfig = from_yaml(value)?;
            config.version = TRAFFIC_CONFIG_VERSION;
            config.validate()?;
            to_json(config)
        }
        ScopedKind::Mock => {
            guard_version(&value, MOCK_CONFIG_VERSION, kind.label())?;
            let mut config: MockConfig = from_yaml(value)?;
            config.normalize();
            config.validate()?;
            to_json(config)
        }
        ScopedKind::ProxyAuto => {
            guard_version(&value, PROXY_AUTO_VERSION, kind.label())?;
            let mut config: ProxyAutoConfig = from_yaml(value)?;
            config.version = PROXY_AUTO_VERSION;
            config.ensure_ids();
            config.validate()?;
            to_json(config)
        }
        ScopedKind::Session => {
            guard_version(&value, SESSION_CONFIG_VERSION, kind.label())?;
            let mut config: SessionConfig = from_yaml(value)?;
            config.normalize();
            config.validate()?;
            to_json(config)
        }
    }
}

fn guard_version(value: &serde_yaml::Value, supported: u32, label: &str) -> Result<(), String> {
    let version = value
        .get("version")
        .and_then(|version| version.as_u64())
        .unwrap_or(0);
    if version > u64::from(supported) {
        return Err(format!("{label}配置版本 {version} 高于支持的 {supported}"));
    }
    Ok(())
}

fn from_yaml<T: serde::de::DeserializeOwned>(value: serde_yaml::Value) -> Result<T, String> {
    serde_yaml::from_value(value).map_err(|error| format!("解析配置失败: {error}"))
}

fn to_json<T: Serialize>(config: T) -> Result<Value, String> {
    serde_json::to_value(config).map_err(|error| format!("序列化配置失败: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn defaults() -> Vec<(ScopedKind, Value)> {
        vec![
            (
                ScopedKind::Scope,
                serde_json::to_value(ScopeConfig::default()).unwrap(),
            ),
            (
                ScopedKind::Intercept,
                serde_json::to_value(InterceptConfig::default()).unwrap(),
            ),
            (
                ScopedKind::Traffic,
                serde_json::to_value(TrafficConfig::default()).unwrap(),
            ),
            (
                ScopedKind::Mock,
                serde_json::to_value(MockConfig::default()).unwrap(),
            ),
            (
                ScopedKind::ProxyAuto,
                serde_json::to_value(ProxyAutoConfig::default()).unwrap(),
            ),
            (
                ScopedKind::Session,
                serde_json::to_value(SessionConfig::default()).unwrap(),
            ),
        ]
    }

    struct Dirs {
        _temp: tempfile::TempDir,
        user: PathBuf,
        project: PathBuf,
    }

    fn dirs() -> Dirs {
        let temp = tempfile::tempdir().unwrap();
        let user = temp.path().join("user");
        let project = temp.path().join("project");
        Dirs {
            _temp: temp,
            user,
            project,
        }
    }

    #[test]
    fn every_kind_round_trips_user_and_project_levels() {
        let dirs = dirs();
        for (kind, value) in defaults() {
            let paths = ScopedPaths::new(&dirs.user, &dirs.project, kind);
            assert_eq!(load_levels(kind, &paths).user, None);

            let saved_user = save_level(kind, SettingsScope::User, &paths, value.clone(), None)
                .unwrap_or_else(|error| panic!("{kind:?} 用户级保存失败: {error}"));
            assert!(paths.user.exists());
            assert!(!paths.project.exists());

            let levels = load_levels(kind, &paths);
            assert!(
                levels.warnings.is_empty(),
                "{kind:?}: {:?}",
                levels.warnings
            );
            assert_eq!(levels.user.as_ref(), Some(&saved_user));

            let saved_project =
                save_level(kind, SettingsScope::Project, &paths, value.clone(), None)
                    .unwrap_or_else(|error| panic!("{kind:?} 工程级保存失败: {error}"));
            assert!(paths.project.exists());
            let levels = load_levels(kind, &paths);
            assert_eq!(levels.project.as_ref(), Some(&saved_project));
            assert_eq!(levels.user.as_ref(), Some(&saved_user));

            assert!(clear_project_level(kind, &paths).unwrap());
            assert!(!clear_project_level(kind, &paths).unwrap());
            let levels = load_levels(kind, &paths);
            assert_eq!(levels.project, None);
            assert_eq!(levels.user.as_ref(), Some(&saved_user));
        }
    }

    #[test]
    fn project_writes_mark_dirty_only_for_project_scope() {
        let dirs = dirs();
        let kind = ScopedKind::Traffic;
        let paths = ScopedPaths::new(&dirs.user, &dirs.project, kind);
        let value = serde_json::to_value(TrafficConfig::default()).unwrap();
        let dirty = Arc::new(ProjectDirty::default());

        save_level(
            kind,
            SettingsScope::User,
            &paths,
            value.clone(),
            Some(&dirty),
        )
        .unwrap();
        assert!(!dirty.is_dirty());
        save_level(kind, SettingsScope::Project, &paths, value, Some(&dirty)).unwrap();
        assert!(dirty.is_dirty());
    }

    #[test]
    fn invalid_config_is_rejected_without_writing() {
        let dirs = dirs();
        let kind = ScopedKind::Traffic;
        let paths = ScopedPaths::new(&dirs.user, &dirs.project, kind);
        let mut value = serde_json::to_value(TrafficConfig::default()).unwrap();
        value["filter"]["pathInclude"] = serde_json::json!("(");
        assert!(save_level(kind, SettingsScope::User, &paths, value, None).is_err());
        assert!(!paths.user.exists());
    }

    #[test]
    fn high_version_and_corrupt_files_are_ignored_with_warnings() {
        let dirs = dirs();
        let kind = ScopedKind::Scope;
        let paths = ScopedPaths::new(&dirs.user, &dirs.project, kind);
        fs::create_dir_all(&dirs.user).unwrap();
        fs::write(&paths.user, b"version: 99\n").unwrap();
        fs::create_dir_all(&dirs.project).unwrap();
        fs::write(&paths.project, b"includes: [").unwrap();

        let levels = load_levels(kind, &paths);
        assert_eq!(levels.user, None);
        assert_eq!(levels.project, None);
        assert_eq!(levels.warnings.len(), 2);
    }

    #[test]
    fn save_normalizes_missing_version_and_ids() {
        let dirs = dirs();
        let kind = ScopedKind::Mock;
        let paths = ScopedPaths::new(&dirs.user, &dirs.project, kind);
        let mut value = serde_json::to_value(MockConfig::default()).unwrap();
        value.as_object_mut().unwrap().remove("version");
        value["rules"] = serde_json::json!([{
            "name": "  ",
            "pattern": "https://example.test/",
            "response": { "type": "static", "status": 200, "headers": {}, "bodyBase64": "" }
        }]);
        let saved = save_level(kind, SettingsScope::User, &paths, value, None).unwrap();
        assert_eq!(saved["version"], serde_json::json!(MOCK_CONFIG_VERSION));
        assert_eq!(saved["rules"][0]["name"], serde_json::json!("规则 1"));
        assert!(saved["rules"][0]["id"]
            .as_str()
            .is_some_and(|id| !id.is_empty()));
    }
}

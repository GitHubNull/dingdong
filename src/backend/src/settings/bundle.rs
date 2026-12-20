//! 设置包（`format: dingdong-settings`）的 YAML 模型、解析与分段校验。
//! 用户段覆盖代理/网络/日志/工程偏好/界面/快捷键/插件配置与五类用户级作用域；
//! 工程段只包含五类显式覆盖。

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::logging::LogSettings;
use crate::network::settings::NetworkSettings;
use crate::project::settings::ProjectUserSettings;
use crate::proxy::{ListenerInput, ProxyConfig};
use crate::settings::scoped::{normalize_level, ScopedKind};
use crate::settings::shortcuts::ShortcutsData;
use crate::settings::ui::UiSettings;

pub const FORMAT_TAG: &str = "dingdong-settings";
pub const BUNDLE_VERSION: u32 = 1;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ExportScope {
    User,
    Project,
    All,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SettingsBundle {
    pub format: String,
    pub version: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub exported_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub user: Option<UserBundle>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub project: Option<ProjectBundle>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UserBundle {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub proxy: Option<ProxyBundle>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub network: Option<NetworkSettings>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub logging: Option<LogSettings>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub projects: Option<ProjectsPreferences>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ui: Option<UiSettings>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shortcuts: Option<ShortcutsData>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub plugin_configs: Vec<PluginConfigEntry>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scope: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub intercept: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub traffic: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mock: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub proxy_auto: Option<Value>,
    /// 会话配置含明文凭据，不进入设置包；字段存在仅为匹配 `ScopedKind::Session`。
    #[serde(skip)]
    pub session: Option<Value>,
    /// 环境变量值可能含明文令牌，不进入设置包；字段存在仅为匹配 `ScopedKind::Environment`。
    #[serde(skip)]
    pub environment: Option<Value>,
    /// 流水线图参数可能含明文密钥，不进入设置包；字段存在仅为匹配 `ScopedKind::Pipeline`。
    #[serde(skip)]
    pub pipeline: Option<Value>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProjectBundle {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scope: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub intercept: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub traffic: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mock: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub proxy_auto: Option<Value>,
    /// 会话配置含明文凭据，不进入设置包；字段存在仅为匹配 `ScopedKind::Session`。
    #[serde(skip)]
    pub session: Option<Value>,
    /// 环境变量值可能含明文令牌，不进入设置包；字段存在仅为匹配 `ScopedKind::Environment`。
    #[serde(skip)]
    pub environment: Option<Value>,
    /// 流水线图参数可能含明文密钥，不进入设置包；字段存在仅为匹配 `ScopedKind::Pipeline`。
    #[serde(skip)]
    pub pipeline: Option<Value>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProxyBundle {
    pub listeners: Vec<ProxyListener>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProxyListener {
    pub host: String,
    pub port: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProjectsPreferences {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub temporary_project_dir: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub temporary_project_name_template: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub autosave_interval_seconds: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub backup_enabled: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub backup_interval_seconds: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recent_projects_display_limit: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PluginConfigEntry {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub config: Value,
}

impl UserBundle {
    pub fn scoped(&self, kind: ScopedKind) -> Option<&Value> {
        match kind {
            ScopedKind::Scope => self.scope.as_ref(),
            ScopedKind::Intercept => self.intercept.as_ref(),
            ScopedKind::Traffic => self.traffic.as_ref(),
            ScopedKind::Mock => self.mock.as_ref(),
            ScopedKind::ProxyAuto => self.proxy_auto.as_ref(),
            ScopedKind::Session => self.session.as_ref(),
            ScopedKind::Environment => self.environment.as_ref(),
            ScopedKind::Pipeline => self.pipeline.as_ref(),
        }
    }

    pub fn scoped_mut(&mut self, kind: ScopedKind) -> &mut Option<Value> {
        match kind {
            ScopedKind::Scope => &mut self.scope,
            ScopedKind::Intercept => &mut self.intercept,
            ScopedKind::Traffic => &mut self.traffic,
            ScopedKind::Mock => &mut self.mock,
            ScopedKind::ProxyAuto => &mut self.proxy_auto,
            ScopedKind::Session => &mut self.session,
            ScopedKind::Environment => &mut self.environment,
            ScopedKind::Pipeline => &mut self.pipeline,
        }
    }
}

impl ProjectBundle {
    pub fn scoped(&self, kind: ScopedKind) -> Option<&Value> {
        match kind {
            ScopedKind::Scope => self.scope.as_ref(),
            ScopedKind::Intercept => self.intercept.as_ref(),
            ScopedKind::Traffic => self.traffic.as_ref(),
            ScopedKind::Mock => self.mock.as_ref(),
            ScopedKind::ProxyAuto => self.proxy_auto.as_ref(),
            ScopedKind::Session => self.session.as_ref(),
            ScopedKind::Environment => self.environment.as_ref(),
            ScopedKind::Pipeline => self.pipeline.as_ref(),
        }
    }

    pub fn scoped_mut(&mut self, kind: ScopedKind) -> &mut Option<Value> {
        match kind {
            ScopedKind::Scope => &mut self.scope,
            ScopedKind::Intercept => &mut self.intercept,
            ScopedKind::Traffic => &mut self.traffic,
            ScopedKind::Mock => &mut self.mock,
            ScopedKind::ProxyAuto => &mut self.proxy_auto,
            ScopedKind::Session => &mut self.session,
            ScopedKind::Environment => &mut self.environment,
            ScopedKind::Pipeline => &mut self.pipeline,
        }
    }
}

/// 解析设置包并做格式/版本/空包校验；失败时返回可直接展示的错误。
pub fn parse_bytes(bytes: &[u8]) -> Result<SettingsBundle, String> {
    let bundle: SettingsBundle =
        serde_yaml::from_slice(bytes).map_err(|error| format!("解析设置包失败: {error}"))?;
    if bundle.format != FORMAT_TAG {
        return Err(format!(
            "不是叮咚设置包（format 应为 {FORMAT_TAG}，实际为 {}）",
            bundle.format
        ));
    }
    if bundle.version == 0 || bundle.version > BUNDLE_VERSION {
        return Err(format!(
            "不支持的设置包版本 {}（支持 1–{BUNDLE_VERSION}）",
            bundle.version
        ));
    }
    if bundle.user.is_none() && bundle.project.is_none() {
        return Err("设置包不包含任何设置段落".to_string());
    }
    Ok(bundle)
}

pub fn proxy_bundle(config: &ProxyConfig) -> ProxyBundle {
    ProxyBundle {
        listeners: config
            .listeners
            .iter()
            .map(|listener| ProxyListener {
                host: listener.host.to_string(),
                port: u32::from(listener.port),
            })
            .collect(),
    }
}

pub fn validate_proxy(bundle: &ProxyBundle) -> Result<Vec<ListenerInput>, String> {
    let inputs = bundle
        .listeners
        .iter()
        .map(|listener| ListenerInput {
            host: listener.host.clone(),
            port: listener.port,
        })
        .collect::<Vec<_>>();
    crate::proxy::validate_listeners(inputs.clone())?;
    Ok(inputs)
}

pub fn decode_network(settings: NetworkSettings) -> Result<NetworkSettings, String> {
    let supported = NetworkSettings::default().version;
    let mut settings = settings;
    if settings.version > supported {
        return Err(format!(
            "网络配置版本 {} 高于支持的 {supported}",
            settings.version
        ));
    }
    settings.version = supported;
    crate::network::validate::validate_settings(&settings)?;
    Ok(settings)
}

pub fn decode_logging(settings: LogSettings) -> Result<LogSettings, String> {
    let supported = LogSettings::default().version;
    let mut settings = settings;
    if settings.version > supported {
        return Err(format!(
            "日志配置版本 {} 高于支持的 {supported}",
            settings.version
        ));
    }
    settings.version = supported;
    crate::logging::validate_settings(&settings)?;
    Ok(settings)
}

pub fn decode_ui(settings: UiSettings) -> Result<UiSettings, String> {
    settings.migrate_legacy().normalized()
}

pub fn decode_shortcuts(data: ShortcutsData) -> Result<ShortcutsData, String> {
    data.normalized()
}

pub fn decode_scoped(kind: ScopedKind, value: Value) -> Result<Value, String> {
    normalize_level(kind, value)
}

pub fn preferences(settings: &ProjectUserSettings) -> ProjectsPreferences {
    ProjectsPreferences {
        temporary_project_dir: Some(settings.temporary_project_dir.clone()),
        temporary_project_name_template: Some(settings.temporary_project_name_template.clone()),
        autosave_interval_seconds: Some(settings.autosave_interval_seconds),
        backup_enabled: Some(settings.backup_enabled),
        backup_interval_seconds: Some(settings.backup_interval_seconds),
        recent_projects_display_limit: Some(settings.recent_projects_display_limit),
    }
}

/// 只覆盖设置包中出现的字段；最近工程列表始终保留本机记录。
pub fn merge_preferences(
    current: &ProjectUserSettings,
    prefs: &ProjectsPreferences,
) -> ProjectUserSettings {
    let mut next = current.clone();
    if let Some(value) = &prefs.temporary_project_dir {
        next.temporary_project_dir = value.clone();
    }
    if let Some(value) = &prefs.temporary_project_name_template {
        next.temporary_project_name_template = value.clone();
    }
    if let Some(value) = prefs.autosave_interval_seconds {
        next.autosave_interval_seconds = value;
    }
    if let Some(value) = prefs.backup_enabled {
        next.backup_enabled = value;
    }
    if let Some(value) = prefs.backup_interval_seconds {
        next.backup_interval_seconds = value;
    }
    if let Some(value) = prefs.recent_projects_display_limit {
        next.recent_projects_display_limit = value;
    }
    next
}

#[cfg(test)]
#[path = "bundle_tests.rs"]
mod tests;

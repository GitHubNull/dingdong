use serde::{Deserialize, Serialize};

use super::manifest_actions::validate_actions;
use super::model::{
    HookKind, HookScope, DEFAULT_PRIORITY, DEFAULT_TIMEOUT_MS, MAX_PRIORITY, MAX_TIMEOUT_MS,
    MIN_PRIORITY, MIN_TIMEOUT_MS,
};

pub const INLINE_MANIFEST_PREFIX: &str = "//dingdong:plugin";
const MAX_NAME_BYTES: usize = 128;
const MAX_VERSION_BYTES: usize = 64;
const MAX_DESCRIPTION_BYTES: usize = 1024;
const MAX_AUTHOR_BYTES: usize = 128;
const MAX_SCHEMA_BYTES: usize = 16 * 1024;
const SCHEMA_FIELD_TYPES: [&str; 5] = ["string", "number", "boolean", "enum", "textarea"];
pub const MAX_GO_FILES: usize = 32;

/// 插件入口图标允许值；前端 `utils/pluginIcons.ts` 维护同名映射，
/// 新增/删除需两边同步并在 `doc/ai/插件系统.md` 更新。
pub const UI_ICONS: [&str; 20] = [
    "puzzle", "shield", "bug", "search", "eye", "lock", "key", "code", "database", "globe",
    "robot", "wand", "filter", "flag", "tools", "chart", "file", "link", "flash", "fire",
];

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginManifest {
    pub name: String,
    pub version: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub author: String,
    pub hooks: Vec<HookKind>,
    #[serde(default = "default_scopes")]
    pub scopes: Vec<HookScope>,
    #[serde(default = "default_priority")]
    pub priority: u32,
    #[serde(default = "default_timeout_ms")]
    pub timeout_ms: u64,
    #[serde(default = "default_entry")]
    pub entry: String,
    /// 伴随 Go 源文件：与 entry 同属 package main，一起参与编译。
    #[serde(default)]
    pub files: Vec<String>,
    #[serde(default)]
    pub config_schema: Option<serde_json::Value>,
    #[serde(default)]
    pub ui: Option<UiSection>,
    /// 用户可触发的动作清单：设置页据此枚举并可绑定为快捷键，触发时走 call_plugin_action。
    #[serde(default)]
    pub actions: Vec<PluginActionDecl>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum UiMode {
    #[default]
    Inline,
    Static,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiSection {
    pub entry: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub mode: UiMode,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginActionDecl {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub description: String,
    /// 右键菜单分组名：同组动作在「发送到插件」二级菜单中聚合展示；缺省不分组。
    #[serde(default)]
    pub group: Option<String>,
    /// 出现在「发送到插件」右键目标中。
    #[serde(default)]
    pub send_target: bool,
    /// 仅允许单选请求时出现（如提交 Header / 标记注入点）。
    #[serde(default)]
    pub single_selection_only: bool,
    /// 发送后打开插件工作区，由插件 UI 从收件箱拉取请求并弹对话框。
    #[serde(default)]
    pub open_workspace: bool,
}

fn default_scopes() -> Vec<HookScope> {
    vec![HookScope::Proxy, HookScope::Replay]
}

fn default_priority() -> u32 {
    DEFAULT_PRIORITY
}

fn default_timeout_ms() -> u64 {
    DEFAULT_TIMEOUT_MS
}

fn default_entry() -> String {
    "main.go".to_string()
}

impl PluginManifest {
    pub fn parse(bytes: &[u8]) -> Result<Self, String> {
        let manifest: PluginManifest = serde_yaml::from_slice(bytes)
            .map_err(|error| format!("failed to parse plugin manifest: {error}"))?;
        manifest.validate()?;
        Ok(manifest)
    }

    pub fn validate(&self) -> Result<(), String> {
        let name = self.name.trim();
        if name.is_empty() {
            return Err("plugin name is empty".to_string());
        }
        if name.len() > MAX_NAME_BYTES {
            return Err(format!("plugin name exceeds {MAX_NAME_BYTES} bytes"));
        }
        if name != self.name {
            return Err("plugin name has leading or trailing whitespace".to_string());
        }
        if self.version.trim().is_empty() {
            return Err("plugin version is empty".to_string());
        }
        if self.version.len() > MAX_VERSION_BYTES {
            return Err(format!("plugin version exceeds {MAX_VERSION_BYTES} bytes"));
        }
        if self.description.len() > MAX_DESCRIPTION_BYTES {
            return Err(format!(
                "plugin description exceeds {MAX_DESCRIPTION_BYTES} bytes"
            ));
        }
        if self.author.len() > MAX_AUTHOR_BYTES {
            return Err(format!("plugin author exceeds {MAX_AUTHOR_BYTES} bytes"));
        }
        if self.hooks.is_empty() {
            return Err("plugin hooks are empty".to_string());
        }
        if self.scopes.is_empty() {
            return Err("plugin scopes are empty".to_string());
        }
        if self.priority == 0 {
            return Err("plugin priority 0 is reserved for built-in plugins".to_string());
        }
        if !(MIN_PRIORITY..=MAX_PRIORITY).contains(&self.priority) {
            return Err(format!(
                "plugin priority must be between {MIN_PRIORITY} and {MAX_PRIORITY}"
            ));
        }
        if !(MIN_TIMEOUT_MS..=MAX_TIMEOUT_MS).contains(&self.timeout_ms) {
            return Err(format!(
                "plugin timeoutMs must be between {MIN_TIMEOUT_MS} and {MAX_TIMEOUT_MS}"
            ));
        }
        validate_entry(&self.entry)?;
        validate_go_files(&self.entry, &self.files)?;
        if let Some(ui) = &self.ui {
            validate_ui_entry(&ui.entry)?;
            validate_ui_icon(ui.icon.as_deref())?;
        }
        if let Some(schema) = &self.config_schema {
            validate_config_schema(schema)?;
        }
        validate_actions(&self.actions)?;
        if self.actions.iter().any(|action| action.open_workspace) && self.ui.is_none() {
            return Err("plugin action openWorkspace requires a ui section".to_string());
        }
        Ok(())
    }

    pub fn supports(&self, hook: HookKind) -> bool {
        self.hooks.contains(&hook)
    }

    pub fn has_ui(&self) -> bool {
        self.ui.is_some()
    }

    pub fn has_actions(&self) -> bool {
        !self.actions.is_empty()
    }

    pub fn has_config_schema(&self) -> bool {
        self.config_schema.is_some()
    }

    pub fn hook_names(&self) -> Vec<String> {
        self.hooks
            .iter()
            .map(|hook| hook.as_str().to_string())
            .collect()
    }

    pub fn scope_names(&self) -> Vec<String> {
        self.scopes
            .iter()
            .map(|scope| scope.as_str().to_string())
            .collect()
    }
}

fn validate_entry(entry: &str) -> Result<(), String> {
    if entry.trim().is_empty() {
        return Err("plugin entry is empty".to_string());
    }
    if !entry.ends_with(".go") {
        return Err(format!("plugin entry {entry} must be a .go file"));
    }
    if entry.contains('/') || entry.contains('\\') || entry.contains("..") {
        return Err(format!("plugin entry {entry} must be a plain file name"));
    }
    Ok(())
}

fn validate_go_files(entry: &str, files: &[String]) -> Result<(), String> {
    if files.len() > MAX_GO_FILES {
        return Err(format!("plugin files exceed {MAX_GO_FILES} entries"));
    }
    let mut seen = std::collections::HashSet::new();
    for file in files {
        let name = file.trim();
        if name.is_empty() {
            return Err("plugin companion file name is empty".to_string());
        }
        if !name.ends_with(".go") {
            return Err(format!("plugin companion file {name} must be a .go file"));
        }
        if name.contains('/') || name.contains('\\') || name.contains("..") {
            return Err(format!(
                "plugin companion file {name} must be a plain file name"
            ));
        }
        if name.eq_ignore_ascii_case("main.go") {
            return Err(
                "plugin companion file main.go is reserved: the host renders the entry into main.go"
                    .to_string(),
            );
        }
        if name == entry {
            return Err(format!(
                "plugin companion file {name} duplicates the plugin entry"
            ));
        }
        if is_windows_reserved_stem(name.trim_end_matches(".go")) {
            return Err(format!(
                "plugin companion file {name} uses a reserved Windows device name"
            ));
        }
        if !seen.insert(name.to_string()) {
            return Err(format!("plugin companion file {name} is duplicated"));
        }
    }
    Ok(())
}

fn is_windows_reserved_stem(stem: &str) -> bool {
    let upper = stem.to_ascii_uppercase();
    matches!(upper.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (upper.len() == 4
            && (upper.starts_with("COM") || upper.starts_with("LPT"))
            && upper.as_bytes()[3].is_ascii_digit())
}

fn validate_ui_entry(entry: &str) -> Result<(), String> {
    if entry.trim().is_empty() {
        return Err("plugin ui entry is empty".to_string());
    }
    if !entry.starts_with("ui/") || !entry.ends_with(".html") {
        return Err(format!(
            "plugin ui entry {entry} must be an .html file under ui/"
        ));
    }
    if entry.contains("..") || entry.contains('\\') {
        return Err(format!("plugin ui entry {entry} must stay inside ui/"));
    }
    Ok(())
}

fn validate_ui_icon(icon: Option<&str>) -> Result<(), String> {
    let Some(icon) = icon else {
        return Ok(());
    };
    if UI_ICONS.contains(&icon) {
        return Ok(());
    }
    Err(format!(
        "plugin ui icon {icon} is not supported (allowed: {})",
        UI_ICONS.join(", ")
    ))
}

fn validate_config_schema(schema: &serde_json::Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(schema)
        .map_err(|error| format!("failed to encode plugin configSchema: {error}"))?;
    if bytes.len() > MAX_SCHEMA_BYTES {
        return Err(format!(
            "plugin configSchema exceeds {MAX_SCHEMA_BYTES} bytes"
        ));
    }
    let object = schema
        .as_object()
        .ok_or_else(|| "plugin configSchema must be a JSON object".to_string())?;
    let Some(properties) = object.get("properties") else {
        return Ok(());
    };
    let properties = properties
        .as_object()
        .ok_or_else(|| "plugin configSchema.properties must be an object".to_string())?;
    for (key, field) in properties {
        if key.len() > MAX_NAME_BYTES {
            return Err(format!(
                "configSchema field {key} name exceeds {MAX_NAME_BYTES} bytes"
            ));
        }
        let field = field
            .as_object()
            .ok_or_else(|| format!("configSchema field {key} must be an object"))?;
        let field_type = field
            .get("type")
            .and_then(|value| value.as_str())
            .ok_or_else(|| format!("configSchema field {key} is missing a type"))?;
        if !SCHEMA_FIELD_TYPES.contains(&field_type) {
            return Err(format!(
                "configSchema field {key} has unsupported type {field_type}"
            ));
        }
        if field_type == "enum" {
            match field.get("options").and_then(|value| value.as_array()) {
                Some(options) if !options.is_empty() && options.iter().all(|v| v.is_string()) => {}
                _ => {
                    return Err(format!(
                        "configSchema enum field {key} needs a non-empty string options array"
                    ))
                }
            }
        }
    }
    Ok(())
}

pub fn extract_inline_manifest(source: &str) -> Option<String> {
    let first_line = source.lines().next()?;
    let rest = first_line.strip_prefix(INLINE_MANIFEST_PREFIX)?;
    let rest = rest.trim();
    if rest.is_empty() {
        return None;
    }
    Some(rest.to_string())
}

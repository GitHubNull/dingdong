use super::model::PluginStatus;

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginInfo {
    pub id: String,
    pub name: String,
    pub version: String,
    pub description: String,
    pub author: String,
    pub hooks: Vec<String>,
    pub scopes: Vec<String>,
    pub priority: u32,
    pub enabled: bool,
    pub status: PluginStatus,
    pub last_error: Option<String>,
    pub has_ui: bool,
    pub has_config_schema: bool,
    /// 入口图标（`ui.icon` 内置图标名）；缺省时前端用名称首字符徽标兜底。
    pub icon: Option<String>,
    /// `configSchema` 原文；供无自定义 UI 的插件渲染兜底配置表单。
    pub config_schema: Option<serde_json::Value>,
    pub actions: Vec<PluginActionInfo>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginActionInfo {
    pub id: String,
    pub title: String,
    pub description: String,
    /// 右键菜单分组名；`Some` 时同组动作聚合到「发送到插件」二级菜单。
    pub group: Option<String>,
    pub send_target: bool,
    pub single_selection_only: bool,
    pub open_workspace: bool,
}

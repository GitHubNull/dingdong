//! 流水线配置模型：钩子 × 方向矩阵下的一张张有向图（节点 + 连线）。
//! 节点类型与端口规格见 `node_kind.rs`；配置/图校验见 `validate.rs`。

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

pub use super::node_kind::NodeKind;

pub const PIPELINE_CONFIG_VERSION: u32 = 2;
pub const MAX_GRAPHS: usize = 100;
pub const MAX_NODES_PER_GRAPH: usize = 200;
pub const MAX_EDGES_PER_GRAPH: usize = 400;
pub const MAX_SCRIPTS: usize = 100;
pub const MAX_NAME_LEN: usize = 120;
/// 单节点输出端口数上限（switch 规则数、function 固定端口数共用）。
pub const MAX_OUTPUT_PORTS: usize = 8;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum HookPoint {
    /// 发送前：报文离开叮咚之前（代理转发上行/下行、重放发出）。
    PreSend,
    /// 发送后：本期为空挂点（留位，无触发点）。
    PostSend,
    /// 接收后：报文到达叮咚之后（当前与 PreDisplay 同点触发，留位给独立时机）。
    PostReceive,
    /// 显示前：报文进入拦截队列/历史/详情展示之前。
    #[default]
    PreDisplay,
    /// 显示后：本期为空挂点（留位，无触发点）。
    PostDisplay,
    /// 手动执行：不接入自动链路，由用户右键显式选图运行或绑定重放加密；
    /// 不受全局开关与同钩子启用互斥约束（可同时启用多张）。
    Manual,
}

impl HookPoint {
    /// 本期真实接线的钩子。
    pub fn is_live(self) -> bool {
        matches!(self, Self::PreSend | Self::PostReceive | Self::PreDisplay)
    }

    /// 是否参与同钩子启用互斥：手动执行图由用户显式挑选，不互斥。
    pub fn exclusive(self) -> bool {
        !matches!(self, Self::Manual)
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Direction {
    Request,
    Response,
    #[default]
    Both,
}

/// 手动流水线图激活模式：互斥激活（同一时间至多一张启用）或多选激活（可同时启用多张）。
/// 缺省 multi，与旧配置行为一致。
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ManualActivationMode {
    Exclusive,
    #[default]
    Multi,
}

impl Direction {
    pub fn matches(self, direction: Direction) -> bool {
        self == Direction::Both || direction == Direction::Both || self == direction
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Node {
    #[serde(default)]
    pub id: String,
    pub kind: NodeKind,
    #[serde(default)]
    pub name: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub params: Map<String, Value>,
    /// 画布坐标（后端不解释，原样往返）。
    #[serde(default)]
    pub position: Option<NodePosition>,
    /// 节点备注（随图导出，便于分享后理解）。
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub comment: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NodePosition {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Edge {
    pub from: String,
    pub to: String,
    /// 来源节点输出端口（0 = 旧单端口图；为 0 时不序列化，旧 YAML 逐字节兼容）。
    #[serde(default, skip_serializing_if = "is_zero")]
    pub from_port: u32,
}

impl Edge {
    /// 构造单端口连线（端口 0）。
    #[allow(dead_code)] // W2+ 多端口连线写入时使用
    pub fn new(from: impl Into<String>, to: impl Into<String>) -> Self {
        Self {
            from: from.into(),
            to: to.into(),
            from_port: 0,
        }
    }

    /// 构造指定输出端口的连线。
    #[allow(dead_code)] // W2+ 多端口连线写入时使用
    pub fn with_port(from: impl Into<String>, from_port: u32, to: impl Into<String>) -> Self {
        Self {
            from: from.into(),
            to: to.into(),
            from_port,
        }
    }
}

fn is_zero(value: &u32) -> bool {
    *value == 0
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Graph {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    pub hook: HookPoint,
    #[serde(default)]
    pub direction: Direction,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub nodes: Vec<Node>,
    #[serde(default)]
    pub edges: Vec<Edge>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptFile {
    pub name: String,
    #[serde(default)]
    pub content: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoScriptDef {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub files: Vec<ScriptFile>,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default, skip_serializing_if = "is_zero")]
    pub order: u32,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub created_at: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub updated_at: String,
}

fn default_true() -> bool {
    true
}

fn default_version() -> u32 {
    PIPELINE_CONFIG_VERSION
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineConfig {
    #[serde(default = "default_version")]
    pub version: u32,
    /// 全局总开关：关闭时所有钩子图都不执行。
    #[serde(default)]
    pub enabled: bool,
    /// 手动流水线图激活模式（缺省多选，兼容旧配置）。
    #[serde(default)]
    pub manual_activation: ManualActivationMode,
    #[serde(default)]
    pub graphs: Vec<Graph>,
    #[serde(default)]
    pub scripts: Vec<GoScriptDef>,
}

impl Default for PipelineConfig {
    fn default() -> Self {
        Self {
            version: PIPELINE_CONFIG_VERSION,
            enabled: false,
            manual_activation: ManualActivationMode::Multi,
            graphs: Vec::new(),
            scripts: Vec::new(),
        }
    }
}

impl PipelineConfig {
    pub fn normalize(&mut self) {
        self.version = PIPELINE_CONFIG_VERSION;
        for graph in &mut self.graphs {
            if graph.id.is_empty() {
                graph.id = uuid::Uuid::new_v4().to_string();
            }
            if graph.name.trim().is_empty() {
                graph.name = format!("{}图", hook_label(graph.hook));
            }
            for node in &mut graph.nodes {
                if node.id.is_empty() {
                    node.id = uuid::Uuid::new_v4().to_string();
                }
                if node.name.trim().is_empty() {
                    node.name = node.kind.label().to_string();
                }
            }
        }
        for script in &mut self.scripts {
            if script.id.is_empty() {
                script.id = uuid::Uuid::new_v4().to_string();
            }
        }
    }

    /// 钩子启用互斥：每钩子至多一张启用图。返回该钩子唯一启用图（取配置顺序第一张）。
    pub fn enabled_graph(&self, hook: HookPoint) -> Option<&Graph> {
        self.graphs
            .iter()
            .find(|graph| graph.enabled && graph.hook == hook)
    }

    /// 旧配置迁移：同钩子多张启用图保留配置顺序第一张，其余停用；返回被停用图提示。
    /// 手动执行钩子默认不互斥；激活模式为互斥激活（exclusive）时同样保留第一张启用图。
    pub fn enforce_single_enabled_per_hook(&mut self) -> Vec<String> {
        let manual_exclusive = self.manual_activation == ManualActivationMode::Exclusive;
        let mut seen = std::collections::HashSet::new();
        let mut notices = Vec::new();
        for graph in &mut self.graphs {
            let exclusive_hook =
                graph.hook.exclusive() || (manual_exclusive && graph.hook == HookPoint::Manual);
            if !graph.enabled || !exclusive_hook {
                continue;
            }
            if seen.insert(graph.hook) {
                continue;
            }
            graph.enabled = false;
            notices.push(format!(
                "钩子「{}」同时只能启用一张图，已自动停用「{}」",
                hook_label(graph.hook),
                graph.name
            ));
        }
        notices
    }
}

pub fn hook_label(hook: HookPoint) -> &'static str {
    match hook {
        HookPoint::PreSend => "发送前",
        HookPoint::PostSend => "发送后",
        HookPoint::PostReceive => "接收后",
        HookPoint::PreDisplay => "显示前",
        HookPoint::PostDisplay => "显示后",
        HookPoint::Manual => "手动执行",
    }
}

/// 读取节点字符串参数（缺失返回空串）。
pub fn param_str(params: &Map<String, Value>, key: &str) -> String {
    params
        .get(key)
        .and_then(|value| value.as_str())
        .unwrap_or_default()
        .to_string()
}

/// 读取节点布尔参数（缺失/非布尔返回 false）。
pub fn param_bool(params: &Map<String, Value>, key: &str) -> bool {
    params.get(key).and_then(Value::as_bool).unwrap_or(false)
}

/// 读取可选无符号整数参数：兼容 JSON 数字与字符串数字（前端 strProxy 以字符串写入）。
/// 未填写/空串返回 `None`；填写但非非负整数时报错，避免静默退化为默认值。
pub fn param_opt_u64(params: &Map<String, Value>, key: &str) -> Result<Option<u64>, String> {
    let Some(value) = params.get(key) else {
        return Ok(None);
    };
    if value.is_null() {
        return Ok(None);
    }
    if let Some(number) = value.as_u64() {
        return Ok(Some(number));
    }
    if let Some(text) = value.as_str() {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return Ok(None);
        }
        return trimmed
            .parse::<u64>()
            .map(Some)
            .map_err(|_| format!("参数 {key} 须为非负整数: {text}"));
    }
    Err(format!("参数 {key} 须为非负整数"))
}

/// 读取无符号整数参数（缺失/空串/非法值返回 default）。
pub fn param_u64(params: &Map<String, Value>, key: &str, default: u64) -> u64 {
    param_opt_u64(params, key).ok().flatten().unwrap_or(default)
}

#[cfg(test)]
#[path = "model_tests.rs"]
mod tests;

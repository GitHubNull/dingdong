//! 流水线配置模型：钩子 × 方向矩阵下的一张张有向图（节点 + 连线）。

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

pub const PIPELINE_CONFIG_VERSION: u32 = 1;
pub const MAX_GRAPHS: usize = 100;
pub const MAX_NODES_PER_GRAPH: usize = 200;
pub const MAX_EDGES_PER_GRAPH: usize = 400;
pub const MAX_SCRIPTS: usize = 100;
pub const MAX_NAME_LEN: usize = 120;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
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
}

impl HookPoint {
    /// 本期真实接线的钩子。
    pub fn is_live(self) -> bool {
        matches!(self, Self::PreSend | Self::PostReceive | Self::PreDisplay)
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

impl Direction {
    pub fn matches(self, direction: Direction) -> bool {
        self == Direction::Both || direction == Direction::Both || self == direction
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum NodeKind {
    /// 从报文提取值写入上下文变量。
    Extract,
    /// 以 `{{var}}` 模板生成上下文变量。
    Template,
    Decode,
    Encode,
    Decrypt,
    Encrypt,
    Hash,
    /// 用户自定义 Go 脚本节点。
    GoScript,
    /// 种子报文触发节点：仅手动触发时构造报文向下游执行。
    Inject,
    /// 调试探针：透传不改报文，输出快照到调试窗口。
    Debug,
    /// 画布注释（便签）：不执行、不可连线。
    Comment,
}

impl NodeKind {
    pub fn label(self) -> &'static str {
        match self {
            Self::Extract => "提取",
            Self::Template => "模板变量",
            Self::Decode => "解码",
            Self::Encode => "编码",
            Self::Decrypt => "解密",
            Self::Encrypt => "加密",
            Self::Hash => "摘要",
            Self::GoScript => "Go 脚本",
            Self::Inject => "注入",
            Self::Debug => "调试",
            Self::Comment => "注释",
        }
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

    pub fn validate(&self) -> Result<(), String> {
        if self.graphs.len() > MAX_GRAPHS {
            return Err(format!("图数量超过上限 {MAX_GRAPHS}"));
        }
        if self.scripts.len() > MAX_SCRIPTS {
            return Err(format!("脚本数量超过上限 {MAX_SCRIPTS}"));
        }
        let mut graph_ids = std::collections::HashSet::new();
        for graph in &self.graphs {
            if graph.id.is_empty() || !graph_ids.insert(graph.id.as_str()) {
                return Err(format!("图 ID 为空或重复: {}", graph.id));
            }
            if graph.name.chars().count() > MAX_NAME_LEN {
                return Err(format!("图名称超过 {MAX_NAME_LEN} 字符"));
            }
            validate_graph(graph)?;
        }
        let mut script_ids = std::collections::HashSet::new();
        for script in &self.scripts {
            if script.id.is_empty() || !script_ids.insert(script.id.as_str()) {
                return Err(format!("脚本 ID 为空或重复: {}", script.id));
            }
            for file in &script.files {
                if file.name.is_empty() || !file.name.ends_with(".go") {
                    return Err(format!("伴随文件名必须是 .go 文件: {}", file.name));
                }
            }
        }
        for graph in &self.graphs {
            for node in &graph.nodes {
                if node.kind == NodeKind::GoScript {
                    let script_id = param_str(&node.params, "scriptId");
                    if script_id.is_empty() {
                        return Err(format!("图「{}」的 Go 脚本节点未选择脚本", graph.name));
                    }
                    if !self.scripts.iter().any(|script| script.id == script_id) {
                        return Err(format!(
                            "图「{}」引用了不存在的脚本 {script_id}",
                            graph.name
                        ));
                    }
                }
            }
        }
        Ok(())
    }
}

fn validate_graph(graph: &Graph) -> Result<(), String> {
    if graph.nodes.len() > MAX_NODES_PER_GRAPH {
        return Err(format!(
            "图「{}」节点数超过上限 {MAX_NODES_PER_GRAPH}",
            graph.name
        ));
    }
    if graph.edges.len() > MAX_EDGES_PER_GRAPH {
        return Err(format!(
            "图「{}」连线数超过上限 {MAX_EDGES_PER_GRAPH}",
            graph.name
        ));
    }
    let mut node_ids = std::collections::HashSet::new();
    let mut node_kinds = std::collections::HashMap::new();
    for node in &graph.nodes {
        if node.id.is_empty() || !node_ids.insert(node.id.as_str()) {
            return Err(format!("图「{}」节点 ID 为空或重复", graph.name));
        }
        node_kinds.insert(node.id.as_str(), node.kind);
    }
    for edge in &graph.edges {
        if !node_ids.contains(edge.from.as_str()) || !node_ids.contains(edge.to.as_str()) {
            return Err(format!("图「{}」存在悬空连线", graph.name));
        }
        if edge.from == edge.to {
            return Err(format!("图「{}」存在自环连线", graph.name));
        }
        if node_kinds.get(edge.from.as_str()) == Some(&NodeKind::Comment)
            || node_kinds.get(edge.to.as_str()) == Some(&NodeKind::Comment)
        {
            return Err(format!("图「{}」的注释节点不能连线", graph.name));
        }
    }
    super::engine::topological_order(graph)
        .map_err(|error| format!("图「{}」{error}", graph.name))?;
    Ok(())
}

pub fn hook_label(hook: HookPoint) -> &'static str {
    match hook {
        HookPoint::PreSend => "发送前",
        HookPoint::PostSend => "发送后",
        HookPoint::PostReceive => "接收后",
        HookPoint::PreDisplay => "显示前",
        HookPoint::PostDisplay => "显示后",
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

#[cfg(test)]
#[path = "model_tests.rs"]
mod tests;

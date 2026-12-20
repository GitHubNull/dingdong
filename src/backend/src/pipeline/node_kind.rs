//! 节点类型注册表：全部节点 kind 的权威定义（37 种），含展示名与输出端口规格。
//! 端口规格同时驱动校验（fromPort 越界）、引擎 disabled 透传与前端多 Handle 渲染。

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::model::{param_bool, MAX_OUTPUT_PORTS};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PortSpec {
    pub port: u32,
    /// 端口展示标签（静态文案或规则序号；前端直接展示，不参与 i18n 键查找）。
    pub label: String,
}

impl PortSpec {
    fn single() -> Vec<Self> {
        vec![Self {
            port: 0,
            label: String::new(),
        }]
    }

    fn pair(first: &str, second: &str) -> Vec<Self> {
        vec![
            Self {
                port: 0,
                label: first.to_string(),
            },
            Self {
                port: 1,
                label: second.to_string(),
            },
        ]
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
    /// 调试探针：透传不改报文，输出快照到调试窗口（终点节点，无输出端口）。
    Debug,
    /// 画布注释（便签）：不执行、不可连线。
    Comment,
    /// 钩子输入：图的显式入口；存在时是唯一播种点（每图至多一个）。
    HookIn,
    /// 钩子输出：图的显式出口锚点（每图至多一个，无输出端口）。
    HookOut,
    /// Go 内联函数：多端口路由输出。
    Function,
    /// 条件分支：按规则命中端口路由。
    Switch,
    /// 字段改写：set/delete/move 报文位置与变量。
    Change,
    /// 数值范围映射（scale/clamp/wrap）。
    Range,
    /// 文本模板生成报文或变量。
    TextTemplate,
    /// 延迟透传。
    Delay,
    /// 触发器：首发原帧 + 重复副本序列。
    Trigger,
    /// 执行外部命令。
    Exec,
    /// 条件过滤 / 去重。
    Filter,
    /// 时间窗口判定。
    TimeRange,
    /// HTTP 入口匹配门卫。
    HttpIn,
    /// HTTP 响应改写。
    HttpResponse,
    /// 发起 HTTP 请求。
    HttpRequest,
    /// 序列拆分。
    Split,
    /// 序列合并回主报文。
    Join,
    /// 序列排序。
    Sort,
    /// 序列分批 / 折叠。
    Batch,
    Csv,
    Html,
    Json,
    Xml,
    Yaml,
    FileWrite,
    FileRead,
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
            Self::HookIn => "接收钩子",
            Self::HookOut => "返回钩子",
            Self::Function => "函数",
            Self::Switch => "分支",
            Self::Change => "改写",
            Self::Range => "范围映射",
            Self::TextTemplate => "文本模板",
            Self::Delay => "延迟",
            Self::Trigger => "触发",
            Self::Exec => "执行命令",
            Self::Filter => "过滤",
            Self::TimeRange => "时间窗口",
            Self::HttpIn => "HTTP 入口",
            Self::HttpResponse => "HTTP 响应",
            Self::HttpRequest => "HTTP 请求",
            Self::Split => "拆分",
            Self::Join => "合并",
            Self::Sort => "排序",
            Self::Batch => "批处理",
            Self::Csv => "CSV",
            Self::Html => "HTML",
            Self::Json => "JSON",
            Self::Xml => "XML",
            Self::Yaml => "YAML",
            Self::FileWrite => "写入文件",
            Self::FileRead => "读取文件",
        }
    }
}

/// 节点输出端口规格：旧节点恒单端口 0；switch 按规则数动态；function 固定 8。
/// 终点节点（debug/hookOut/comment）无输出端口：不可向后连线，校验据此拒绝其出边。
pub fn output_ports(kind: NodeKind, params: &Map<String, Value>) -> Vec<PortSpec> {
    match kind {
        NodeKind::Debug | NodeKind::Comment | NodeKind::HookOut => Vec::new(),
        NodeKind::Switch => {
            let rules = params
                .get("rules")
                .and_then(Value::as_array)
                .map(|rules| rules.len())
                .unwrap_or(0)
                .min(MAX_OUTPUT_PORTS);
            let mut ports: Vec<PortSpec> = (0..rules)
                .map(|index| PortSpec {
                    port: index as u32,
                    label: format!("#{}", index + 1),
                })
                .collect();
            if param_bool(params, "otherwise") && ports.len() < MAX_OUTPUT_PORTS {
                ports.push(PortSpec {
                    port: ports.len() as u32,
                    label: "否则".to_string(),
                });
            }
            ports
        }
        NodeKind::Function => (0..MAX_OUTPUT_PORTS)
            .map(|index| PortSpec {
                port: index as u32,
                label: format!("#{}", index + 1),
            })
            .collect(),
        NodeKind::Filter => PortSpec::pair("通过", "丢弃"),
        NodeKind::Trigger => PortSpec::pair("首发", "重复"),
        NodeKind::TimeRange => PortSpec::pair("窗口内", "窗口外"),
        NodeKind::HttpIn => PortSpec::pair("命中", "未命中"),
        NodeKind::HttpRequest => PortSpec::pair("2xx", "非 2xx"),
        NodeKind::Exec => PortSpec::pair("成功", "非 0"),
        _ => PortSpec::single(),
    }
}

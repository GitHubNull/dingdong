//! 权限测试核心模型：目标、运行、结果与判定四态。

use serde::{Deserialize, Serialize};

/// 判定结果四态：对标 repeaterManger JudgmentResult。
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum JudgmentResult {
    /// 待判定（需人工确认）
    #[default]
    Pending,
    /// 疑似越权
    Escalated,
    /// 安全
    NotEscalated,
    /// 判决或执行出错
    Error,
}

impl JudgmentResult {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Escalated => "escalated",
            Self::NotEscalated => "notEscalated",
            Self::Error => "error",
        }
    }

    pub fn from_db(text: &str) -> Self {
        match text {
            "escalated" => Self::Escalated,
            "notEscalated" => Self::NotEscalated,
            "error" => Self::Error,
            _ => Self::Pending,
        }
    }
}

/// 运行模式：横向多角色对比 / 垂直越权检测 / ID 参数批量替换 / 自动化测试。
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RunMode {
    /// 多角色横向对比
    #[default]
    Horizontal,
    /// 垂直越权检测
    Vertical,
    /// ID 参数批量替换
    IdReplace,
    /// 自动化测试（代理流量命中 Scope 自动触发）
    Auto,
}

impl RunMode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Horizontal => "horizontal",
            Self::Vertical => "vertical",
            Self::IdReplace => "idReplace",
            Self::Auto => "auto",
        }
    }

    pub fn from_db(text: &str) -> Self {
        match text {
            "vertical" => Self::Vertical,
            "idReplace" => Self::IdReplace,
            "auto" => Self::Auto,
            _ => Self::Horizontal,
        }
    }
}

/// 运行状态。
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RunStatus {
    #[default]
    Running,
    Finished,
    Cancelled,
    Error,
}

impl RunStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Running => "running",
            Self::Finished => "finished",
            Self::Cancelled => "cancelled",
            Self::Error => "error",
        }
    }

    pub fn from_db(text: &str) -> Self {
        match text {
            "finished" => Self::Finished,
            "cancelled" => Self::Cancelled,
            "error" => Self::Error,
            _ => Self::Running,
        }
    }
}

/// 测试目标：基准请求快照 + 持久化基准响应。
#[derive(Debug, Clone, Default)]
pub struct AuthzTarget {
    pub id: i64,
    pub project_id: i64,
    pub name: String,
    pub method: String,
    pub url: String,
    pub headers: String,
    pub body: Vec<u8>,
    pub content_type: Option<String>,
    pub baseline_status: Option<i64>,
    pub baseline_headers: Option<String>,
    pub baseline_body: Option<Vec<u8>>,
    /// API 提取规则计算出的 API 标识（创建/重新提取时写入）
    pub api: String,
    /// 创建时的去重键（批量去重与展示）
    pub dedup_key: String,
    pub created_at: String,
    /// schema 镜像字段；查询映射保留但当前 DTO 未消费
    #[allow(dead_code)]
    pub updated_at: String,
}

/// 一次运行记录。
#[derive(Debug, Clone, Default)]
pub struct AuthzRun {
    pub id: i64,
    pub project_id: i64,
    pub target_id: i64,
    pub mode: RunMode,
    pub status: RunStatus,
    pub params: String,
    pub total_count: i64,
    pub completed_count: i64,
    pub escalated_count: i64,
    pub started_at: Option<String>,
    pub finished_at: Option<String>,
    pub created_at: String,
}

/// 单条结果行（一次 角色×载荷 组合的执行与判决）。
#[derive(Debug, Clone, Default)]
pub struct AuthzResult {
    pub id: i64,
    pub run_id: i64,
    pub seq: i64,
    pub session_id: Option<String>,
    pub session_name: String,
    pub is_anonymous: bool,
    pub is_baseline: bool,
    pub payload_value: Option<String>,
    pub status_code: i64,
    pub response_len: i64,
    pub duration_ms: i64,
    pub judgment: JudgmentResult,
    pub similarity: Option<f64>,
    pub matched_rule: Option<String>,
    pub note: String,
    pub color: Option<String>,
    pub error: Option<String>,
    pub request_headers: String,
    pub request_body: Vec<u8>,
    pub response_headers: String,
    pub response_body: Vec<u8>,
    pub body_truncated: bool,
    pub created_at: String,
}

/// 跨运行扁平结果行：结果 + 所属目标摘要（越权记录表用，不读 body）。
#[derive(Debug, Clone, Default)]
pub struct AuthzResultListRow {
    pub result: AuthzResult,
    pub target_id: i64,
    pub method: String,
    pub url: String,
    pub api: String,
}

/// 结果快照 body 的单边截断上限（256 KiB）。
pub const SNAPSHOT_BODY_LIMIT: usize = 256 * 1024;

/// 截断快照 body；返回 (内容, 是否截断)。
pub fn truncate_snapshot(body: &[u8]) -> (Vec<u8>, bool) {
    if body.len() > SNAPSHOT_BODY_LIMIT {
        (body[..SNAPSHOT_BODY_LIMIT].to_vec(), true)
    } else {
        (body.to_vec(), false)
    }
}

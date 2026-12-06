//! IPC 返回结构：camelCase 与前端约定一致。

use serde::Serialize;

use super::model::{AuthzResult, AuthzResultListRow, AuthzRun, AuthzTarget};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzTargetDto {
    pub id: i64,
    pub name: String,
    pub method: String,
    pub url: String,
    pub content_type: Option<String>,
    pub has_baseline: bool,
    pub baseline_status: Option<i64>,
    /// API 提取规则计算出的 API 标识
    pub api: String,
    pub created_at: String,
}

impl From<&AuthzTarget> for AuthzTargetDto {
    fn from(target: &AuthzTarget) -> Self {
        Self {
            id: target.id,
            name: target.name.clone(),
            method: target.method.clone(),
            url: target.url.clone(),
            content_type: target.content_type.clone(),
            has_baseline: target.baseline_body.is_some() || target.baseline_status.is_some(),
            baseline_status: target.baseline_status,
            api: target.api.clone(),
            created_at: target.created_at.clone(),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzRunDto {
    pub id: i64,
    pub target_id: i64,
    pub mode: String,
    pub status: String,
    pub params: String,
    pub total_count: i64,
    pub completed_count: i64,
    pub escalated_count: i64,
    pub started_at: Option<String>,
    pub finished_at: Option<String>,
    pub created_at: String,
}

impl From<&AuthzRun> for AuthzRunDto {
    fn from(run: &AuthzRun) -> Self {
        Self {
            id: run.id,
            target_id: run.target_id,
            mode: run.mode.as_str().to_string(),
            status: run.status.as_str().to_string(),
            params: run.params.clone(),
            total_count: run.total_count,
            completed_count: run.completed_count,
            escalated_count: run.escalated_count,
            started_at: run.started_at.clone(),
            finished_at: run.finished_at.clone(),
            created_at: run.created_at.clone(),
        }
    }
}

/// 结果列表行：不含报文 body。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzResultRowDto {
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
    pub judgment: String,
    pub similarity: Option<f64>,
    pub matched_rule: Option<String>,
    pub note: String,
    pub color: Option<String>,
    pub error: Option<String>,
}

impl From<&AuthzResult> for AuthzResultRowDto {
    fn from(result: &AuthzResult) -> Self {
        Self {
            id: result.id,
            run_id: result.run_id,
            seq: result.seq,
            session_id: result.session_id.clone(),
            session_name: result.session_name.clone(),
            is_anonymous: result.is_anonymous,
            is_baseline: result.is_baseline,
            payload_value: result.payload_value.clone(),
            status_code: result.status_code,
            response_len: result.response_len,
            duration_ms: result.duration_ms,
            judgment: result.judgment.as_str().to_string(),
            similarity: result.similarity,
            matched_rule: result.matched_rule.clone(),
            note: result.note.clone(),
            color: result.color.clone(),
            error: result.error.clone(),
        }
    }
}

/// 结果详情：含请求/响应报文（body 为 base64）。
/// 结果快照仅存 header 行，请求行由目标 method/url 还原。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzResultDetailDto {
    #[serde(flatten)]
    pub row: AuthzResultRowDto,
    pub method: String,
    pub url: String,
    pub request_headers: String,
    pub request_body_base64: String,
    pub response_headers: String,
    pub response_body_base64: String,
    pub body_truncated: bool,
    pub created_at: String,
}

/// 目标详情：含原始请求报文与基线响应（body 为 base64）。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzTargetDetailDto {
    #[serde(flatten)]
    pub target: AuthzTargetDto,
    pub headers: String,
    pub body_base64: String,
    pub baseline_headers: Option<String>,
    pub baseline_body_base64: Option<String>,
}

/// 跨运行扁平结果行（越权记录表）：结果行 + 目标摘要，不含报文。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzResultListItemDto {
    #[serde(flatten)]
    pub row: AuthzResultRowDto,
    pub target_id: i64,
    pub method: String,
    pub url: String,
    pub api: String,
    pub created_at: String,
}

impl From<&AuthzResultListRow> for AuthzResultListItemDto {
    fn from(item: &AuthzResultListRow) -> Self {
        Self {
            row: AuthzResultRowDto::from(&item.result),
            target_id: item.target_id,
            method: item.method.clone(),
            url: item.url.clone(),
            api: item.api.clone(),
            created_at: item.result.created_at.clone(),
        }
    }
}

/// 运行进度事件 payload。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzProgressEvent {
    pub run_id: i64,
    pub completed: i64,
    pub total: i64,
    pub escalated: i64,
}

/// 运行结束事件 payload。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzFinishedEvent {
    pub run_id: i64,
    pub status: String,
    pub completed: i64,
    pub total: i64,
    pub escalated: i64,
}

//! 组合执行：快照构建 → 会话替换 → 载荷叠加 → replay 内核执行 → 判决写回。

use std::collections::HashMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::{json, Value};

use super::config::AuthzConfig;
use super::judgment::{judge, JudgeInput, JudgmentOutcome};
use super::model::{truncate_snapshot, AuthzResult, AuthzTarget, JudgmentResult};
use super::payload::{apply_id_payload, PayloadLocation};
use super::rule_model::JudgmentRule;
use super::{apply_for_authz, AuthzInner};
use crate::replay::ExecutedExchange;
use crate::session::{SessionField, UserSession};

/// ID 载荷规范（位置 + 参数名）。
pub(crate) type PayloadSpec = (PayloadLocation, String);

/// 执行单个组合（含超时与失败重试）：返回结果行与成功时的交换摘要（基线捕获需要）。
/// 总尝试次数 = 1 + retry_count；重试间隔 retry_delay_ms；请求超时由 tokio timeout 包裹。
#[allow(clippy::too_many_arguments)]
pub(crate) async fn execute_combo(
    inner: &AuthzInner,
    run_id: i64,
    seq: i64,
    target: &AuthzTarget,
    session: &UserSession,
    payload_value: Option<String>,
    payload_spec: Option<&PayloadSpec>,
    is_anonymous: bool,
    is_baseline: bool,
    config: &AuthzConfig,
) -> (AuthzResult, Option<ExecutedExchange>) {
    let attempts = 1 + config.retry_count.max(0);
    let mut last: (AuthzResult, Option<ExecutedExchange>) = (
        AuthzResult {
            run_id,
            ..Default::default()
        },
        None,
    );
    for attempt in 0..attempts {
        if attempt > 0 {
            tokio::time::sleep(std::time::Duration::from_millis(
                config.retry_delay_ms.max(0) as u64,
            ))
            .await;
        }
        last = execute_once(
            inner,
            run_id,
            seq,
            target,
            session,
            payload_value.clone(),
            payload_spec,
            is_anonymous,
            is_baseline,
            config,
        )
        .await;
        if last.0.error.is_none() {
            break;
        }
    }
    last
}

/// 单次尝试。
#[allow(clippy::too_many_arguments)]
async fn execute_once(
    inner: &AuthzInner,
    run_id: i64,
    seq: i64,
    target: &AuthzTarget,
    session: &UserSession,
    payload_value: Option<String>,
    payload_spec: Option<&PayloadSpec>,
    is_anonymous: bool,
    is_baseline: bool,
    config: &AuthzConfig,
) -> (AuthzResult, Option<ExecutedExchange>) {
    let mut request_data = snapshot_request_data(target);
    let mut error: Option<String> = None;
    match apply_for_authz(session, &request_data) {
        Ok(applied) => {
            request_data = applied.request;
        }
        Err(apply_error) => {
            error = Some(apply_error);
        }
    }
    if error.is_none() {
        if let (Some(value), Some(spec)) = (&payload_value, payload_spec) {
            let _ = apply_id_payload(&mut request_data, spec.0, &spec.1, value);
        }
    }
    let base = result_base(
        run_id,
        seq,
        session,
        payload_value,
        is_anonymous,
        is_baseline,
        &request_data,
    );
    if let Some(message) = error {
        return (
            AuthzResult {
                error: Some(message.clone()),
                note: format!("会话替换失败: {message}"),
                ..base
            },
            None,
        );
    }
    let client = inner.replay.shared_client();
    let timeout = std::time::Duration::from_secs(config.request_timeout_secs.max(1) as u64);
    let outcome = tokio::time::timeout(
        timeout,
        inner.replay.execute_with_channel(
            &client,
            &request_data,
            None,
            crate::session::SessionChannel::Authz,
        ),
    )
    .await;
    match outcome {
        Ok(Ok(exchange)) => {
            let (response_body, truncated) = truncate_snapshot(&exchange.decoded_body);
            let result = AuthzResult {
                status_code: exchange.status_code,
                response_len: exchange.decoded_body.len() as i64,
                duration_ms: exchange.duration_ms,
                response_headers: headers_text(&exchange.response_headers),
                response_body,
                body_truncated: truncated,
                ..base
            };
            (result, Some(exchange))
        }
        Ok(Err(failure)) => (
            AuthzResult {
                status_code: 0,
                duration_ms: failure.duration_ms,
                error: Some(failure.message.clone()),
                note: format!("请求失败: {}", failure.message),
                ..base
            },
            None,
        ),
        Err(_) => (
            AuthzResult {
                status_code: 0,
                duration_ms: timeout.as_millis() as i64,
                error: Some(format!("请求超时（{}s 未收到响应）", timeout.as_secs())),
                note: format!("请求超时（{}s 未收到响应）", timeout.as_secs()),
                ..base
            },
            None,
        ),
    }
}

/// 从目标快照构建 request_data（replay 内核入参形态）。
fn snapshot_request_data(target: &AuthzTarget) -> Value {
    let mut data = json!({
        "method": target.method,
        "url": target.url,
        "headers": target.headers,
    });
    match String::from_utf8(target.body.clone()) {
        Ok(text) => {
            data["body"] = Value::String(text);
        }
        Err(_) => {
            data["body_base64"] = Value::String(STANDARD.encode(&target.body));
        }
    }
    data
}

/// 结果行基础字段（含请求快照）。
fn result_base(
    run_id: i64,
    seq: i64,
    session: &UserSession,
    payload_value: Option<String>,
    is_anonymous: bool,
    is_baseline: bool,
    request_data: &Value,
) -> AuthzResult {
    let headers_map: HashMap<String, String> =
        crate::replay::parse::parse_headers(request_data.get("headers"));
    let body = crate::replay::parse::replay_body_bytes(request_data).unwrap_or_default();
    let (request_body, truncated) = truncate_snapshot(&body);
    AuthzResult {
        id: 0,
        run_id,
        seq,
        session_id: if is_anonymous {
            None
        } else {
            Some(session.id.clone())
        },
        session_name: session.name.clone(),
        is_anonymous,
        is_baseline,
        payload_value,
        status_code: 0,
        response_len: 0,
        duration_ms: 0,
        judgment: JudgmentResult::Pending,
        similarity: None,
        matched_rule: None,
        note: String::new(),
        color: None,
        error: None,
        request_headers: headers_text(&headers_map),
        request_body,
        response_headers: String::new(),
        response_body: Vec::new(),
        body_truncated: truncated,
        created_at: String::new(),
    }
}

/// 按 ID 载荷组合判决；错误结果跳过判决保持 ERROR。
#[allow(clippy::too_many_arguments)]
pub(crate) fn judge_combo(
    result: &AuthzResult,
    baseline_status: i64,
    baseline_body: Option<&[u8]>,
    baseline_content_type: Option<&str>,
    threshold: f64,
    all_fields_empty: bool,
    active_rule: Option<&JudgmentRule>,
    default_rule: &JudgmentRule,
) -> JudgmentOutcome {
    if result.error.is_some() {
        return JudgmentOutcome {
            result: JudgmentResult::Error,
            color: None,
            note: result.note.clone(),
            similarity: -1.0,
            rule_name: None,
        };
    }
    judge(&JudgeInput {
        status_code: result.status_code,
        response_headers: &result.response_headers,
        response_body: &result.response_body,
        baseline_body,
        baseline_status,
        baseline_content_type,
        threshold,
        response_time_ms: result.duration_ms,
        all_fields_empty,
        active_rule,
        default_rule: Some(default_rule),
    })
}

/// 判决输出写回结果行。
pub(crate) fn apply_outcome(mut result: AuthzResult, outcome: JudgmentOutcome) -> AuthzResult {
    result.judgment = outcome.result;
    result.similarity = (outcome.similarity >= 0.0).then_some(outcome.similarity);
    result.note = outcome.note;
    result.color = outcome.color;
    result.matched_rule = outcome.rule_name;
    result
}

/// 查找会话配置快照中的会话。
pub(crate) fn find_session(inner: &AuthzInner, session_id: &str) -> Result<UserSession, String> {
    let config = inner.session.config();
    config
        .sessions
        .iter()
        .find(|session| session.id == session_id)
        .cloned()
        .ok_or_else(|| format!("会话不存在: {session_id}"))
}

/// 匿名合成会话：基线会话（否则首个选中会话）的字段全空，触发移除语义。
pub(crate) fn anonymous_session(
    inner: &AuthzInner,
    baseline_session_id: Option<&str>,
    first_session_id: Option<&str>,
) -> Result<UserSession, String> {
    let source_id = baseline_session_id.or(first_session_id);
    let mut session = match source_id {
        Some(id) => find_session(inner, id)?,
        None => UserSession::default(),
    };
    session.id = String::new();
    session.name = "匿名".to_string();
    session.fields = session
        .fields
        .into_iter()
        .map(|field| SessionField {
            value: String::new(),
            ..field
        })
        .collect();
    Ok(session)
}

/// HashMap 序列化为 "Name: value" 行文本。
fn headers_text(headers: &HashMap<String, String>) -> String {
    let mut lines: Vec<String> = headers
        .iter()
        .map(|(name, value)| format!("{name}: {value}"))
        .collect();
    lines.sort();
    lines.join("\n")
}

/// 从响应头文本提取 Content-Type。
pub(crate) fn extract_content_type(headers: &str) -> Option<&str> {
    for line in headers.lines() {
        let mut parts = line.splitn(2, ':');
        if parts
            .next()
            .is_some_and(|name| name.trim().eq_ignore_ascii_case("content-type"))
        {
            return parts.next().map(str::trim);
        }
    }
    None
}

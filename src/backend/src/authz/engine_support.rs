//! 引擎支撑：参数解析、组合规划、默认规则与工具函数（与 engine.rs 主流程分离）。

use serde_json::json;

use super::config::AuthzConfig;
use super::model::RunMode;
use super::payload::PayloadLocation;
use super::rule_model::{JudgmentRule, RuleCondition};
use super::AuthzStartParams;

/// 内置默认相似度规则组（SIMILARITY > 0.90），作为活跃规则未命中时的安全网。
pub(crate) fn default_similarity_rule() -> JudgmentRule {
    JudgmentRule {
        id: 0,
        name: "默认相似度规则组".to_string(),
        enabled: true,
        active: false,
        success_color: Some("#ff0000".to_string()),
        success_note: "相似度超过90%，疑似越权".to_string(),
        conditions: vec![RuleCondition {
            target: super::rule_model::RuleTarget::Similarity,
            method: super::rule_model::RuleMethod::GreaterThan,
            expression: "0.9".to_string(),
            ..Default::default()
        }],
        ..Default::default()
    }
}

pub(crate) fn now() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

pub(crate) fn parse_mode(mode: &str) -> Result<RunMode, String> {
    match mode {
        "vertical" => Ok(RunMode::Vertical),
        "idReplace" => Ok(RunMode::IdReplace),
        "horizontal" => Ok(RunMode::Horizontal),
        "auto" => Ok(RunMode::Auto),
        other => Err(format!("未知运行模式: {other}")),
    }
}

pub(crate) fn validate_payload(params: &AuthzStartParams, mode: RunMode) -> Result<(), String> {
    if mode != RunMode::IdReplace {
        return Ok(());
    }
    let payload = params
        .payload
        .as_ref()
        .ok_or_else(|| "ID 批量替换模式缺少载荷配置".to_string())?;
    if payload.values.is_empty() {
        return Err("ID 批量替换模式载荷值列表为空".to_string());
    }
    if PayloadLocation::from_str(&payload.location).is_none() {
        return Err(format!("未知载荷位置: {}", payload.location));
    }
    Ok(())
}

/// 组合总数：基线（0/1）+ 匿名（0/1）+ 会话数 × 载荷数。
pub(crate) fn count_total(params: &AuthzStartParams, mode: RunMode) -> i64 {
    let payloads = if mode == RunMode::IdReplace {
        params
            .payload
            .as_ref()
            .map_or(0, |payload| payload.values.len() as i64)
    } else {
        1
    };
    let baseline = i64::from(params.baseline_session_id.is_some());
    let anonymous = i64::from(params.include_anonymous);
    baseline + anonymous + params.session_ids.len() as i64 * payloads
}

/// 单个待执行组合。
#[derive(Clone)]
pub(crate) struct ComboPlan {
    pub seq: i64,
    pub session_id: Option<String>,
    pub payload_value: Option<String>,
    pub is_anonymous: bool,
}

/// 组合规划：phase1 = 基线会话（需先完成以建立基准）；phase2 = 匿名 + 会话×载荷。
pub(crate) fn plan_combos(
    params: &AuthzStartParams,
    mode: RunMode,
) -> (Vec<ComboPlan>, Vec<ComboPlan>) {
    let mut seq = 0i64;
    let mut phase1 = Vec::new();
    let mut phase2 = Vec::new();
    if let Some(session_id) = &params.baseline_session_id {
        seq += 1;
        phase1.push(ComboPlan {
            seq,
            session_id: Some(session_id.clone()),
            payload_value: None,
            is_anonymous: false,
        });
    }
    if params.include_anonymous {
        seq += 1;
        phase2.push(ComboPlan {
            seq,
            session_id: None,
            payload_value: None,
            is_anonymous: true,
        });
    }
    let payload_values: Vec<Option<String>> = if mode == RunMode::IdReplace {
        params
            .payload
            .as_ref()
            .map(|payload| payload.values.iter().cloned().map(Some).collect())
            .unwrap_or_default()
    } else {
        vec![None]
    };
    for session_id in &params.session_ids {
        for payload_value in &payload_values {
            seq += 1;
            phase2.push(ComboPlan {
                seq,
                session_id: Some(session_id.clone()),
                payload_value: payload_value.clone(),
                is_anonymous: false,
            });
        }
    }
    (phase1, phase2)
}

/// 运行参数快照（params JSON，持久化用）。
pub(crate) fn params_snapshot(params: &AuthzStartParams) -> String {
    serde_json::to_string(&json!({
        "sessionIds": params.session_ids,
        "baselineSessionId": params.baseline_session_id,
        "includeAnonymous": params.include_anonymous,
        "payload": params.payload,
        "threshold": params.threshold,
        "ruleId": params.rule_id,
    }))
    .unwrap_or_default()
}

/// 运行配置解析（引擎每次运行开始时读取）。
pub(crate) async fn load_config(
    inner: &super::AuthzInner,
    override_threshold: Option<f64>,
) -> Result<(AuthzConfig, f64), String> {
    let config = inner.db.authz_get_config().await?;
    let threshold = override_threshold.unwrap_or(config.threshold);
    Ok((config, threshold))
}

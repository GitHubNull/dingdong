//! 运行编排：写 run 记录 → 组合规划 → 基线先行 → 会话×载荷并发执行（重放配置生效）→ 入库。
//! 取消经共享令牌；实时模式逐组合入库并推送进度，批量模式缓冲到结束统一入库。

use std::sync::atomic::{AtomicBool, AtomicI64, Ordering};
use std::sync::Arc;

use serde_json::json;
use tokio::task::JoinSet;

use super::combo::{
    anonymous_session, apply_outcome, execute_combo, extract_content_type, find_session,
    judge_combo, PayloadSpec,
};
use super::config::AuthzConfig;
use super::dto::{AuthzFinishedEvent, AuthzProgressEvent};
use super::engine_support as support;
use super::model::{AuthzResult, AuthzRun, AuthzTarget, JudgmentResult, RunStatus};
use super::payload::PayloadLocation;
use super::rule_model::JudgmentRule;
use super::{AuthzInner, AuthzStartParams};
use crate::events;
use crate::session::UserSession;

/// 启动运行：校验参数 → 写 run → spawn 后台任务。返回 run id。
pub(crate) async fn start_run_task(
    inner: AuthzInner,
    params: AuthzStartParams,
) -> Result<i64, String> {
    let mode = support::parse_mode(&params.mode)?;
    let target = inner
        .db
        .authz_get_target(params.target_id)
        .await?
        .ok_or_else(|| "目标不存在".to_string())?;
    support::validate_payload(&params, mode)?;
    if params.session_ids.is_empty() && !params.include_anonymous {
        return Err("至少选择一个测试角色或启用匿名测试".to_string());
    }
    let run = AuthzRun {
        id: 0,
        project_id: 1,
        target_id: params.target_id,
        mode,
        status: RunStatus::Running,
        params: support::params_snapshot(&params),
        total_count: support::count_total(&params, mode),
        completed_count: 0,
        escalated_count: 0,
        started_at: Some(support::now()),
        finished_at: None,
        created_at: String::new(),
    };
    let run_id = inner.db.authz_create_run(run).await?;
    let cancel = Arc::new(AtomicBool::new(false));
    inner
        .cancel_flags
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .insert(run_id, Arc::clone(&cancel));
    tokio::spawn(execute_run(inner, run_id, target, params, cancel));
    Ok(run_id)
}

/// 后台执行主流程。
async fn execute_run(
    inner: AuthzInner,
    run_id: i64,
    target: AuthzTarget,
    params: AuthzStartParams,
    cancel: Arc<AtomicBool>,
) {
    let outcome = run_matrix(&inner, run_id, &target, &params, &cancel).await;
    inner
        .cancel_flags
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .remove(&run_id);
    let (status, completed, escalated, total) = match outcome {
        Ok(data) => data,
        Err(error) => {
            tracing::warn!(%error, run_id, "权限测试运行失败");
            (RunStatus::Error, 0, 0, 0)
        }
    };
    let _ = inner
        .db
        .authz_update_run(run_id, status, completed, escalated, Some(support::now()))
        .await;
    (inner.emit)(
        events::AUTHZ_FINISHED,
        json!(AuthzFinishedEvent {
            run_id,
            status: status.as_str().to_string(),
            completed,
            total,
            escalated,
        }),
    );
}

/// 基线快照（阶段 1 完成后供阶段 2 判决使用）。
#[derive(Clone)]
struct Baseline {
    status: i64,
    body: Option<Arc<[u8]>>,
    content_type: Option<String>,
}

/// 矩阵执行：返回 (最终状态, 完成数, 越权数, 总数)。
async fn run_matrix(
    inner: &AuthzInner,
    run_id: i64,
    target: &AuthzTarget,
    params: &AuthzStartParams,
    cancel: &Arc<AtomicBool>,
) -> Result<(RunStatus, i64, i64, i64), String> {
    let (config, threshold) = support::load_config(inner, params.threshold).await?;
    let rules = inner.db.authz_list_rules().await?;
    let active_rule = match params.rule_id {
        Some(id) => rules.iter().find(|rule| rule.id == id),
        None => rules.iter().find(|rule| rule.active),
    };
    let default_rule = support::default_similarity_rule();
    let mode = support::parse_mode(&params.mode)?;
    let total = support::count_total(params, mode);
    let payload_spec: Option<PayloadSpec> = params.payload.as_ref().and_then(|payload| {
        PayloadLocation::from_str(&payload.location).map(|location| (location, payload.key.clone()))
    });
    let (phase1, phase2) = support::plan_combos(params, mode);

    let completed = Arc::new(AtomicI64::new(0));
    let escalated = Arc::new(AtomicI64::new(0));
    let mut buffered: Vec<AuthzResult> = Vec::new();

    // 基线：优先持久化快照，否则执行基线会话（阶段 1 串行）
    let mut baseline = Baseline {
        status: target.baseline_status.unwrap_or(-1),
        body: target.baseline_body.clone().map(|body| body.into()),
        content_type: target
            .baseline_headers
            .as_deref()
            .and_then(extract_content_type)
            .map(str::to_string),
    };
    for plan in &phase1 {
        if cancel.load(Ordering::Relaxed) {
            return Ok((
                RunStatus::Cancelled,
                completed.load(Ordering::Relaxed),
                escalated.load(Ordering::Relaxed),
                total,
            ));
        }
        let session = find_session(inner, plan.session_id.as_deref().unwrap_or_default())?;
        let (result, exchange) = execute_combo(
            inner, run_id, plan.seq, target, &session, None, None, false, true, &config,
        )
        .await;
        if let Some(exchange) = exchange {
            baseline.status = exchange.status_code;
            baseline.body = Some(exchange.decoded_body.clone().into());
            baseline.content_type = exchange
                .response_headers
                .iter()
                .find(|(name, _)| name.eq_ignore_ascii_case("content-type"))
                .map(|(_, value)| value.clone());
        }
        record(
            inner,
            run_id,
            result,
            total,
            &completed,
            &escalated,
            &config,
            &mut buffered,
        )
        .await;
    }

    // 阶段 2：匿名 + 会话×载荷，按 max_concurrent 并发
    let max_concurrent = config.max_concurrent.clamp(1, 10) as usize;
    let mut tasks: JoinSet<AuthzResult> = JoinSet::new();
    let mut iter = phase2.into_iter().enumerate().peekable();
    let mut cancelled = false;
    while iter.peek().is_some() || !tasks.is_empty() {
        while tasks.len() < max_concurrent && !cancelled {
            let Some((index, plan)) = iter.next() else {
                break;
            };
            if cancel.load(Ordering::Relaxed) {
                cancelled = true;
                break;
            }
            let combo = match resolve_combo(inner, &plan, params) {
                Ok(combo) => combo,
                Err(error) => {
                    let result = AuthzResult {
                        run_id,
                        seq: plan.seq,
                        error: Some(error.clone()),
                        note: error,
                        ..Default::default()
                    };
                    record(
                        inner,
                        run_id,
                        result,
                        total,
                        &completed,
                        &escalated,
                        &config,
                        &mut buffered,
                    )
                    .await;
                    continue;
                }
            };
            let baseline_task = baseline.clone();
            let inner_task = inner.clone();
            let target_task = target.clone();
            let spec_task = payload_spec.clone();
            let rule_task: Option<JudgmentRule> = active_rule.cloned();
            let default_task = default_rule.clone();
            let config_task = config.clone();
            // 重放间隔延迟：首个组合不等待（对标参考 i>0 才 sleep）
            let delay = if index == 0 && phase1.is_empty() {
                0
            } else {
                config.replay_delay_ms.max(0) as u64
            };
            tasks.spawn(async move {
                if delay > 0 {
                    tokio::time::sleep(std::time::Duration::from_millis(delay)).await;
                }
                let (result, _) = execute_combo(
                    &inner_task,
                    run_id,
                    combo.1.seq,
                    &target_task,
                    &combo.0,
                    combo.1.payload_value.clone(),
                    spec_task.as_ref(),
                    combo.1.is_anonymous,
                    false,
                    &config_task,
                )
                .await;
                let outcome = judge_combo(
                    &result,
                    baseline_task.status,
                    baseline_task.body.as_deref(),
                    baseline_task.content_type.as_deref(),
                    threshold,
                    combo.2,
                    rule_task.as_ref(),
                    &default_task,
                );
                apply_outcome(result, outcome)
            });
        }
        let Some(joined) = tasks.join_next().await else {
            break;
        };
        let result = joined.unwrap_or_else(|error| AuthzResult {
            run_id,
            error: Some(format!("组合任务失败: {error}")),
            note: format!("组合任务失败: {error}"),
            ..Default::default()
        });
        record(
            inner,
            run_id,
            result,
            total,
            &completed,
            &escalated,
            &config,
            &mut buffered,
        )
        .await;
    }

    // 批量模式：结束后统一入库
    if !config.realtime_mode {
        for result in buffered.drain(..) {
            let _ = inner.db.authz_insert_result(result).await;
        }
    }
    let status = if cancelled {
        RunStatus::Cancelled
    } else {
        RunStatus::Finished
    };
    Ok((
        status,
        completed.load(Ordering::Relaxed),
        escalated.load(Ordering::Relaxed),
        total,
    ))
}

/// 解析组合所需会话与全空标记：返回 (会话, plan, all_fields_empty)。
fn resolve_combo(
    inner: &AuthzInner,
    plan: &support::ComboPlan,
    params: &AuthzStartParams,
) -> Result<(UserSession, support::ComboPlan, bool), String> {
    let session = if plan.is_anonymous {
        anonymous_session(
            inner,
            params.baseline_session_id.as_deref(),
            params.session_ids.first().map(String::as_str),
        )?
    } else {
        find_session(inner, plan.session_id.as_deref().unwrap_or_default())?
    };
    let all_empty = session.fields.iter().all(|field| field.value.is_empty());
    Ok((session, plan.clone(), all_empty))
}

/// 记录单条结果：计数、进度事件、实时入库或批量缓冲。
#[allow(clippy::too_many_arguments)]
async fn record(
    inner: &AuthzInner,
    run_id: i64,
    result: AuthzResult,
    total: i64,
    completed: &Arc<AtomicI64>,
    escalated: &Arc<AtomicI64>,
    config: &AuthzConfig,
    buffered: &mut Vec<AuthzResult>,
) {
    if result.judgment == JudgmentResult::Escalated {
        escalated.fetch_add(1, Ordering::Relaxed);
    }
    let done = completed.fetch_add(1, Ordering::Relaxed) + 1;
    emit_progress(
        inner,
        run_id,
        done,
        total,
        escalated.load(Ordering::Relaxed),
    );
    if config.realtime_mode {
        let _ = inner.db.authz_insert_result(result).await;
    } else {
        buffered.push(result);
    }
}

/// 进度事件。
fn emit_progress(inner: &AuthzInner, run_id: i64, completed: i64, total: i64, escalated: i64) {
    (inner.emit)(
        events::AUTHZ_PROGRESS,
        json!(AuthzProgressEvent {
            run_id,
            completed,
            total,
            escalated,
        }),
    );
}

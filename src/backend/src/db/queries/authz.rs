//! 权限测试查询：列表不选 body，详情才查 body（遵循现有惯例）。

use rusqlite::{params, Connection};

use crate::authz::config::AuthzConfig;
use crate::authz::model::{
    AuthzResult, AuthzResultListRow, AuthzRun, AuthzTarget, JudgmentResult, RunMode, RunStatus,
};
use crate::authz::rule_model::{
    ConditionOperator, JudgmentRule, RuleCondition, RuleMethod, RuleTarget,
};

fn map_target(row: &rusqlite::Row) -> rusqlite::Result<AuthzTarget> {
    Ok(AuthzTarget {
        id: row.get(0)?,
        project_id: row.get(1)?,
        name: row.get(2)?,
        method: row.get(3)?,
        url: row.get(4)?,
        headers: row.get(5)?,
        body: row.get(6)?,
        content_type: row.get(7)?,
        baseline_status: row.get(8)?,
        baseline_headers: row.get(9)?,
        baseline_body: row.get(10)?,
        api: row.get(11)?,
        dedup_key: row.get(12)?,
        created_at: row.get(13)?,
        updated_at: row.get(14)?,
    })
}

const TARGET_COLUMNS: &str = "id, project_id, name, method, url, headers, body, content_type,
     baseline_status, baseline_headers, baseline_body, api, dedup_key, created_at, updated_at";

pub fn list_targets(connection: &Connection) -> Result<Vec<AuthzTarget>, String> {
    let mut statement = connection
        .prepare(&format!(
            "SELECT {TARGET_COLUMNS} FROM authz_targets ORDER BY id DESC"
        ))
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([], map_target)
        .map_err(|error| error.to_string())?;
    collect_rows(rows)
}

pub fn get_target(connection: &Connection, id: i64) -> Result<Option<AuthzTarget>, String> {
    let mut statement = connection
        .prepare(&format!(
            "SELECT {TARGET_COLUMNS} FROM authz_targets WHERE id = ?1"
        ))
        .map_err(|error| error.to_string())?;
    let mut rows = statement
        .query_map(params![id], map_target)
        .map_err(|error| error.to_string())?;
    match rows.next() {
        Some(row) => Ok(Some(row.map_err(|error| error.to_string())?)),
        None => Ok(None),
    }
}

fn map_rule(row: &rusqlite::Row) -> rusqlite::Result<JudgmentRule> {
    Ok(JudgmentRule {
        id: row.get(0)?,
        name: row.get(1)?,
        enabled: row.get(2)?,
        active: row.get(3)?,
        persistent: row.get(4)?,
        success_color: row.get(5)?,
        success_note: row.get(6)?,
        failure_color: row.get(7)?,
        failure_note: row.get(8)?,
        remark: row.get(9)?,
        conditions: Vec::new(),
        created_at: row.get(10)?,
    })
}

/// 规则组列表（含条件组装，按 sort_order 排序）。
pub fn list_rules(connection: &Connection) -> Result<Vec<JudgmentRule>, String> {
    let mut statement = connection
        .prepare(
            "SELECT id, name, enabled, active, persistent, success_color, success_note,
                    failure_color, failure_note, remark, created_at
             FROM authz_rules ORDER BY id",
        )
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([], map_rule)
        .map_err(|error| error.to_string())?;
    let mut rules: Vec<JudgmentRule> = collect_rows(rows)?;
    let mut condition_statement = connection
        .prepare(
            "SELECT id, target, method, expression, negate, operator, enabled, sort_order
             FROM authz_rule_conditions WHERE rule_id = ?1 ORDER BY sort_order, id",
        )
        .map_err(|error| error.to_string())?;
    for rule in &mut rules {
        let condition_rows = condition_statement
            .query_map(params![rule.id], |row| {
                Ok(RuleCondition {
                    id: row.get(0)?,
                    target: RuleTarget::from_db(&row.get::<_, String>(1)?),
                    method: RuleMethod::from_db(&row.get::<_, String>(2)?),
                    expression: row.get(3)?,
                    negate: row.get(4)?,
                    operator: ConditionOperator::from_db(&row.get::<_, String>(5)?),
                    enabled: row.get(6)?,
                    sort_order: row.get(7)?,
                })
            })
            .map_err(|error| error.to_string())?;
        rule.conditions = collect_rows(condition_rows)?;
    }
    Ok(rules)
}

pub fn get_config(connection: &Connection) -> Result<AuthzConfig, String> {
    connection
        .query_row(
            "SELECT threshold, realtime_mode, request_timeout_secs, max_concurrent,
                    retry_count, retry_delay_ms, replay_delay_ms,
                    auto_test_enabled, use_target_scope
             FROM authz_config WHERE id = 1",
            [],
            |row| {
                Ok(AuthzConfig {
                    threshold: row.get(0)?,
                    realtime_mode: row.get(1)?,
                    request_timeout_secs: row.get(2)?,
                    max_concurrent: row.get(3)?,
                    retry_count: row.get(4)?,
                    retry_delay_ms: row.get(5)?,
                    replay_delay_ms: row.get(6)?,
                    auto_test_enabled: row.get(7)?,
                    use_target_scope: row.get(8)?,
                })
            },
        )
        .map_err(|error| format!("failed to read authz config: {error}"))
}

fn map_run(row: &rusqlite::Row) -> rusqlite::Result<AuthzRun> {
    Ok(AuthzRun {
        id: row.get(0)?,
        project_id: row.get(1)?,
        target_id: row.get(2)?,
        mode: RunMode::from_db(&row.get::<_, String>(3)?),
        status: RunStatus::from_db(&row.get::<_, String>(4)?),
        params: row.get(5)?,
        total_count: row.get(6)?,
        completed_count: row.get(7)?,
        escalated_count: row.get(8)?,
        started_at: row.get(9)?,
        finished_at: row.get(10)?,
        created_at: row.get(11)?,
    })
}

const RUN_COLUMNS: &str = "id, project_id, target_id, mode, status, params, total_count,
     completed_count, escalated_count, started_at, finished_at, created_at";

pub fn list_runs(connection: &Connection, limit: i64) -> Result<Vec<AuthzRun>, String> {
    let mut statement = connection
        .prepare(&format!(
            "SELECT {RUN_COLUMNS} FROM authz_runs ORDER BY id DESC LIMIT ?1"
        ))
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(params![limit], map_run)
        .map_err(|error| error.to_string())?;
    collect_rows(rows)
}

fn map_result(include_body: bool) -> impl Fn(&rusqlite::Row) -> rusqlite::Result<AuthzResult> {
    move |row| {
        Ok(AuthzResult {
            id: row.get(0)?,
            run_id: row.get(1)?,
            seq: row.get(2)?,
            session_id: row.get(3)?,
            session_name: row.get(4)?,
            is_anonymous: row.get(5)?,
            is_baseline: row.get(6)?,
            payload_value: row.get(7)?,
            status_code: row.get(8)?,
            response_len: row.get(9)?,
            duration_ms: row.get(10)?,
            judgment: JudgmentResult::from_db(&row.get::<_, String>(11)?),
            similarity: row.get(12)?,
            matched_rule: row.get(13)?,
            note: row.get(14)?,
            color: row.get(15)?,
            error: row.get(16)?,
            request_headers: row.get(17)?,
            request_body: if include_body {
                row.get(18)?
            } else {
                Vec::new()
            },
            response_headers: row.get(19)?,
            response_body: if include_body {
                row.get(20)?
            } else {
                Vec::new()
            },
            body_truncated: row.get(21)?,
            created_at: row.get(22)?,
        })
    }
}

const RESULT_COLUMNS: &str = "id, run_id, seq, session_id, session_name, is_anonymous, is_baseline,
     payload_value, status_code, response_len, duration_ms, judgment, similarity,
     matched_rule, note, color, error, request_headers, request_body,
     response_headers, response_body, body_truncated, created_at";

/// 结果列表：不读 body。
pub fn list_results(connection: &Connection, run_id: i64) -> Result<Vec<AuthzResult>, String> {
    let mut statement = connection
        .prepare(&format!(
            "SELECT {RESULT_COLUMNS} FROM authz_results WHERE run_id = ?1 ORDER BY seq, id"
        ))
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(params![run_id], map_result(false))
        .map_err(|error| error.to_string())?;
    collect_rows(rows)
}

/// 跨运行扁平结果列表：JOIN 目标摘要，按结果 id 倒序；可选按目标过滤。不读 body。
pub fn list_all_results(
    connection: &Connection,
    target_id: Option<i64>,
    limit: i64,
) -> Result<Vec<AuthzResultListRow>, String> {
    let mut statement = connection
        .prepare(
            "SELECT r.id, r.run_id, r.seq, r.session_id, r.session_name, r.is_anonymous,
                    r.is_baseline, r.payload_value, r.status_code, r.response_len,
                    r.duration_ms, r.judgment, r.similarity, r.matched_rule, r.note,
                    r.color, r.error, r.request_headers, r.response_headers,
                    r.body_truncated, r.created_at,
                    t.id, t.method, t.url, t.api
             FROM authz_results r
             JOIN authz_runs ru ON r.run_id = ru.id
             JOIN authz_targets t ON ru.target_id = t.id
             WHERE (?1 IS NULL OR ru.target_id = ?1)
             ORDER BY r.id DESC LIMIT ?2",
        )
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(params![target_id, limit], |row| {
            Ok(AuthzResultListRow {
                result: AuthzResult {
                    id: row.get(0)?,
                    run_id: row.get(1)?,
                    seq: row.get(2)?,
                    session_id: row.get(3)?,
                    session_name: row.get(4)?,
                    is_anonymous: row.get(5)?,
                    is_baseline: row.get(6)?,
                    payload_value: row.get(7)?,
                    status_code: row.get(8)?,
                    response_len: row.get(9)?,
                    duration_ms: row.get(10)?,
                    judgment: JudgmentResult::from_db(&row.get::<_, String>(11)?),
                    similarity: row.get(12)?,
                    matched_rule: row.get(13)?,
                    note: row.get(14)?,
                    color: row.get(15)?,
                    error: row.get(16)?,
                    request_headers: row.get(17)?,
                    request_body: Vec::new(),
                    response_headers: row.get(18)?,
                    response_body: Vec::new(),
                    body_truncated: row.get(19)?,
                    created_at: row.get(20)?,
                },
                target_id: row.get(21)?,
                method: row.get(22)?,
                url: row.get(23)?,
                api: row.get(24)?,
            })
        })
        .map_err(|error| error.to_string())?;
    collect_rows(rows)
}

/// 结果所属目标的方法与 URL（结果快照仅存 header 行，请求行由目标还原）。
pub fn result_target_info(
    connection: &Connection,
    result_id: i64,
) -> Result<Option<(String, String)>, String> {
    connection
        .query_row(
            "SELECT t.method, t.url FROM authz_results r
             JOIN authz_runs ru ON r.run_id = ru.id
             JOIN authz_targets t ON ru.target_id = t.id
             WHERE r.id = ?1",
            params![result_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map(Some)
        .or_else(|error| match error {
            rusqlite::Error::QueryReturnedNoRows => Ok(None),
            other => Err(other.to_string()),
        })
}

/// 结果详情：读 body。
pub fn get_result_detail(connection: &Connection, id: i64) -> Result<Option<AuthzResult>, String> {
    let mut statement = connection
        .prepare(&format!(
            "SELECT {RESULT_COLUMNS} FROM authz_results WHERE id = ?1"
        ))
        .map_err(|error| error.to_string())?;
    let mut rows = statement
        .query_map(params![id], map_result(true))
        .map_err(|error| error.to_string())?;
    match rows.next() {
        Some(row) => Ok(Some(row.map_err(|error| error.to_string())?)),
        None => Ok(None),
    }
}

fn collect_rows<T>(
    rows: rusqlite::MappedRows<'_, impl FnMut(&rusqlite::Row) -> rusqlite::Result<T>>,
) -> Result<Vec<T>, String> {
    let mut output = Vec::new();
    for row in rows {
        output.push(row.map_err(|error| error.to_string())?);
    }
    Ok(output)
}

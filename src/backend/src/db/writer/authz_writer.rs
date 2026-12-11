//! 权限测试写入：目标/规则/配置/运行/结果，全部走单写线程连接。

use chrono::Utc;
use rusqlite::{params, Connection};

use crate::authz::model::{AuthzResult, AuthzRun, AuthzTarget};
use crate::authz::rule_model::JudgmentRule;

/// 目标 upsert：id=0 插入，否则更新并保留 created_at。
pub fn save_target(connection: &Connection, target: &AuthzTarget) -> Result<i64, String> {
    if target.id == 0 {
        connection
            .execute(
                "INSERT INTO authz_targets
                 (project_id, name, method, url, headers, body, content_type,
                  baseline_status, baseline_headers, baseline_body, api, dedup_key)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
                params![
                    target.project_id,
                    target.name,
                    target.method,
                    target.url,
                    target.headers,
                    target.body,
                    target.content_type,
                    target.baseline_status,
                    target.baseline_headers,
                    target.baseline_body,
                    target.api,
                    target.dedup_key,
                ],
            )
            .map_err(|error| format!("failed to insert authz target: {error}"))?;
        Ok(connection.last_insert_rowid())
    } else {
        connection
            .execute(
                "UPDATE authz_targets SET
                 name = ?2, method = ?3, url = ?4, headers = ?5, body = ?6,
                 content_type = ?7, baseline_status = ?8, baseline_headers = ?9,
                 baseline_body = ?10, api = ?11, dedup_key = ?12,
                 updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?1",
                params![
                    target.id,
                    target.name,
                    target.method,
                    target.url,
                    target.headers,
                    target.body,
                    target.content_type,
                    target.baseline_status,
                    target.baseline_headers,
                    target.baseline_body,
                    target.api,
                    target.dedup_key,
                ],
            )
            .map_err(|error| format!("failed to update authz target: {error}"))?;
        Ok(target.id)
    }
}

pub fn delete_target(connection: &Connection, id: i64) -> Result<(), String> {
    connection
        .execute("DELETE FROM authz_targets WHERE id = ?1", params![id])
        .map(|_| ())
        .map_err(|error| format!("failed to delete authz target: {error}"))
}

/// 规则组 upsert：条件整组替换；active=true 时同事务清除其他组 active。
pub fn save_rule(connection: &Connection, rule: &JudgmentRule) -> Result<i64, String> {
    let id = if rule.id == 0 {
        connection
            .execute(
                "INSERT INTO authz_rules
                 (project_id, name, enabled, active, persistent, success_color, success_note,
                  failure_color, failure_note, remark)
                 VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    rule.name,
                    rule.enabled,
                    rule.active,
                    rule.persistent,
                    rule.success_color,
                    rule.success_note,
                    rule.failure_color,
                    rule.failure_note,
                    rule.remark,
                ],
            )
            .map_err(|error| format!("failed to insert authz rule: {error}"))?;
        connection.last_insert_rowid()
    } else {
        connection
            .execute(
                "UPDATE authz_rules SET
                 name = ?2, enabled = ?3, active = ?4, persistent = ?5, success_color = ?6,
                 success_note = ?7, failure_color = ?8, failure_note = ?9,
                 remark = ?10, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?1",
                params![
                    rule.id,
                    rule.name,
                    rule.enabled,
                    rule.active,
                    rule.persistent,
                    rule.success_color,
                    rule.success_note,
                    rule.failure_color,
                    rule.failure_note,
                    rule.remark,
                ],
            )
            .map_err(|error| format!("failed to update authz rule: {error}"))?;
        connection
            .execute(
                "DELETE FROM authz_rule_conditions WHERE rule_id = ?1",
                params![rule.id],
            )
            .map_err(|error| format!("failed to clear authz rule conditions: {error}"))?;
        rule.id
    };
    // active 全局唯一：单写线程内先清后置，天然原子
    if rule.active {
        connection
            .execute(
                "UPDATE authz_rules SET active = 0 WHERE id != ?1 AND active = 1",
                params![id],
            )
            .map_err(|error| format!("failed to demote other active authz rules: {error}"))?;
    }
    for (index, condition) in rule.conditions.iter().enumerate() {
        connection
            .execute(
                "INSERT INTO authz_rule_conditions
                 (rule_id, target, method, expression, negate, operator, enabled, sort_order)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    id,
                    condition.target.as_str(),
                    condition.method.as_str(),
                    condition.expression,
                    condition.negate,
                    condition.operator.as_str(),
                    condition.enabled,
                    condition.sort_order.max(index as i64),
                ],
            )
            .map_err(|error| format!("failed to insert authz rule condition: {error}"))?;
    }
    Ok(id)
}

pub fn delete_rule(connection: &Connection, id: i64) -> Result<(), String> {
    connection
        .execute("DELETE FROM authz_rules WHERE id = ?1", params![id])
        .map(|_| ())
        .map_err(|error| format!("failed to delete authz rule: {error}"))
}

/// 创建运行记录（status=running），返回 run id。
pub fn create_run(connection: &Connection, run: &AuthzRun) -> Result<i64, String> {
    connection
        .execute(
            "INSERT INTO authz_runs
             (project_id, target_id, mode, status, params, total_count, started_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                run.project_id,
                run.target_id,
                run.mode.as_str(),
                run.status.as_str(),
                run.params,
                run.total_count,
                run.started_at,
            ],
        )
        .map_err(|error| format!("failed to insert authz run: {error}"))?;
    Ok(connection.last_insert_rowid())
}

/// 更新运行状态与计数。
pub fn update_run(
    connection: &Connection,
    id: i64,
    status: &str,
    completed: i64,
    escalated: i64,
    finished_at: Option<&str>,
) -> Result<(), String> {
    connection
        .execute(
            "UPDATE authz_runs SET
             status = ?2, completed_count = ?3, escalated_count = ?4,
             finished_at = ?5, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?1",
            params![id, status, completed, escalated, finished_at],
        )
        .map(|_| ())
        .map_err(|error| format!("failed to update authz run: {error}"))
}

pub fn delete_run(connection: &Connection, id: i64) -> Result<(), String> {
    connection
        .execute("DELETE FROM authz_runs WHERE id = ?1", params![id])
        .map(|_| ())
        .map_err(|error| format!("failed to delete authz run: {error}"))
}

/// 清空全部运行与结果（单写线程内顺序执行，天然原子）。
pub fn clear_runs(connection: &Connection) -> Result<(), String> {
    connection
        .execute("DELETE FROM authz_results", [])
        .map_err(|error| format!("failed to clear authz results: {error}"))?;
    connection
        .execute("DELETE FROM authz_runs", [])
        .map_err(|error| format!("failed to clear authz runs: {error}"))?;
    Ok(())
}

/// 插入结果行，返回结果 id。
pub fn insert_result(connection: &Connection, result: &AuthzResult) -> Result<i64, String> {
    // 保持与 DEFAULT CURRENT_TIMESTAMP 一致的 UTC 语义，但补足毫秒精度供越权记录表展示
    let created_at = if result.created_at.is_empty() {
        Utc::now().format("%Y-%m-%d %H:%M:%S%.3f").to_string()
    } else {
        result.created_at.clone()
    };
    connection
        .execute(
            "INSERT INTO authz_results
             (run_id, seq, session_id, session_name, is_anonymous, is_baseline,
              payload_value, status_code, response_len, duration_ms, judgment,
              similarity, matched_rule, note, color, error, request_headers,
              request_body, response_headers, response_body, body_truncated, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14,
                     ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22)",
            params![
                result.run_id,
                result.seq,
                result.session_id,
                result.session_name,
                result.is_anonymous,
                result.is_baseline,
                result.payload_value,
                result.status_code,
                result.response_len,
                result.duration_ms,
                result.judgment.as_str(),
                result.similarity,
                result.matched_rule,
                result.note,
                result.color,
                result.error,
                result.request_headers,
                result.request_body,
                result.response_headers,
                result.response_body,
                result.body_truncated,
                created_at,
            ],
        )
        .map_err(|error| format!("failed to insert authz result: {error}"))?;
    Ok(connection.last_insert_rowid())
}

//! 权限测试扩展写入：Scope / 去重配置 / API 提取规则 / 测试信息，走单写线程连接。

use rusqlite::{params, Connection};

use crate::authz::api_rule::ApiRule;
use crate::authz::config::{AuthzConfig, AuthzTestInfo};
use crate::authz::dedup::DedupConfig;
use crate::authz::scope::AuthzScopeEntry;

// ---------- 配置（整份 upsert） ----------

pub fn save_config(connection: &Connection, config: &AuthzConfig) -> Result<(), String> {
    connection
        .execute(
            "UPDATE authz_config SET
             threshold = ?1, realtime_mode = ?2, request_timeout_secs = ?3,
             max_concurrent = ?4, retry_count = ?5, retry_delay_ms = ?6,
             replay_delay_ms = ?7, auto_test_enabled = ?8, use_target_scope = ?9
             WHERE id = 1",
            params![
                config.threshold,
                config.realtime_mode,
                config.request_timeout_secs,
                config.max_concurrent,
                config.retry_count,
                config.retry_delay_ms,
                config.replay_delay_ms,
                config.auto_test_enabled,
                config.use_target_scope,
            ],
        )
        .map(|_| ())
        .map_err(|error| format!("failed to save authz config: {error}"))
}

// ---------- Scope ----------

pub fn save_scope_entry(connection: &Connection, entry: &AuthzScopeEntry) -> Result<i64, String> {
    if entry.id == 0 {
        connection
            .execute(
                "INSERT INTO authz_scope_entries (project_id, name, url_pattern, enabled, description)
                 VALUES (1, ?1, ?2, ?3, ?4)",
                params![entry.name, entry.url_pattern, entry.enabled, entry.description],
            )
            .map_err(|error| format!("failed to insert authz scope entry: {error}"))?;
        Ok(connection.last_insert_rowid())
    } else {
        connection
            .execute(
                "UPDATE authz_scope_entries SET name = ?2, url_pattern = ?3,
                 enabled = ?4, description = ?5 WHERE id = ?1",
                params![
                    entry.id,
                    entry.name,
                    entry.url_pattern,
                    entry.enabled,
                    entry.description
                ],
            )
            .map_err(|error| format!("failed to update authz scope entry: {error}"))?;
        Ok(entry.id)
    }
}

pub fn delete_scope_entry(connection: &Connection, id: i64) -> Result<(), String> {
    connection
        .execute("DELETE FROM authz_scope_entries WHERE id = ?1", params![id])
        .map(|_| ())
        .map_err(|error| format!("failed to delete authz scope entry: {error}"))
}

// ---------- 去重配置 ----------

pub fn save_dedup_config(connection: &Connection, config: &DedupConfig) -> Result<i64, String> {
    if config.id == 0 {
        connection
            .execute(
                "INSERT INTO authz_dedup_configs
                 (project_id, strategy, expression, keep_policy, priority, enabled, storage)
                 VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6)",
                params![
                    config.strategy,
                    config.expression,
                    config.keep_policy,
                    config.priority,
                    config.enabled,
                    config.storage,
                ],
            )
            .map_err(|error| format!("failed to insert authz dedup config: {error}"))?;
        Ok(connection.last_insert_rowid())
    } else {
        connection
            .execute(
                "UPDATE authz_dedup_configs SET strategy = ?2, expression = ?3,
                 keep_policy = ?4, priority = ?5, enabled = ?6, storage = ?7
                 WHERE id = ?1",
                params![
                    config.id,
                    config.strategy,
                    config.expression,
                    config.keep_policy,
                    config.priority,
                    config.enabled,
                    config.storage,
                ],
            )
            .map_err(|error| format!("failed to update authz dedup config: {error}"))?;
        Ok(config.id)
    }
}

pub fn delete_dedup_config(connection: &Connection, id: i64) -> Result<(), String> {
    connection
        .execute("DELETE FROM authz_dedup_configs WHERE id = ?1", params![id])
        .map(|_| ())
        .map_err(|error| format!("failed to delete authz dedup config: {error}"))
}

pub fn clear_dedup_configs(connection: &Connection) -> Result<(), String> {
    connection
        .execute("DELETE FROM authz_dedup_configs", [])
        .map(|_| ())
        .map_err(|error| format!("failed to clear authz dedup configs: {error}"))
}

// ---------- API 提取规则 ----------

pub fn save_api_rule(connection: &Connection, rule: &ApiRule) -> Result<i64, String> {
    if rule.id <= 0 {
        connection
            .execute(
                "INSERT INTO api_extraction_rules
                 (project_id, name, source, method, expression, enabled, priority, remark, global)
                 VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    rule.name,
                    rule.source,
                    rule.method,
                    rule.expression,
                    rule.enabled,
                    rule.priority,
                    rule.remark,
                    rule.global,
                ],
            )
            .map_err(|error| format!("failed to insert api extraction rule: {error}"))?;
        Ok(connection.last_insert_rowid())
    } else {
        connection
            .execute(
                "UPDATE api_extraction_rules SET name = ?2, source = ?3, method = ?4,
                 expression = ?5, enabled = ?6, priority = ?7, remark = ?8, global = ?9
                 WHERE id = ?1",
                params![
                    rule.id,
                    rule.name,
                    rule.source,
                    rule.method,
                    rule.expression,
                    rule.enabled,
                    rule.priority,
                    rule.remark,
                    rule.global,
                ],
            )
            .map_err(|error| format!("failed to update api extraction rule: {error}"))?;
        Ok(rule.id)
    }
}

pub fn delete_api_rule(connection: &Connection, id: i64) -> Result<(), String> {
    connection
        .execute(
            "DELETE FROM api_extraction_rules WHERE id = ?1",
            params![id],
        )
        .map(|_| ())
        .map_err(|error| format!("failed to delete api extraction rule: {error}"))
}

pub fn clear_api_rules(connection: &Connection) -> Result<(), String> {
    connection
        .execute("DELETE FROM api_extraction_rules", [])
        .map(|_| ())
        .map_err(|error| format!("failed to clear api extraction rules: {error}"))
}

/// 重新提取回写目标 API 标识。
pub fn update_target_api(connection: &Connection, id: i64, api: &str) -> Result<(), String> {
    connection
        .execute(
            "UPDATE authz_targets SET api = ?2, updated_at = CURRENT_TIMESTAMP WHERE id = ?1",
            params![id, api],
        )
        .map(|_| ())
        .map_err(|error| format!("failed to update authz target api: {error}"))
}

// ---------- 测试信息 ----------

pub fn save_test_info(connection: &Connection, info: &AuthzTestInfo) -> Result<(), String> {
    let screenshots = serde_json::to_string(&info.screenshots).unwrap_or_else(|_| "[]".to_string());
    connection
        .execute(
            "INSERT INTO authz_test_info
             (id, project_id, target_name, target_entry, time_range, tester,
              report_title, use_default_title, report_subtitle, screenshots)
             VALUES (1, 1, ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(id) DO UPDATE SET
              target_name = ?1, target_entry = ?2, time_range = ?3, tester = ?4,
              report_title = ?5, use_default_title = ?6, report_subtitle = ?7,
              screenshots = ?8, updated_at = CURRENT_TIMESTAMP",
            params![
                info.target_name,
                info.target_entry,
                info.time_range,
                info.tester,
                info.report_title,
                info.use_default_title,
                info.report_subtitle,
                screenshots,
            ],
        )
        .map(|_| ())
        .map_err(|error| format!("failed to save authz test info: {error}"))
}

pub fn delete_test_info(connection: &Connection) -> Result<(), String> {
    connection
        .execute("DELETE FROM authz_test_info WHERE id = 1", [])
        .map(|_| ())
        .map_err(|error| format!("failed to delete authz test info: {error}"))
}

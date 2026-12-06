//! 权限测试扩展查询：Scope 条目 / 去重配置 / API 提取规则 / 测试信息。

use rusqlite::Connection;

use crate::authz::api_rule::ApiRule;
use crate::authz::config::AuthzTestInfo;
use crate::authz::dedup::DedupConfig;
use crate::authz::scope::AuthzScopeEntry;

fn collect<T>(
    rows: rusqlite::MappedRows<'_, impl FnMut(&rusqlite::Row) -> rusqlite::Result<T>>,
) -> Result<Vec<T>, String> {
    let mut output = Vec::new();
    for row in rows {
        output.push(row.map_err(|error| error.to_string())?);
    }
    Ok(output)
}

// ---------- Scope ----------

fn map_scope(row: &rusqlite::Row) -> rusqlite::Result<AuthzScopeEntry> {
    Ok(AuthzScopeEntry {
        id: row.get(0)?,
        name: row.get(1)?,
        url_pattern: row.get(2)?,
        enabled: row.get(3)?,
        description: row.get(4)?,
        created_at: row.get(5)?,
    })
}

const SCOPE_COLUMNS: &str = "id, name, url_pattern, enabled, description, created_at";

pub fn list_scope_entries(connection: &Connection) -> Result<Vec<AuthzScopeEntry>, String> {
    let mut statement = connection
        .prepare(&format!(
            "SELECT {SCOPE_COLUMNS} FROM authz_scope_entries ORDER BY id"
        ))
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([], map_scope)
        .map_err(|error| error.to_string())?;
    collect(rows)
}

// ---------- 去重配置 ----------

fn map_dedup(row: &rusqlite::Row) -> rusqlite::Result<DedupConfig> {
    Ok(DedupConfig {
        id: row.get(0)?,
        strategy: row.get(1)?,
        expression: row.get(2)?,
        keep_policy: row.get(3)?,
        priority: row.get(4)?,
        enabled: row.get(5)?,
        storage: row.get(6)?,
        created_at: row.get(7)?,
    })
}

const DEDUP_COLUMNS: &str =
    "id, strategy, expression, keep_policy, priority, enabled, storage, created_at";

pub fn list_dedup_configs(connection: &Connection) -> Result<Vec<DedupConfig>, String> {
    let mut statement = connection
        .prepare(&format!(
            "SELECT {DEDUP_COLUMNS} FROM authz_dedup_configs ORDER BY priority, id"
        ))
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([], map_dedup)
        .map_err(|error| error.to_string())?;
    collect(rows)
}

// ---------- API 提取规则 ----------

fn map_api_rule(row: &rusqlite::Row) -> rusqlite::Result<ApiRule> {
    Ok(ApiRule {
        id: row.get(0)?,
        name: row.get(1)?,
        source: row.get(2)?,
        method: row.get(3)?,
        expression: row.get(4)?,
        enabled: row.get(5)?,
        priority: row.get(6)?,
        remark: row.get(7)?,
        global: row.get(8)?,
        created_at: row.get(9)?,
    })
}

const API_RULE_COLUMNS: &str =
    "id, name, source, method, expression, enabled, priority, remark, global, created_at";

pub fn list_api_rules(connection: &Connection) -> Result<Vec<ApiRule>, String> {
    let mut statement = connection
        .prepare(&format!(
            "SELECT {API_RULE_COLUMNS} FROM api_extraction_rules ORDER BY priority, id"
        ))
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([], map_api_rule)
        .map_err(|error| error.to_string())?;
    collect(rows)
}

// ---------- 测试信息 ----------

pub fn get_test_info(connection: &Connection) -> Result<AuthzTestInfo, String> {
    let row = connection.query_row(
        "SELECT target_name, target_entry, time_range, tester, report_title,
                use_default_title, report_subtitle, screenshots
         FROM authz_test_info WHERE id = 1",
        [],
        |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, bool>(5)?,
                row.get::<_, String>(6)?,
                row.get::<_, String>(7)?,
            ))
        },
    );
    match row {
        Ok((
            target_name,
            target_entry,
            time_range,
            tester,
            report_title,
            use_default_title,
            report_subtitle,
            screenshots,
        )) => Ok(AuthzTestInfo {
            target_name,
            target_entry,
            time_range,
            tester,
            report_title,
            use_default_title,
            report_subtitle,
            screenshots: serde_json::from_str(&screenshots).unwrap_or_default(),
        }),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(AuthzTestInfo::default()),
        Err(error) => Err(format!("failed to read authz test info: {error}")),
    }
}

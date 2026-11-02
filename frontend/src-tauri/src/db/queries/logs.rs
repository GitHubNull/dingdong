use regex::{Regex, RegexBuilder};
use rusqlite::{params_from_iter, Connection, OptionalExtension};

const SCAN_CAP: i64 = 100_000;
const DEFAULT_LIMIT: i64 = 500;

#[derive(Debug, Clone, Default)]
pub struct LogQuery {
    pub after_id: Option<i64>,
    pub limit: i64,
    pub levels: Vec<String>,
    pub from_ms: Option<i64>,
    pub to_ms: Option<i64>,
    pub search: Option<String>,
    pub case_sensitive: bool,
    pub use_regex: bool,
}

#[derive(Debug, Clone)]
pub struct LogEntryRow {
    pub id: i64,
    pub ts_ms: i64,
    pub level: String,
    pub target: String,
    pub message: String,
}

#[derive(Debug, Clone)]
pub struct LogPage {
    pub logs: Vec<LogEntryRow>,
    pub last_id: i64,
    pub has_more: bool,
    pub truncated: bool,
}

pub fn query_logs(conn: &Connection, query: &LogQuery) -> Result<LogPage, String> {
    let limit = if query.limit <= 0 {
        DEFAULT_LIMIT
    } else {
        query.limit.min(10_000)
    };
    let matcher = build_matcher(query)?;
    let (sql, mut args) = build_sql(query);
    args.push(SCAN_CAP.into());

    let mut statement = conn.prepare(&sql).map_err(|error| error.to_string())?;
    let mut rows = statement
        .query(params_from_iter(args))
        .map_err(|error| error.to_string())?;

    let mut logs = Vec::new();
    let mut last_id = 0;
    let mut scanned = 0i64;
    let mut exhausted = false;
    while scanned < SCAN_CAP && (logs.len() as i64) < limit {
        let Some(row) = rows.next().map_err(|error| error.to_string())? else {
            exhausted = true;
            break;
        };
        scanned += 1;
        let entry = LogEntryRow {
            id: row.get(0).map_err(|error| error.to_string())?,
            ts_ms: row.get(1).map_err(|error| error.to_string())?,
            level: row.get(2).unwrap_or_default(),
            target: row.get(3).unwrap_or_default(),
            message: row.get(4).unwrap_or_default(),
        };
        last_id = entry.id;
        if matcher
            .as_ref()
            .map(|regex| regex.is_match(&format!("{} {}", entry.target, entry.message)))
            .unwrap_or(true)
        {
            logs.push(entry);
        }
    }
    let has_more = !exhausted;
    let truncated = !exhausted && (logs.len() as i64) < limit;
    Ok(LogPage {
        logs,
        last_id,
        has_more,
        truncated,
    })
}

pub fn last_log_id(conn: &Connection) -> Result<i64, String> {
    conn.query_row("SELECT COALESCE(MAX(id), 0) FROM app_logs", [], |row| {
        row.get(0)
    })
    .optional()
    .map_err(|error| error.to_string())
    .map(|value| value.unwrap_or(0))
}

fn build_matcher(query: &LogQuery) -> Result<Option<Regex>, String> {
    let Some(search) = query
        .search
        .as_ref()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
    else {
        return Ok(None);
    };
    let pattern = if query.use_regex {
        search.to_string()
    } else {
        regex::escape(search)
    };
    RegexBuilder::new(&pattern)
        .dot_matches_new_line(true)
        .case_insensitive(!query.case_sensitive)
        .build()
        .map(Some)
        .map_err(|error| format!("无效搜索表达式: {error}"))
}

fn build_sql(query: &LogQuery) -> (String, Vec<rusqlite::types::Value>) {
    let mut conditions = Vec::new();
    let mut args: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(after_id) = query.after_id {
        conditions.push("id > ?".to_string());
        args.push(after_id.into());
    }
    if !query.levels.is_empty() {
        let placeholders = vec!["?"; query.levels.len()].join(", ");
        conditions.push(format!("level IN ({placeholders})"));
        for level in &query.levels {
            args.push(level.to_uppercase().into());
        }
    }
    if let Some(from_ms) = query.from_ms {
        conditions.push("ts_ms >= ?".to_string());
        args.push(from_ms.into());
    }
    if let Some(to_ms) = query.to_ms {
        conditions.push("ts_ms <= ?".to_string());
        args.push(to_ms.into());
    }
    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };
    (
        format!("SELECT id, ts_ms, level, target, message FROM app_logs {where_clause} ORDER BY id ASC LIMIT ?"),
        args,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::log_writer::{clear_logs, insert_logs, LogInsert};

    fn memory_db() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "CREATE TABLE app_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ts_ms INTEGER NOT NULL,
                    level TEXT NOT NULL,
                    target TEXT NOT NULL DEFAULT '',
                    message TEXT NOT NULL
                );",
            )
            .unwrap();
        connection
    }

    fn seed(connection: &Connection) {
        let logs: Vec<LogInsert> = (0..100)
            .map(|i| LogInsert {
                ts_ms: 1_000 + i * 10,
                level: if i % 10 == 0 { "ERROR" } else { "INFO" }.to_string(),
                target: "dingdong_lib::test".to_string(),
                message: format!("message number {i} Token{i}"),
            })
            .collect();
        insert_logs(connection, &logs).unwrap();
    }

    fn run(connection: &Connection, query: LogQuery) -> LogPage {
        query_logs(connection, &query).unwrap()
    }

    #[test]
    fn returns_rows_in_id_order() {
        let connection = memory_db();
        seed(&connection);
        let page = run(
            &connection,
            LogQuery {
                limit: 500,
                ..Default::default()
            },
        );
        assert_eq!(page.logs.len(), 100);
        assert!(page.logs.windows(2).all(|pair| pair[0].id < pair[1].id));
        assert!(!page.has_more);
        assert!(!page.truncated);
    }

    #[test]
    fn after_id_returns_tail() {
        let connection = memory_db();
        seed(&connection);
        let page = run(
            &connection,
            LogQuery {
                after_id: Some(95),
                limit: 500,
                ..Default::default()
            },
        );
        assert_eq!(page.logs.len(), 5);
        assert_eq!(page.logs[0].id, 96);
    }

    #[test]
    fn filters_by_level() {
        let connection = memory_db();
        seed(&connection);
        let page = run(
            &connection,
            LogQuery {
                limit: 500,
                levels: vec!["error".to_string()],
                ..Default::default()
            },
        );
        assert_eq!(page.logs.len(), 10);
        assert!(page.logs.iter().all(|log| log.level == "ERROR"));
    }

    #[test]
    fn filters_by_time_range() {
        let connection = memory_db();
        seed(&connection);
        let page = run(
            &connection,
            LogQuery {
                limit: 500,
                from_ms: Some(1500),
                to_ms: Some(1590),
                ..Default::default()
            },
        );
        assert_eq!(page.logs.len(), 10);
    }

    #[test]
    fn search_literal_case_insensitive_by_default() {
        let connection = memory_db();
        seed(&connection);
        let page = run(
            &connection,
            LogQuery {
                limit: 500,
                search: Some("token5".to_string()),
                ..Default::default()
            },
        );
        assert_eq!(page.logs.len(), 11);
        let page = run(
            &connection,
            LogQuery {
                limit: 500,
                search: Some("Token5$".to_string()),
                use_regex: true,
                case_sensitive: true,
                ..Default::default()
            },
        );
        assert_eq!(page.logs.len(), 1);
        assert_eq!(page.logs[0].message, "message number 5 Token5");
    }

    #[test]
    fn search_regex() {
        let connection = memory_db();
        seed(&connection);
        let page = run(
            &connection,
            LogQuery {
                limit: 500,
                search: Some(r"number [1-5]\d".to_string()),
                use_regex: true,
                ..Default::default()
            },
        );
        assert_eq!(page.logs.len(), 50);
    }

    #[test]
    fn invalid_regex_is_error() {
        let connection = memory_db();
        seed(&connection);
        let result = query_logs(
            &connection,
            &LogQuery {
                search: Some("(".to_string()),
                use_regex: true,
                ..Default::default()
            },
        );
        assert!(result.is_err());
    }

    #[test]
    fn limit_is_respected() {
        let connection = memory_db();
        seed(&connection);
        let page = run(
            &connection,
            LogQuery {
                limit: 20,
                ..Default::default()
            },
        );
        assert_eq!(page.logs.len(), 20);
        assert!(page.has_more);
    }

    #[test]
    fn clear_then_last_id_is_zero() {
        let connection = memory_db();
        seed(&connection);
        assert!(last_log_id(&connection).unwrap() > 0);
        clear_logs(&connection).unwrap();
        assert_eq!(last_log_id(&connection).unwrap(), 0);
    }
}

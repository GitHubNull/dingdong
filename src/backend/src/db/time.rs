use chrono::{DateTime, NaiveDateTime, SecondsFormat, TimeZone, Utc};
use rusqlite::Connection;

const TABLES: &[(&str, &[&str])] = &[
    (
        "requests",
        &[
            "timestamp",
            "created_at",
            "updated_at",
            "date_time",
            "start_time",
            "end_time",
        ],
    ),
    ("responses", &["timestamp", "created_at", "updated_at"]),
    (
        "replay_records",
        &["executed_at", "created_at", "updated_at"],
    ),
    (
        "replay_sessions",
        &["start_time", "end_time", "created_at", "updated_at"],
    ),
    ("projects", &["created_at", "updated_at"]),
    (
        "sessions",
        &["start_time", "end_time", "created_at", "updated_at"],
    ),
];

pub fn normalize_timestamps(conn: &Connection) -> Result<(), String> {
    for (table, columns) in TABLES {
        for column in *columns {
            normalize_column(conn, table, column)?;
        }
    }
    Ok(())
}

fn normalize_column(conn: &Connection, table: &str, column: &str) -> Result<(), String> {
    let select = format!("SELECT id, {column} FROM {table} WHERE {column} IS NOT NULL");
    let mut statement = conn.prepare(&select).map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([], |row| {
            Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|error| error.to_string())?;

    let mut updates = Vec::new();
    for row in rows.flatten() {
        if let Some(value) = parse_time(&row.1) {
            updates.push((row.0, value));
        }
    }
    drop(statement);

    for (id, value) in updates {
        let update = format!("UPDATE {table} SET {column} = ? WHERE id = ?");
        conn.execute(&update, rusqlite::params![value, id])
            .map_err(|error| format!("failed to normalize {table}.{column}: {error}"))?;
    }
    Ok(())
}

pub fn parse_time(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return None;
    }

    if let Ok(parsed) = DateTime::parse_from_rfc3339(trimmed) {
        return Some(parsed.to_rfc3339_opts(SecondsFormat::Millis, true));
    }

    let without_monotonic = trimmed.split(" m=").next().unwrap_or(trimmed).trim();
    let parts: Vec<&str> = without_monotonic.split_whitespace().collect();
    if parts.len() >= 3 {
        let candidate = format!("{} {} {}", parts[0], parts[1], parts[2]);
        if let Ok(parsed) = DateTime::parse_from_str(&candidate, "%Y-%m-%d %H:%M:%S%.f %z") {
            return Some(parsed.to_rfc3339_opts(SecondsFormat::Millis, true));
        }
    }

    for format in ["%Y-%m-%d %H:%M:%S%.f", "%Y-%m-%dT%H:%M:%S%.f"] {
        if let Ok(naive) = NaiveDateTime::parse_from_str(without_monotonic, format) {
            return Some(
                Utc.from_utc_datetime(&naive)
                    .to_rfc3339_opts(SecondsFormat::Millis, true),
            );
        }
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_go_time_with_monotonic_clock() {
        let parsed = parse_time("2026-10-25 23:14:07.877076416 +0800 CST m=+362.580212153");
        assert_eq!(parsed.as_deref(), Some("2026-10-25T23:14:07.877+08:00"));
    }

    #[test]
    fn parses_sqlite_timestamp_as_utc() {
        let parsed = parse_time("2026-10-25 15:14:07");
        assert_eq!(parsed.as_deref(), Some("2026-10-25T15:14:07.000Z"));
    }

    #[test]
    fn keeps_rfc3339_semantics() {
        let parsed = parse_time("2026-10-25T15:14:07.123Z");
        assert_eq!(parsed.as_deref(), Some("2026-10-25T15:14:07.123Z"));
    }

    #[test]
    fn rejects_unknown_text() {
        assert_eq!(parse_time("not a timestamp"), None);
        assert_eq!(parse_time(""), None);
    }

    #[test]
    fn normalizes_legacy_rows_with_cst_timezone() {
        let connection = Connection::open_in_memory().unwrap();
        crate::db::schema::initialize(&connection).unwrap();
        connection
            .execute(
                "INSERT INTO requests (project_id, method, url, host, path, timestamp) VALUES (1, 'GET', 'http://example.com', 'example.com', '/', '2026-10-25 23:14:07.877076416 +0800 CST m=+362.580212153')",
                [],
            )
            .unwrap();

        normalize_timestamps(&connection).unwrap();

        let timestamp: String = connection
            .query_row("SELECT timestamp FROM requests", [], |row| row.get(0))
            .unwrap();
        assert_eq!(timestamp, "2026-10-25T23:14:07.877+08:00");
    }
}

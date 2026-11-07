use rusqlite::{params, Connection};

#[derive(Debug, Clone)]
pub struct LogInsert {
    pub ts_ms: i64,
    pub level: String,
    pub target: String,
    pub message: String,
}

pub fn insert_logs(connection: &Connection, logs: &[LogInsert]) -> Result<(), String> {
    if logs.is_empty() {
        return Ok(());
    }
    let transaction = connection
        .unchecked_transaction()
        .map_err(|error| format!("failed to begin log transaction: {error}"))?;
    {
        let mut statement = transaction
            .prepare(
                "INSERT INTO app_logs (ts_ms, level, target, message)
                 VALUES (?1, ?2, ?3, ?4)",
            )
            .map_err(|error| format!("failed to prepare log insert: {error}"))?;
        for log in logs {
            statement
                .execute(params![
                    log.ts_ms,
                    log.level.as_str(),
                    log.target.as_str(),
                    log.message.as_str()
                ])
                .map_err(|error| format!("failed to insert log: {error}"))?;
        }
    }
    transaction
        .commit()
        .map_err(|error| format!("failed to commit log transaction: {error}"))
}

pub fn trim_to_limit(connection: &Connection, limit: i64) -> Result<u64, String> {
    let count: i64 = connection
        .query_row("SELECT COUNT(*) FROM app_logs", [], |row| row.get(0))
        .map_err(|error| error.to_string())?;
    if count <= limit {
        return Ok(0);
    }
    let deleted = connection
        .execute(
            "DELETE FROM app_logs WHERE id <= (SELECT MAX(id) FROM app_logs) - ?1",
            params![limit],
        )
        .map_err(|error| format!("failed to trim app_logs: {error}"))?;
    Ok(deleted as u64)
}

pub fn clear_logs(connection: &Connection) -> Result<(), String> {
    connection
        .execute_batch("DELETE FROM app_logs; DELETE FROM sqlite_sequence WHERE name='app_logs';")
        .map_err(|error| format!("failed to clear app_logs: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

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

    fn sample(ts_ms: i64, level: &str, message: &str) -> LogInsert {
        LogInsert {
            ts_ms,
            level: level.to_string(),
            target: "test::target".to_string(),
            message: message.to_string(),
        }
    }

    #[test]
    fn insert_logs_batches_in_transaction() {
        let connection = memory_db();
        let logs: Vec<LogInsert> = (0..10).map(|i| sample(i, "INFO", "hello")).collect();
        insert_logs(&connection, &logs).unwrap();
        let count: i64 = connection
            .query_row("SELECT COUNT(*) FROM app_logs", [], |row| row.get(0))
            .unwrap();
        assert_eq!(count, 10);
    }

    #[test]
    fn trim_to_limit_keeps_newest() {
        let connection = memory_db();
        let logs: Vec<LogInsert> = (0..1500).map(|i| sample(i, "INFO", "msg")).collect();
        insert_logs(&connection, &logs).unwrap();
        let deleted = trim_to_limit(&connection, 1000).unwrap();
        assert_eq!(deleted, 500);
        let count: i64 = connection
            .query_row("SELECT COUNT(*) FROM app_logs", [], |row| row.get(0))
            .unwrap();
        assert_eq!(count, 1000);
        let min_id: i64 = connection
            .query_row("SELECT MIN(id) FROM app_logs", [], |row| row.get(0))
            .unwrap();
        assert_eq!(min_id, 501);
        assert_eq!(trim_to_limit(&connection, 1000).unwrap(), 0);
    }

    #[test]
    fn clear_logs_resets_sequence() {
        let connection = memory_db();
        insert_logs(&connection, &[sample(1, "INFO", "a")]).unwrap();
        clear_logs(&connection).unwrap();
        let count: i64 = connection
            .query_row("SELECT COUNT(*) FROM app_logs", [], |row| row.get(0))
            .unwrap();
        assert_eq!(count, 0);
        insert_logs(&connection, &[sample(2, "WARN", "b")]).unwrap();
        let id: i64 = connection
            .query_row("SELECT id FROM app_logs", [], |row| row.get(0))
            .unwrap();
        assert_eq!(id, 1);
    }
}

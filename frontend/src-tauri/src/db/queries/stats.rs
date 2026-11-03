use rusqlite::Connection;

use crate::dto::Statistics;

use super::common::REPLAY_EXCLUSION;

pub fn request_count(connection: &Connection) -> Result<i64, String> {
    connection
        .query_row(
            &format!("SELECT COUNT(*) FROM requests WHERE {REPLAY_EXCLUSION}"),
            [],
            |row| row.get(0),
        )
        .map_err(|error| error.to_string())
}

pub fn statistics(connection: &Connection) -> Result<Statistics, String> {
    let total_requests: i64 = request_count(connection).unwrap_or(0);
    let successes: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM responses WHERE status_code BETWEEN 200 AND 399",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    let avg_response_time: f64 = connection
        .query_row(
            "SELECT COALESCE(AVG(duration), 0) FROM responses",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0.0);
    let total_bytes: i64 = connection
        .query_row("SELECT COALESCE(SUM(size), 0) FROM responses", [], |row| {
            row.get(0)
        })
        .unwrap_or(0);
    let success_rate = if total_requests > 0 {
        successes as f64 / total_requests as f64 * 100.0
    } else {
        0.0
    };

    Ok(Statistics {
        total_requests,
        proxy_running: false,
        proxy_port: 0,
        success_rate,
        avg_response_time,
        total_bytes,
        memory_usage: 0,
    })
}

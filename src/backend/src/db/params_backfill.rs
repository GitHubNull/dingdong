use std::collections::HashMap;

use rusqlite::{params, Connection};

use crate::proxy::params::has_body_params;
use crate::utils::http_decode::header_value;

const BATCH_SIZE: i64 = 200;

pub(super) fn backfill(connection: &Connection) -> Result<(), String> {
    let transaction = connection
        .unchecked_transaction()
        .map_err(|error| format!("failed to start body parameter backfill: {error}"))?;

    loop {
        let rows = {
            let mut statement = transaction
                .prepare(
                    "SELECT id, headers, body FROM requests
                     WHERE has_body_params IS NULL ORDER BY id LIMIT ?",
                )
                .map_err(|error| format!("failed to prepare body parameter backfill: {error}"))?;
            let rows = statement
                .query_map(params![BATCH_SIZE], |row| {
                    Ok((
                        row.get::<_, i64>(0)?,
                        row.get::<_, Option<String>>(1)?,
                        row.get::<_, Option<Vec<u8>>>(2)?,
                    ))
                })
                .map_err(|error| format!("failed to read body parameter backfill: {error}"))?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|error| format!("failed to read body parameter backfill row: {error}"))?
        };
        if rows.is_empty() {
            break;
        }

        for (id, headers, body) in rows {
            let headers: HashMap<String, String> = headers
                .as_deref()
                .and_then(|value| serde_json::from_str(value).ok())
                .unwrap_or_default();
            let content_type = header_value(&headers, "content-type");
            let value = has_body_params(&content_type, body.as_deref().unwrap_or_default());
            transaction
                .execute(
                    "UPDATE requests SET has_body_params = ?
                     WHERE id = ? AND has_body_params IS NULL",
                    params![value, id],
                )
                .map_err(|error| {
                    format!("failed to backfill request {id} body parameters: {error}")
                })?;
        }
    }

    transaction
        .commit()
        .map_err(|error| format!("failed to commit body parameter backfill: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::schema;

    fn test_connection() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        schema::initialize(&connection).unwrap();
        connection
    }

    fn insert_request(connection: &Connection, content_type: &str, body: &[u8]) -> i64 {
        let headers = serde_json::json!({"Content-Type": content_type}).to_string();
        connection
            .execute(
                "INSERT INTO requests (
                    project_id, method, url, host, path, headers, body, timestamp, has_body_params
                 ) VALUES (1, 'POST', 'http://example.com/', 'example.com', '/', ?, ?, '2026-10-25T12:00:00.000Z', NULL)",
                params![headers, body],
            )
            .unwrap();
        connection.last_insert_rowid()
    }

    #[test]
    fn backfills_legacy_rows_in_batches() {
        let connection = test_connection();
        for index in 0..205 {
            let body: &[u8] = if index % 2 == 0 { b"a=1" } else { b"=1" };
            insert_request(
                &connection,
                "application/x-www-form-urlencoded; charset=utf-8",
                body,
            );
        }

        schema::initialize(&connection).unwrap();

        let null_count: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM requests WHERE has_body_params IS NULL",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let with_params: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM requests WHERE has_body_params = 1",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let legacy_listen_ports: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM requests WHERE listen_port IS NOT NULL",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(null_count, 0);
        assert_eq!(with_params, 103);
        assert_eq!(legacy_listen_ports, 0);
    }

    #[test]
    fn backfills_supported_types_and_preserves_existing_values() {
        let connection = test_connection();
        let json = insert_request(
            &connection,
            "Application/JSON; charset=utf-8",
            br#"{"a":1}"#,
        );
        let scalar = insert_request(&connection, "application/json", b"1");
        let multipart_body =
            b"--abc\r\nContent-Disposition: form-data; name=\"field\"\r\n\r\nvalue\r\n--abc--\r\n";
        let multipart = insert_request(
            &connection,
            "multipart/form-data; boundary=abc",
            multipart_body,
        );
        let plain = insert_request(&connection, "text/plain", b"a=1");
        connection
            .execute(
                "INSERT INTO requests (
                    project_id, method, url, host, path, headers, body, timestamp, has_body_params
                 ) VALUES (1, 'POST', 'http://example.com/', 'example.com', '/', '{}', 'a=1', '2026-10-25T12:00:00.000Z', 1)",
                [],
            )
            .unwrap();
        let preserved = connection.last_insert_rowid();

        schema::initialize(&connection).unwrap();

        for (id, expected) in [
            (json, true),
            (scalar, false),
            (multipart, true),
            (plain, false),
            (preserved, true),
        ] {
            let actual: bool = connection
                .query_row(
                    "SELECT has_body_params FROM requests WHERE id = ?",
                    [id],
                    |row| row.get(0),
                )
                .unwrap();
            assert_eq!(actual, expected, "request {id}");
        }
    }

    #[test]
    fn rolls_back_all_batches_on_update_error() {
        let connection = test_connection();
        insert_request(&connection, "application/x-www-form-urlencoded", b"a=1");
        let failing = insert_request(&connection, "application/x-www-form-urlencoded", b"b=2");
        connection
            .execute_batch(&format!(
                "CREATE TRIGGER fail_body_param_backfill
                 BEFORE UPDATE OF has_body_params ON requests
                 WHEN OLD.id = {failing}
                 BEGIN SELECT RAISE(ABORT, 'forced failure'); END;"
            ))
            .unwrap();

        assert!(backfill(&connection).is_err());
        let null_count: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM requests WHERE has_body_params IS NULL",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(null_count, 2);
    }
}

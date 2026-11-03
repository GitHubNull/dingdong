use rusqlite::{params, Connection, Row};

use crate::dto::RequestDto;

use super::common::{
    get_bool, get_i64, get_opt_string, get_string, headers_from_json, REPLAY_EXCLUSION,
};

const LIST_SELECT: &str = r#"
SELECT
    r.id,
    r.project_id,
    r.sequence_number,
    r.method,
    r.url,
    r.host,
    r.path,
    r.query,
    r.headers,
    COALESCE(resp.content_type, r.content_type, ''),
    r.note,
    r.color,
    COALESCE(r.data_sequence, r.sequence_number, r.id),
    r.port,
    COALESCE(resp.status_code, r.status_code, 0),
    COALESCE(r.date_time, r.timestamp),
    COALESCE(resp.size, r.response_length, 0),
    r.has_params,
    COALESCE(r.has_body_params, 0),
    r.listen_port,
    r.is_modified,
    r.is_tls,
    r.file_extension,
    r.user_agent,
    r.ip_address,
    r.start_time,
    r.end_time,
    r.page_title,
    r.referrer,
    r.timestamp,
    r.created_at,
    r.updated_at,
    resp.id IS NOT NULL,
    r.source,
    r.logger_captured
FROM requests r
LEFT JOIN responses resp ON resp.id = (
    SELECT id FROM responses WHERE request_id = r.id ORDER BY id DESC LIMIT 1
)
"#;

const LIST_ORDER: &str =
    "ORDER BY COALESCE(r.timestamp, r.created_at) DESC, r.id DESC LIMIT ? OFFSET ?";

pub fn list_requests(
    connection: &Connection,
    limit: i64,
    offset: i64,
) -> Result<Vec<RequestDto>, String> {
    let limit = if limit <= 0 { 100 } else { limit.min(5000) };
    let offset = offset.max(0);
    let sql = format!("{LIST_SELECT} WHERE r.project_id = 1 AND r.{REPLAY_EXCLUSION} {LIST_ORDER}");
    let mut statement = connection
        .prepare(&sql)
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(params![limit, offset], map_row)
        .map_err(|error| error.to_string())?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

pub fn list_traffic_requests(
    connection: &Connection,
    before_id: Option<i64>,
    limit: i64,
) -> Result<(Vec<RequestDto>, i64, bool), String> {
    let limit = if limit <= 0 { 200 } else { limit.clamp(1, 500) };
    let sql = format!(
        "{LIST_SELECT} WHERE r.project_id = 1 AND r.logger_captured = 1
         AND (?1 IS NULL OR r.id < ?1)
         ORDER BY r.id DESC LIMIT ?2"
    );
    let mut statement = connection
        .prepare(&sql)
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(params![before_id, limit + 1], map_row)
        .map_err(|error| error.to_string())?;
    let mut items = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;
    let has_more = items.len() as i64 > limit;
    if has_more {
        items.truncate(limit as usize);
    }
    let total = connection
        .query_row(
            "SELECT COUNT(*) FROM requests WHERE project_id = 1 AND logger_captured = 1",
            [],
            |row| row.get::<_, i64>(0),
        )
        .map_err(|error| error.to_string())?;
    Ok((items, total, has_more))
}

fn map_row(row: &Row<'_>) -> rusqlite::Result<RequestDto> {
    let timestamp = get_string(row, 29);
    let created_at = get_string(row, 30);
    let updated_at = get_string(row, 31);
    let sequence_number = get_i64(row, 2);
    let data_sequence = get_i64(row, 12);

    Ok(RequestDto {
        id: get_i64(row, 0),
        project_id: get_i64(row, 1),
        sequence_number,
        method: get_string(row, 3),
        url: get_string(row, 4),
        host: get_string(row, 5),
        path: get_string(row, 6),
        query: get_string(row, 7),
        headers: headers_from_json(get_opt_string(row, 8)),
        body: String::new(),
        content_type: get_string(row, 9),
        note: get_opt_string(row, 10),
        color: get_opt_string(row, 11),
        data_sequence: if data_sequence == 0 {
            sequence_number
        } else {
            data_sequence
        },
        port: get_i64(row, 13),
        listen_port: row.get::<_, Option<i64>>(19).ok().flatten(),
        status_code: get_i64(row, 14),
        date_time: fallback(get_string(row, 15), &timestamp),
        response_length: get_i64(row, 16),
        has_response: get_bool(row, 32),
        has_params: get_bool(row, 17),
        has_body_params: get_bool(row, 18),
        is_modified: get_bool(row, 20),
        is_tls: get_bool(row, 21),
        file_extension: get_opt_string(row, 22),
        user_agent: get_opt_string(row, 23),
        ip_address: get_opt_string(row, 24),
        start_time: get_opt_string(row, 25),
        end_time: get_opt_string(row, 26),
        page_title: get_opt_string(row, 27),
        referrer: get_opt_string(row, 28),
        timestamp: fallback(timestamp.clone(), &created_at),
        created_at: fallback(created_at, &updated_at),
        updated_at,
        source: get_string(row, 33),
        logger_captured: get_bool(row, 34),
    })
}

fn fallback(value: String, fallback: &str) -> String {
    if value.is_empty() {
        fallback.to_string()
    } else {
        value
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_connection() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        crate::db::schema::initialize(&connection).unwrap();
        connection
    }

    #[test]
    fn maps_body_metadata_listen_port_and_response_presence() {
        let connection = test_connection();
        connection
            .execute(
                "INSERT INTO requests (
                    project_id, method, url, host, path, body, timestamp,
                    has_body_params, listen_port, status_code
                 ) VALUES (
                    1, 'POST', 'http://example.com/', 'example.com', '/', 'secret',
                    '2026-10-25T12:00:00.000Z', 1, 8899, 200
                 )",
                [],
            )
            .unwrap();
        let request_id = connection.last_insert_rowid();

        let list = list_requests(&connection, 100, 0).unwrap();
        assert_eq!(list.len(), 1);
        assert!(list[0].has_body_params);
        assert_eq!(list[0].listen_port, Some(8899));
        assert!(!list[0].has_response);
        assert!(list[0].body.is_empty());

        for (status, size) in [(200, 10), (201, 20)] {
            connection
                .execute(
                    "INSERT INTO responses (request_id, status_code, status, body, size, timestamp)
                     VALUES (?, ?, 'OK', 'response', ?, '2026-10-25T12:00:01.000Z')",
                    params![request_id, status, size],
                )
                .unwrap();
        }
        let list = list_requests(&connection, 100, 0).unwrap();
        assert!(list[0].has_response);
        assert_eq!(list[0].status_code, 201);
        assert_eq!(list[0].response_length, 20);
        assert!(list[0].body.is_empty());

        connection
            .execute(
                "INSERT INTO requests (project_id, method, url, host, path, timestamp)
                 VALUES (1, 'GET', 'http://legacy.example/', 'legacy.example', '/', '2026-10-25T11:00:00.000Z')",
                [],
            )
            .unwrap();
        let legacy_id = connection.last_insert_rowid();
        let list = list_requests(&connection, 100, 0).unwrap();
        let legacy = list.iter().find(|request| request.id == legacy_id).unwrap();
        assert!(!legacy.has_body_params);
        assert_eq!(legacy.listen_port, None);
        assert!(!legacy.has_response);
    }
}

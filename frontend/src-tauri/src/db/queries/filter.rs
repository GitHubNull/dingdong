use std::collections::{HashMap, HashSet};

use rusqlite::{params_from_iter, Connection, Row};

use super::common::{get_bool, get_i64, get_opt_string, get_string, headers_from_json};

const MAX_VARIABLES_PER_QUERY: usize = 500;

#[derive(Debug, Clone, Default)]
pub struct FilterRecord {
    pub id: i64,
    pub method: String,
    pub url: String,
    pub host: String,
    pub path: String,
    pub query: String,
    pub request_headers: HashMap<String, String>,
    pub request_body: Option<Vec<u8>>,
    pub request_content_type: String,
    pub response_headers: HashMap<String, String>,
    pub response_body: Option<Vec<u8>>,
    pub response_content_type: String,
    pub status_code: i64,
    pub has_response: bool,
    pub duration_ms: i64,
    pub note: String,
    pub color: String,
    pub port: i64,
    pub listen_port: Option<i64>,
    pub is_tls: bool,
    pub has_url_params: bool,
    pub has_body_params: bool,
    pub file_extension: String,
    pub timestamp: String,
}

pub fn get_filter_records(
    connection: &Connection,
    ids: &[i64],
    include_bodies: bool,
) -> Result<Vec<FilterRecord>, String> {
    let ids = unique_ids(ids);
    let mut records = HashMap::with_capacity(ids.len());
    for chunk in ids.chunks(MAX_VARIABLES_PER_QUERY) {
        for record in query_chunk(connection, chunk, include_bodies)? {
            records.insert(record.id, record);
        }
    }
    Ok(ids
        .into_iter()
        .filter_map(|id| records.remove(&id))
        .collect())
}

fn unique_ids(ids: &[i64]) -> Vec<i64> {
    let mut seen = HashSet::with_capacity(ids.len());
    ids.iter().copied().filter(|id| seen.insert(*id)).collect()
}

fn query_chunk(
    connection: &Connection,
    ids: &[i64],
    include_bodies: bool,
) -> Result<Vec<FilterRecord>, String> {
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let request_body = if include_bodies { "q.body" } else { "NULL" };
    let response_body = if include_bodies { "r.body" } else { "NULL" };
    let placeholders = (1..=ids.len())
        .map(|index| format!("?{index}"))
        .collect::<Vec<_>>()
        .join(",");
    let sql = format!(
        "SELECT
            q.id, q.method, q.url, q.host, q.path, q.query, q.headers, {request_body},
            q.content_type, q.note, q.color, q.port, q.listen_port, q.is_tls,
            q.has_params, q.has_body_params, q.file_extension, q.timestamp,
            r.id, r.status_code, r.headers, {response_body}, r.content_type, r.duration
         FROM requests q
         LEFT JOIN responses r ON r.id = (
             SELECT latest.id FROM responses latest
             WHERE latest.request_id = q.id ORDER BY latest.id DESC LIMIT 1
         )
         WHERE q.id IN ({placeholders})"
    );
    let mut statement = connection
        .prepare(&sql)
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(params_from_iter(ids.iter()), map_record)
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn map_record(row: &Row<'_>) -> rusqlite::Result<FilterRecord> {
    Ok(FilterRecord {
        id: get_i64(row, 0),
        method: get_string(row, 1),
        url: get_string(row, 2),
        host: get_string(row, 3),
        path: get_string(row, 4),
        query: get_string(row, 5),
        request_headers: headers_from_json(get_opt_string(row, 6)),
        request_body: row.get(7)?,
        request_content_type: get_string(row, 8),
        note: get_string(row, 9),
        color: get_string(row, 10),
        port: get_i64(row, 11),
        listen_port: row.get(12)?,
        is_tls: get_bool(row, 13),
        has_url_params: get_bool(row, 14),
        has_body_params: get_bool(row, 15),
        file_extension: get_string(row, 16),
        timestamp: get_string(row, 17),
        has_response: row.get::<_, Option<i64>>(18)?.is_some(),
        status_code: get_i64(row, 19),
        response_headers: headers_from_json(get_opt_string(row, 20)),
        response_body: row.get(21)?,
        response_content_type: get_string(row, 22),
        duration_ms: get_i64(row, 23),
    })
}

#[cfg(test)]
mod tests {
    use rusqlite::params;

    use super::*;

    fn connection() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        crate::db::schema::initialize(&connection).unwrap();
        connection
    }

    fn insert_request(connection: &Connection, marker: &str) -> i64 {
        connection
            .execute(
                "INSERT INTO requests (
                    project_id, method, url, host, path, query, headers, body, content_type,
                    note, color, port, listen_port, is_tls, has_params, has_body_params,
                    file_extension, timestamp
                 ) VALUES (
                    1, 'POST', ?, 'example.com', '/api', 'a=1', '{\"X-Key\":\"request\"}', ?,
                    'application/json', 'note', 'red', 443, 8899, 1, 1, 1, 'json', ?
                 )",
                params![
                    format!("https://example.com/{marker}"),
                    marker.as_bytes(),
                    format!("2026-10-31T12:00:{marker}.000Z")
                ],
            )
            .unwrap();
        connection.last_insert_rowid()
    }

    #[test]
    fn batches_large_id_sets_and_preserves_candidate_order() {
        let connection = connection();
        let mut ids = Vec::new();
        for index in 0..501 {
            ids.push(insert_request(&connection, &index.to_string()));
        }
        let requested: Vec<i64> = ids.iter().rev().copied().collect();
        let records = get_filter_records(&connection, &requested, false).unwrap();
        assert_eq!(records.len(), 501);
        assert_eq!(records.first().unwrap().id, ids[500]);
        assert_eq!(records.last().unwrap().id, ids[0]);
        assert!(records.iter().all(|record| record.request_body.is_none()));
    }

    #[test]
    fn joins_only_the_latest_response_and_optionally_reads_bodies() {
        let connection = connection();
        let request_id = insert_request(&connection, "1");
        for (status, body) in [(200, "old"), (201, "latest")] {
            connection
                .execute(
                    "INSERT INTO responses (
                        request_id, status_code, status, headers, body, content_type, duration,
                        timestamp
                     ) VALUES (?, ?, 'OK', '{\"X-Response\":\"yes\"}', ?, 'text/plain', 12, ?)",
                    params![
                        request_id,
                        status,
                        body.as_bytes(),
                        format!("2026-10-31T12:00:0{status}.000Z")
                    ],
                )
                .unwrap();
        }
        let metadata = get_filter_records(&connection, &[request_id], false).unwrap();
        assert_eq!(metadata[0].status_code, 201);
        assert!(metadata[0].has_response);
        assert_eq!(metadata[0].response_body, None);
        assert_eq!(metadata[0].listen_port, Some(8899));
        assert!(metadata[0].has_body_params);

        let with_bodies = get_filter_records(&connection, &[request_id], true).unwrap();
        assert_eq!(
            with_bodies[0].request_body.as_deref(),
            Some(b"1".as_slice())
        );
        assert_eq!(
            with_bodies[0].response_body.as_deref(),
            Some(b"latest".as_slice())
        );
        assert_eq!(with_bodies[0].response_content_type, "text/plain");
    }

    #[test]
    fn empty_duplicate_and_missing_ids_do_not_add_queries_or_records() {
        let connection = connection();
        let id = insert_request(&connection, "1");
        assert!(get_filter_records(&connection, &[], true)
            .unwrap()
            .is_empty());
        let records = get_filter_records(&connection, &[id, id, i64::MAX], false).unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].id, id);
    }
}

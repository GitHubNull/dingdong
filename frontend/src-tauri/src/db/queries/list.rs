use rusqlite::{params, Connection, Row};

use crate::dto::RequestDto;

use super::common::{get_bool, get_i64, get_opt_string, get_string, headers_from_json};

const LIST_SQL: &str = r#"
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
    r.updated_at
FROM requests r
LEFT JOIN responses resp ON resp.id = (
    SELECT id FROM responses WHERE request_id = r.id ORDER BY id DESC LIMIT 1
)
WHERE r.project_id = 1
ORDER BY COALESCE(r.timestamp, r.created_at) DESC, r.id DESC
LIMIT ? OFFSET ?
"#;

pub fn list_requests(
    connection: &Connection,
    limit: i64,
    offset: i64,
) -> Result<Vec<RequestDto>, String> {
    let limit = if limit <= 0 { 100 } else { limit.min(5000) };
    let offset = offset.max(0);
    let mut statement = connection
        .prepare(LIST_SQL)
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(params![limit, offset], map_row)
        .map_err(|error| error.to_string())?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn map_row(row: &Row<'_>) -> rusqlite::Result<RequestDto> {
    let timestamp = get_string(row, 27);
    let created_at = get_string(row, 28);
    let updated_at = get_string(row, 29);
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
        status_code: get_i64(row, 14),
        date_time: fallback(get_string(row, 15), &timestamp),
        response_length: get_i64(row, 16),
        has_params: get_bool(row, 17),
        is_modified: get_bool(row, 18),
        is_tls: get_bool(row, 19),
        file_extension: get_opt_string(row, 20),
        user_agent: get_opt_string(row, 21),
        ip_address: get_opt_string(row, 22),
        start_time: get_opt_string(row, 23),
        end_time: get_opt_string(row, 24),
        page_title: get_opt_string(row, 25),
        referrer: get_opt_string(row, 26),
        timestamp: fallback(timestamp.clone(), &created_at),
        created_at: fallback(created_at, &updated_at),
        updated_at,
    })
}

fn fallback(value: String, fallback: &str) -> String {
    if value.is_empty() {
        fallback.to_string()
    } else {
        value
    }
}

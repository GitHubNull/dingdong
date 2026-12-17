use rusqlite::{params, Connection, Row};

use crate::dto::ReplayRecordDto;

use super::common::{
    encode_body, get_blob, get_bool, get_i64, get_opt_string, get_string, headers_from_json,
};

const REPLAY_SQL: &str = r#"
SELECT id, project_id, original_request_id, method, url, host, path, query,
       headers, body, replay_count, concurrency, delay, timeout, executed_at,
       duration, status_code, response_size, response_body, success, error_message,
       created_at, updated_at, seq
FROM replay_records
ORDER BY executed_at DESC, id DESC
LIMIT ? OFFSET ?
"#;

pub fn list_replay_history(
    connection: &Connection,
    limit: i64,
    offset: i64,
) -> Result<Vec<ReplayRecordDto>, String> {
    let limit = if limit <= 0 { 100 } else { limit.min(1000) };
    let offset = offset.max(0);
    let mut statement = connection
        .prepare(REPLAY_SQL)
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(params![limit, offset], map_row)
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn map_row(row: &Row<'_>) -> rusqlite::Result<ReplayRecordDto> {
    Ok(ReplayRecordDto {
        id: get_i64(row, 0),
        project_id: get_i64(row, 1),
        original_request_id: get_i64(row, 2),
        method: get_string(row, 3),
        url: get_string(row, 4),
        host: get_string(row, 5),
        path: get_string(row, 6),
        query: get_string(row, 7),
        headers: headers_from_json(get_opt_string(row, 8)),
        body: encode_body(get_blob(row, 9)),
        replay_count: get_i64(row, 10),
        concurrency: get_i64(row, 11),
        delay: get_i64(row, 12),
        timeout: get_i64(row, 13),
        executed_at: get_string(row, 14),
        duration: get_i64(row, 15),
        status_code: get_i64(row, 16),
        response_size: get_i64(row, 17),
        response_body: encode_body(get_blob(row, 18)),
        success: get_bool(row, 19),
        error_message: get_opt_string(row, 20),
        created_at: get_string(row, 21),
        updated_at: get_string(row, 22),
        seq: get_i64(row, 23),
    })
}

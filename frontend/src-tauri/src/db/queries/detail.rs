use rusqlite::{params, Connection, Row};

use crate::dto::{RequestDto, RequestWithResponse, ResponseDto};
use crate::utils::http_decode::{decode_body, header_value};

use super::common::{
    encode_body, get_blob, get_bool, get_i64, get_opt_string, get_string, headers_from_json,
};

const REQUEST_SQL: &str = r#"
SELECT
    id, project_id, sequence_number, method, url, host, path, query, headers, body,
    content_type, note, color, data_sequence, port, status_code, date_time,
    response_length, has_params, has_body_params, listen_port, is_modified, is_tls,
    file_extension, user_agent, ip_address, start_time, end_time, page_title, referrer,
    timestamp, created_at, updated_at, source, logger_captured
FROM requests WHERE id = ?
"#;

const RESPONSE_SQL: &str = r#"
SELECT id, request_id, status_code, status, headers, body, content_type, size,
       duration, timestamp, created_at, updated_at
FROM responses WHERE request_id = ? ORDER BY id DESC LIMIT 1
"#;

pub fn get_request(
    connection: &Connection,
    id: i64,
) -> Result<Option<RequestWithResponse>, String> {
    let mut statement = connection
        .prepare(REQUEST_SQL)
        .map_err(|error| error.to_string())?;
    let mut rows = statement
        .query(params![id])
        .map_err(|error| error.to_string())?;
    let Some(row) = rows.next().map_err(|error| error.to_string())? else {
        return Ok(None);
    };

    let mut request = map_request(row).map_err(|error| error.to_string())?;
    let response = load_response(connection, id)?;
    request.has_response = response.is_some();
    if let Some(value) = &response {
        if request.status_code == 0 {
            request.status_code = value.status_code;
        }
        if request.response_length == 0 {
            request.response_length = value.size;
        }
    }

    Ok(Some(RequestWithResponse {
        request,
        response,
        decoded_request_body_base64: None,
        decoded_response_body_base64: None,
        decoded_by: None,
    }))
}

fn load_response(connection: &Connection, request_id: i64) -> Result<Option<ResponseDto>, String> {
    let mut statement = connection
        .prepare(RESPONSE_SQL)
        .map_err(|error| error.to_string())?;
    let mut rows = statement
        .query(params![request_id])
        .map_err(|error| error.to_string())?;
    let Some(row) = rows.next().map_err(|error| error.to_string())? else {
        return Ok(None);
    };
    map_response(row)
        .map(Some)
        .map_err(|error| error.to_string())
}

fn map_request(row: &Row<'_>) -> rusqlite::Result<RequestDto> {
    let timestamp = get_string(row, 30);
    let created_at = get_string(row, 31);
    let updated_at = get_string(row, 32);
    let sequence_number = get_i64(row, 2);
    let data_sequence = get_i64(row, 13);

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
        body: encode_body(get_blob(row, 9)),
        content_type: get_string(row, 10),
        note: get_opt_string(row, 11),
        color: get_opt_string(row, 12),
        data_sequence: if data_sequence == 0 {
            sequence_number
        } else {
            data_sequence
        },
        port: get_i64(row, 14),
        listen_port: row.get::<_, Option<i64>>(20).ok().flatten(),
        status_code: get_i64(row, 15),
        date_time: fallback(get_string(row, 16), &timestamp),
        response_length: get_i64(row, 17),
        has_response: false,
        has_params: get_bool(row, 18),
        has_body_params: get_bool(row, 19),
        is_modified: get_bool(row, 21),
        is_tls: get_bool(row, 22),
        file_extension: get_opt_string(row, 23),
        user_agent: get_opt_string(row, 24),
        ip_address: get_opt_string(row, 25),
        start_time: get_opt_string(row, 26),
        end_time: get_opt_string(row, 27),
        page_title: get_opt_string(row, 28),
        referrer: get_opt_string(row, 29),
        timestamp: fallback(timestamp.clone(), &created_at),
        created_at: fallback(created_at, &updated_at),
        updated_at,
        source: get_string(row, 33),
        logger_captured: get_bool(row, 34),
    })
}

fn map_response(row: &Row<'_>) -> rusqlite::Result<ResponseDto> {
    let headers = headers_from_json(get_opt_string(row, 4));
    let encoding = header_value(&headers, "content-encoding");
    let body = decode_body(&get_blob(row, 5), &encoding);
    let timestamp = get_string(row, 9);

    Ok(ResponseDto {
        id: get_i64(row, 0),
        request_id: get_i64(row, 1),
        status_code: get_i64(row, 2),
        status: get_string(row, 3),
        headers,
        body: encode_body(body),
        content_type: get_string(row, 6),
        size: get_i64(row, 7),
        duration: get_i64(row, 8),
        timestamp: fallback(timestamp.clone(), &get_string(row, 10)),
        created_at: get_string(row, 10),
        updated_at: get_string(row, 11),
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
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;
    use flate2::write::GzEncoder;
    use flate2::Compression;
    use std::io::Write;

    fn test_connection() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        crate::db::schema::initialize(&connection).unwrap();
        connection
    }

    #[test]
    fn returns_decoded_response_body_base64() {
        let connection = test_connection();
        connection
            .execute(
                "INSERT INTO requests (
                    project_id, method, url, host, path, timestamp, has_body_params, listen_port
                 ) VALUES (
                    1, 'GET', 'https://example.com/', 'example.com', '/',
                    '2026-10-25T12:00:00.000Z', 1, 8899
                 )",
                [],
            )
            .unwrap();
        let request_id = connection.last_insert_rowid();
        let without_response = get_request(&connection, request_id).unwrap().unwrap();
        assert!(!without_response.request.has_response);
        assert!(without_response.response.is_none());
        assert!(without_response.request.has_body_params);
        assert_eq!(without_response.request.listen_port, Some(8899));

        let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(b"hello from response").unwrap();
        let compressed = encoder.finish().unwrap();
        let compressed_size = compressed.len() as i64;
        connection
            .execute(
                "INSERT INTO responses (request_id, status_code, status, headers, body, content_type, size, timestamp) VALUES (?, 200, 'OK', '{\"Content-Encoding\":\"gzip\"}', ?, 'text/plain', ?, '2026-10-25T12:00:01.000Z')",
                params![request_id, compressed, compressed_size],
            )
            .unwrap();

        let result = get_request(&connection, request_id).unwrap().unwrap();
        let decoded = STANDARD.decode(result.response.unwrap().body).unwrap();
        assert_eq!(decoded, b"hello from response");
        assert_eq!(result.request.status_code, 200);
        assert!(result.request.has_response);
        assert!(result.request.has_body_params);
        assert_eq!(result.request.listen_port, Some(8899));
    }
}

use rusqlite::{params, Connection, Row};

use crate::dto::{SiteMapHostDto, SiteMapPathDto, SiteMapRequestDto};

use super::common::{get_bool, get_i64, get_string};

const HOST_AGGREGATE_SQL: &str = r#"
SELECT
    host,
    MAX(is_tls) AS is_tls,
    MAX(port) AS port,
    COUNT(*) AS request_count,
    SUM(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) AS ok_count,
    SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END) AS error_count
FROM requests
WHERE project_id = 1 AND source != 'replay'
GROUP BY host
ORDER BY host
"#;

const PATH_AGGREGATE_SQL: &str = r#"
SELECT
    path,
    COUNT(*) AS request_count,
    SUM(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) AS ok_count,
    SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END) AS error_count
FROM requests
WHERE project_id = 1 AND host = ? AND source != 'replay'
GROUP BY path
ORDER BY path
"#;

const NODE_REQUESTS_SQL: &str = r#"
SELECT
    id,
    method,
    url,
    path,
    COALESCE(status_code, 0),
    response_length,
    COALESCE(content_type, ''),
    COALESCE(timestamp, created_at)
FROM requests
WHERE project_id = 1 AND host = ? AND source != 'replay' AND (? IS NULL OR path LIKE ? || '%')
ORDER BY COALESCE(timestamp, created_at) DESC, id DESC
LIMIT ?
"#;

pub fn list_site_map(connection: &Connection) -> Result<Vec<SiteMapHostDto>, String> {
    let mut hosts = Vec::new();
    let mut host_statement = connection
        .prepare(HOST_AGGREGATE_SQL)
        .map_err(|error| error.to_string())?;
    let host_rows = host_statement
        .query_map([], map_host_row)
        .map_err(|error| error.to_string())?;

    let mut path_statement = connection
        .prepare(PATH_AGGREGATE_SQL)
        .map_err(|error| error.to_string())?;
    for host_row in host_rows {
        let mut host = host_row.map_err(|error| error.to_string())?;
        let path_rows = path_statement
            .query_map(params![host.host.clone()], map_path_row)
            .map_err(|error| error.to_string())?;
        host.paths = path_rows
            .collect::<Result<Vec<_>, _>>()
            .map_err(|error| error.to_string())?;
        hosts.push(host);
    }
    Ok(hosts)
}

pub fn list_site_map_requests(
    connection: &Connection,
    host: &str,
    path_prefix: Option<&str>,
    limit: i64,
) -> Result<Vec<SiteMapRequestDto>, String> {
    let limit = if limit <= 0 { 100 } else { limit.min(5000) };
    let prefix = path_prefix.unwrap_or("");
    let mut statement = connection
        .prepare(NODE_REQUESTS_SQL)
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map(
            params![host, path_prefix.is_some(), prefix, limit],
            map_request_row,
        )
        .map_err(|error| error.to_string())?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn map_host_row(row: &Row<'_>) -> rusqlite::Result<SiteMapHostDto> {
    Ok(SiteMapHostDto {
        host: get_string(row, 0),
        is_tls: get_bool(row, 1),
        port: get_i64(row, 2),
        request_count: get_i64(row, 3),
        ok_count: get_i64(row, 4),
        error_count: get_i64(row, 5),
        paths: Vec::new(),
    })
}

fn map_path_row(row: &Row<'_>) -> rusqlite::Result<SiteMapPathDto> {
    Ok(SiteMapPathDto {
        path: get_string(row, 0),
        request_count: get_i64(row, 1),
        ok_count: get_i64(row, 2),
        error_count: get_i64(row, 3),
    })
}

fn map_request_row(row: &Row<'_>) -> rusqlite::Result<SiteMapRequestDto> {
    Ok(SiteMapRequestDto {
        id: get_i64(row, 0),
        method: get_string(row, 1),
        url: get_string(row, 2),
        path: get_string(row, 3),
        status_code: get_i64(row, 4),
        response_length: get_i64(row, 5),
        content_type: get_string(row, 6),
        timestamp: get_string(row, 7),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_connection() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        crate::db::schema::initialize(&connection).unwrap();
        connection
    }

    fn insert_request(connection: &Connection, host: &str, path: &str, status: Option<i64>) -> i64 {
        connection
            .execute(
                "INSERT INTO requests (project_id, method, url, host, path, timestamp, port, is_tls, status_code, response_length, content_type)
                 VALUES (1, 'GET', ?, ?, ?, '2026-10-25T12:00:00.000Z', 443, 1, ?, 128, 'text/html')",
                params![format!("https://{host}{path}"), host, path, status],
            )
            .unwrap();
        connection.last_insert_rowid()
    }

    #[test]
    fn aggregates_hosts_and_paths_without_reading_body() {
        let connection = test_connection();
        insert_request(&connection, "example.com", "/api/users", Some(200));
        insert_request(&connection, "example.com", "/api/users", Some(404));
        insert_request(&connection, "example.com", "/static/app.js", Some(200));
        insert_request(&connection, "other.test", "/", None);

        let site_map = list_site_map(&connection).unwrap();
        assert_eq!(site_map.len(), 2);

        let example = site_map.iter().find(|h| h.host == "example.com").unwrap();
        assert!(example.is_tls);
        assert_eq!(example.port, 443);
        assert_eq!(example.request_count, 3);
        assert_eq!(example.ok_count, 2);
        assert_eq!(example.error_count, 1);
        assert_eq!(example.paths.len(), 2);
        let users = example
            .paths
            .iter()
            .find(|p| p.path == "/api/users")
            .unwrap();
        assert_eq!(users.request_count, 2);
        assert_eq!(users.error_count, 1);

        let other = site_map.iter().find(|h| h.host == "other.test").unwrap();
        assert_eq!(other.request_count, 1);
        assert_eq!(other.ok_count, 0);
        assert_eq!(other.error_count, 0);
        assert_eq!(other.paths.len(), 1);
    }

    #[test]
    fn excludes_replay_sourced_requests() {
        let connection = test_connection();
        insert_request(&connection, "example.com", "/api/users", Some(200));
        connection
            .execute(
                "INSERT INTO requests (project_id, method, url, host, path, timestamp, port, is_tls, status_code, source)
                 VALUES (1, 'GET', 'https://example.com/replay', 'example.com', '/replay', '2026-10-25T12:00:00.000Z', 443, 1, 200, 'replay')",
                [],
            )
            .unwrap();

        let site_map = list_site_map(&connection).unwrap();
        assert_eq!(site_map.len(), 1);
        assert_eq!(site_map[0].request_count, 1);
        let requests = list_site_map_requests(&connection, "example.com", None, 100).unwrap();
        assert_eq!(requests.len(), 1);
        assert!(requests.iter().all(|r| r.path != "/replay"));
    }

    #[test]
    fn filters_node_requests_by_host_and_path_prefix() {
        let connection = test_connection();
        let first = insert_request(&connection, "example.com", "/api/users/1", Some(200));
        insert_request(&connection, "example.com", "/api/orders", Some(200));
        insert_request(&connection, "example.com", "/about", Some(200));
        insert_request(&connection, "other.test", "/api/users/2", Some(200));

        let all = list_site_map_requests(&connection, "example.com", None, 100).unwrap();
        assert_eq!(all.len(), 3);

        let prefixed =
            list_site_map_requests(&connection, "example.com", Some("/api"), 100).unwrap();
        assert_eq!(prefixed.len(), 2);
        assert!(prefixed.iter().all(|r| r.path.starts_with("/api")));
        let users = prefixed.iter().find(|request| request.id == first).unwrap();
        assert_eq!(users.status_code, 200);
        assert_eq!(users.response_length, 128);

        let limited = list_site_map_requests(&connection, "example.com", None, 2).unwrap();
        assert_eq!(limited.len(), 2);
    }
}

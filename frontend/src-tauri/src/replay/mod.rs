use std::collections::HashMap;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use chrono::{SecondsFormat, Utc};
use reqwest::header::{HeaderName, HeaderValue, USER_AGENT};
use reqwest::{Client, Method, Url};
use serde_json::{json, Value};

use crate::db::{Db, ReplayRecordInsert};
use crate::dto::ReplayRecordDto;
use crate::utils::http_decode::{decode_body, header_value};

pub struct ReplayService {
    db: Db,
    client: Client,
}

impl ReplayService {
    pub fn new(db: Db) -> Self {
        let client = Client::builder()
            .timeout(Duration::from_secs(30))
            .build()
            .expect("failed to build replay HTTP client");
        Self { db, client }
    }

    pub async fn replay(&self, request_data: Value) -> Result<Value, String> {
        let method_text = request_data
            .get("method")
            .and_then(Value::as_str)
            .unwrap_or("GET");
        let url_text = request_data
            .get("url")
            .and_then(Value::as_str)
            .ok_or_else(|| "replay request is missing url".to_string())?;
        let body_bytes = replay_body_bytes(&request_data)?;
        let request_headers = parse_headers(request_data.get("headers"));
        let original_request_id = request_data
            .get("original_request_id")
            .or_else(|| request_data.get("originalRequestId"))
            .and_then(Value::as_i64)
            .filter(|id| *id > 0)
            .unwrap_or(1);

        let method = Method::from_bytes(method_text.as_bytes())
            .map_err(|error| format!("invalid replay method: {error}"))?;
        let url = Url::parse(url_text).map_err(|error| format!("invalid replay url: {error}"))?;
        let mut headers = HashMap::new();
        for (name, value) in &request_headers {
            if name.eq_ignore_ascii_case("host")
                || name.eq_ignore_ascii_case("content-length")
                || name.eq_ignore_ascii_case("transfer-encoding")
            {
                continue;
            }
            headers.insert(name.clone(), value.clone());
        }
        if !headers
            .keys()
            .any(|name| name.eq_ignore_ascii_case("user-agent"))
        {
            headers.insert(
                "User-Agent".to_string(),
                "Dingdong-Proxy-Replay/1.0".to_string(),
            );
        }

        let mut builder = self.client.request(method, url.clone());
        let mut header_map = reqwest::header::HeaderMap::new();
        for (name, value) in &headers {
            let Ok(name) = HeaderName::from_bytes(name.as_bytes()) else {
                continue;
            };
            let Ok(value) = HeaderValue::from_str(value) else {
                continue;
            };
            header_map.insert(name, value);
        }
        if !header_map.contains_key(USER_AGENT) {
            header_map.insert(
                USER_AGENT,
                HeaderValue::from_static("Dingdong-Proxy-Replay/1.0"),
            );
        }
        builder = builder.headers(header_map);
        if !body_bytes.is_empty() {
            builder = builder.body(body_bytes.clone());
        }

        let started = Instant::now();
        let response = builder.send().await;
        let duration = started.elapsed().as_millis() as i64;
        let executed_at = now();
        let host = url.host_str().unwrap_or_default().to_string();
        let path = url.path().to_string();
        let query = url.query().map(str::to_string);

        match response {
            Ok(response) => {
                let status = response.status();
                let status_code = i64::from(status.as_u16());
                let status_text = status
                    .canonical_reason()
                    .map(|reason| format!("{} {}", status.as_u16(), reason))
                    .unwrap_or_else(|| status.as_u16().to_string());
                let response_headers = response_headers_to_map(response.headers());
                let raw_body = response
                    .bytes()
                    .await
                    .map_err(|error| format!("failed to read replay response: {error}"))?
                    .to_vec();
                let encoding = header_value(&response_headers, "content-encoding");
                let decoded = decode_body(&raw_body, &encoding);
                let success = status.is_success() || status.is_redirection();
                let response_body = STANDARD.encode(&decoded);
                let response_body_raw = STANDARD.encode(&raw_body);
                let response_size = raw_body.len() as i64;

                let record = ReplayRecordInsert {
                    project_id: 1,
                    original_request_id,
                    method: method_text.to_string(),
                    url: url_text.to_string(),
                    host: host.clone(),
                    path: path.clone(),
                    query: query.clone(),
                    headers: request_headers.clone(),
                    body: body_bytes.clone(),
                    replay_count: 1,
                    concurrency: 1,
                    delay: 0,
                    timeout: 30,
                    executed_at: executed_at.clone(),
                    duration,
                    status_code,
                    response_size,
                    response_body: raw_body,
                    success,
                    error_message: if success {
                        None
                    } else {
                        Some(format!("HTTP {status_code}"))
                    },
                };
                let record_id = self.db.insert_replay(record).await?;

                Ok(json!({
                    "success": true,
                    "record": {
                        "id": record_id,
                        "project_id": 1,
                        "original_request_id": original_request_id,
                        "method": method_text,
                        "url": url_text,
                        "host": host,
                        "path": path,
                        "query": query,
                        "headers": request_headers,
                        "body": STANDARD.encode(&body_bytes),
                        "replay_count": 1,
                        "concurrency": 1,
                        "delay": 0,
                        "timeout": 30,
                        "executed_at": executed_at,
                        "duration": duration,
                        "status_code": status_code,
                        "response_size": response_size,
                        "response_body": response_body_raw,
                        "success": success,
                        "error_message": null,
                        "created_at": executed_at,
                        "updated_at": executed_at,
                    },
                    "response": {
                        "statusCode": status_code,
                        "status": status_text,
                        "headers": response_headers,
                        "body": response_body,
                    },
                    "responseTime": duration,
                }))
            }
            Err(error) => {
                let _ = self
                    .db
                    .insert_replay(ReplayRecordInsert {
                        project_id: 1,
                        original_request_id,
                        method: method_text.to_string(),
                        url: url_text.to_string(),
                        host,
                        path,
                        query,
                        headers: request_headers,
                        body: body_bytes,
                        replay_count: 1,
                        concurrency: 1,
                        delay: 0,
                        timeout: 30,
                        executed_at,
                        duration,
                        status_code: 0,
                        response_size: 0,
                        response_body: Vec::new(),
                        success: false,
                        error_message: Some(error.to_string()),
                    })
                    .await;
                Err(format!("重放请求失败: {error}"))
            }
        }
    }

    pub async fn history(&self, limit: i64, offset: i64) -> Result<Vec<ReplayRecordDto>, String> {
        self.db.get_replay_history(limit, offset).await
    }
}

fn replay_body_bytes(request_data: &Value) -> Result<Vec<u8>, String> {
    match request_data.get("body_base64").and_then(Value::as_str) {
        Some(encoded) => STANDARD
            .decode(encoded)
            .map_err(|error| format!("invalid replay body_base64: {error}")),
        None => Ok(request_data
            .get("body")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .as_bytes()
            .to_vec()),
    }
}

fn parse_headers(value: Option<&Value>) -> HashMap<String, String> {
    let Some(value) = value else {
        return HashMap::new();
    };
    if let Ok(map) = serde_json::from_value::<HashMap<String, String>>(value.clone()) {
        return map;
    }
    if let Some(text) = value.as_str() {
        if let Ok(map) = serde_json::from_str::<HashMap<String, String>>(text) {
            return map;
        }
    }
    HashMap::new()
}

fn response_headers_to_map(headers: &reqwest::header::HeaderMap) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for (name, value) in headers {
        let value = value.to_str().unwrap_or_default();
        map.entry(name.as_str().to_string())
            .and_modify(|existing: &mut String| {
                existing.push_str(", ");
                existing.push_str(value);
            })
            .or_insert_with(|| value.to_string());
    }
    map
}

fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{Db, RequestInsert};
    use serde_json::json;
    use std::collections::HashMap;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    #[test]
    fn decodes_base64_replay_body() {
        assert_eq!(
            replay_body_bytes(&json!({ "body_base64": "AAH/AQ==" })).unwrap(),
            vec![0, 1, 255, 1]
        );
        assert_eq!(
            replay_body_bytes(&json!({ "body": "hello" })).unwrap(),
            b"hello".to_vec()
        );
        assert!(replay_body_bytes(&json!({ "body_base64": "not base64!" })).is_err());
    }

    #[tokio::test]
    async fn replays_and_persists_history() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buffer = [0u8; 2048];
            let _ = socket.read(&mut buffer).await;
            let _ = socket
                .write_all(
                    b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 5\r\n\r\nhello",
                )
                .await;
        });

        let temp = tempfile::tempdir().unwrap();
        let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
        db.insert_request(RequestInsert {
            project_id: 1,
            method: "GET".to_string(),
            url: "http://example.com/".to_string(),
            host: "example.com".to_string(),
            path: "/".to_string(),
            query: None,
            headers: HashMap::new(),
            body: Vec::new(),
            content_type: None,
            timestamp: "2026-10-25T12:00:00.000Z".to_string(),
            port: 80,
            ip_address: None,
            is_tls: false,
            has_params: false,
            has_body_params: false,
            listen_port: None,
            is_modified: false,
            file_extension: None,
            user_agent: None,
            referrer: None,
            start_time: None,
            end_time: None,
            page_title: None,
            note: None,
            color: None,
        })
        .await
        .unwrap();

        let service = ReplayService::new(db.clone());
        let result = service
            .replay(json!({
                "method": "GET",
                "url": format!("http://{address}/hello"),
                "headers": {},
                "body": "",
                "original_request_id": 1,
            }))
            .await
            .unwrap();
        assert_eq!(result["response"]["statusCode"], 200);
        assert_eq!(result["response"]["body"], "aGVsbG8=");

        let history = service.history(10, 0).await.unwrap();
        assert_eq!(history.len(), 1);
        assert_eq!(history[0].status_code, 200);
        assert!(history[0].success);

        server.await.unwrap();
    }
}

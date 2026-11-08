//! 流式重放（Burp Repeater 语义）：命令立即返回响应头，正文经事件增量推送，
//! 结束后把聚合正文（上限 32 MiB）写入重放历史。

use std::time::Instant;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use futures_util::StreamExt;
use serde_json::{json, Value};
use url::Url;

use crate::db::ReplayRecordInsert;
use crate::events;
use crate::replay::parse::{now, replay_body_bytes, response_headers_to_map};
use crate::replay::ReplayService;

const STREAM_LIMIT: usize = 32 * 1024 * 1024;

impl ReplayService {
    pub(crate) async fn replay_streaming(&self, request_data: Value) -> Result<Value, String> {
        let method_text = request_data
            .get("method")
            .and_then(Value::as_str)
            .unwrap_or("GET")
            .to_string();
        let url_text = request_data
            .get("url")
            .and_then(Value::as_str)
            .ok_or_else(|| "重放请求缺少 url".to_string())?
            .to_string();
        let url = Url::parse(&url_text).map_err(|error| format!("无效的重放 URL: {error}"))?;
        let headers: std::collections::HashMap<String, String> = request_data
            .get("headers")
            .and_then(Value::as_object)
            .map(|map| {
                map.iter()
                    .filter_map(|(key, value)| {
                        value.as_str().map(|text| (key.clone(), text.to_string()))
                    })
                    .collect()
            })
            .unwrap_or_default();
        let body_bytes = replay_body_bytes(&request_data).unwrap_or_default();
        let original_request_id = request_data
            .get("original_request_id")
            .or_else(|| request_data.get("originalRequestId"))
            .and_then(Value::as_i64)
            .filter(|id| *id > 0)
            .unwrap_or(1);

        let client = self.stream_client();
        let open_ended = self.network.snapshot().open_ended_timeout;
        let method = reqwest::Method::from_bytes(method_text.as_bytes())
            .map_err(|error| format!("无效的请求方法: {error}"))?;
        let mut builder = client.request(method, url.clone());
        let mut header_map = reqwest::header::HeaderMap::new();
        for (name, value) in &headers {
            if let (Ok(name), Ok(value)) = (
                reqwest::header::HeaderName::from_bytes(name.as_bytes()),
                reqwest::header::HeaderValue::from_str(value),
            ) {
                header_map.insert(name, value);
            }
        }
        builder = builder.headers(header_map);
        if !body_bytes.is_empty() {
            builder = builder.body(body_bytes.clone());
        }
        let started = Instant::now();
        let response = builder
            .send()
            .await
            .map_err(|error| format!("流式重放请求失败: {error}"))?;
        let status = response.status().as_u16();
        let status_text = response
            .status()
            .canonical_reason()
            .map(|reason| format!("{status} {reason}"))
            .unwrap_or_else(|| status.to_string());
        let response_headers = response_headers_to_map(response.headers());
        let stream_id = random_stream_id();

        let emit = std::sync::Arc::clone(&self.emit);
        let db = self.db.clone();
        let stream_url = url.clone();
        let stream_url_text = url_text.clone();
        let stream_method = method_text.clone();
        let stream_headers_request = headers.clone();
        let stream_body_request = body_bytes.clone();
        let stream_id_task = stream_id.clone();
        let status_task = status;
        let status_text_task = status_text.clone();
        tokio::spawn(async move {
            let mut stream = response.bytes_stream();
            let mut collected: Vec<u8> = Vec::new();
            let mut truncated = false;
            loop {
                let next = stream.next();
                let item = match open_ended {
                    Some(idle) => match tokio::time::timeout(idle, next).await {
                        Ok(item) => item,
                        Err(_) => {
                            truncated = true;
                            break;
                        }
                    },
                    None => next.await,
                };
                let Some(Ok(bytes)) = item else {
                    break;
                };
                emit(
                    events::REPLAY_STREAM_CHUNK,
                    json!({
                        "streamId": stream_id_task,
                        "data": STANDARD.encode(&bytes),
                    }),
                );
                if collected.len() < STREAM_LIMIT {
                    let remaining = STREAM_LIMIT - collected.len();
                    let take = bytes.len().min(remaining);
                    collected.extend_from_slice(&bytes[..take]);
                    if take < bytes.len() {
                        truncated = true;
                    }
                } else {
                    truncated = true;
                }
            }
            let duration_ms = started.elapsed().as_millis() as i64;
            let (host, path, query) = (
                stream_url.host_str().unwrap_or_default().to_string(),
                stream_url.path().to_string(),
                stream_url.query().map(str::to_string),
            );
            let success = (200..400).contains(&i64::from(status_task));
            let insert_result = db
                .insert_replay(ReplayRecordInsert {
                    project_id: 1,
                    original_request_id,
                    method: stream_method,
                    url: stream_url_text,
                    host,
                    path,
                    query,
                    headers: stream_headers_request,
                    body: stream_body_request,
                    replay_count: 1,
                    concurrency: 1,
                    delay: 0,
                    timeout: 0,
                    executed_at: now(),
                    duration: duration_ms,
                    status_code: i64::from(status_task),
                    response_size: collected.len() as i64,
                    response_body: collected,
                    success,
                    error_message: if success {
                        None
                    } else {
                        Some(status_text_task)
                    },
                })
                .await;
            if let Err(error) = insert_result {
                tracing::warn!(%error, "failed to persist streaming replay history");
            }
            emit(
                events::REPLAY_STREAM_END,
                json!({
                    "streamId": stream_id_task,
                    "durationMs": duration_ms,
                    "truncated": truncated,
                }),
            );
        });

        Ok(json!({
            "streaming": true,
            "streamId": stream_id,
            "statusCode": status,
            "status": status_text,
            "headers": response_headers,
        }))
    }
}

fn random_stream_id() -> String {
    use rand::RngCore;
    let mut bytes = [0u8; 12];
    rand::thread_rng().fill_bytes(&mut bytes);
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

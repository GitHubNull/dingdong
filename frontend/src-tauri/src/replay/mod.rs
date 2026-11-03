use std::collections::HashMap;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use reqwest::header::{HeaderName, HeaderValue, USER_AGENT};
use reqwest::{Client, Method, Url};
use serde_json::{json, Value};

use crate::db::{Db, ReplayRecordInsert};
use crate::dto::ReplayRecordDto;
use crate::events::EventSink;
use crate::plugin::{HookKind, HookScope, PluginRuntime, WireHook};
use crate::proxy::{request_hook, response_hook};
use crate::traffic::TrafficService;
use crate::utils::http_decode::{decode_body, header_value};
use std::sync::Arc;

mod logger;
mod parse;

use parse::{now, parse_headers, replay_body_bytes, response_headers_to_map};

pub struct ReplayService {
    db: Db,
    client: Client,
    plugins: Arc<PluginRuntime>,
    traffic: Arc<TrafficService>,
    emit: EventSink,
}

impl ReplayService {
    pub fn new(
        db: Db,
        plugins: Arc<PluginRuntime>,
        traffic: Arc<TrafficService>,
        emit: EventSink,
    ) -> Self {
        let client = Client::builder()
            .timeout(Duration::from_secs(30))
            .build()
            .expect("failed to build replay HTTP client");
        Self {
            db,
            client,
            plugins,
            traffic,
            emit,
        }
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

        let body_decoded = request_data
            .get("bodyDecoded")
            .or_else(|| request_data.get("body_decoded"))
            .and_then(Value::as_bool)
            .unwrap_or(false);
        let mut hook = request_hook(
            method_text,
            url_text,
            &headers,
            &body_bytes,
            header_value(&headers, "content-type"),
        );
        if body_decoded {
            if !self.plugins.has_hook(HookKind::Encode, None) {
                return Err(
                    "重放正文是解码后的明文，但没有启用的 encode 插件可以加密回去".to_string(),
                );
            }
            let result = self
                .plugins
                .run_request_chain(HookKind::Encode, WireHook::EncodeRequest, None, hook, true)
                .await;
            if let Some(error) = result.errors.first() {
                return Err(format!("插件加密失败，重放已中止: {error}"));
            }
            hook = result.value;
        }
        if self
            .plugins
            .has_hook(HookKind::PreSend, Some(HookScope::Replay))
        {
            hook = self
                .plugins
                .run_request_chain(
                    HookKind::PreSend,
                    WireHook::PreSend,
                    Some(HookScope::Replay),
                    hook,
                    true,
                )
                .await
                .value;
        }

        let method = Method::from_bytes(hook.method.as_bytes())
            .map_err(|error| format!("invalid replay method: {error}"))?;
        let url = Url::parse(&hook.url).map_err(|error| format!("invalid replay url: {error}"))?;
        let headers: HashMap<String, String> = hook
            .headers
            .iter()
            .map(|(name, value)| (name.clone(), value.clone()))
            .collect();
        let body_bytes = hook.body.clone();
        let method_text = hook.method.as_str();
        let url_text = hook.url.as_str();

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
                let mut status_code = i64::from(status.as_u16());
                let mut status_text = status
                    .canonical_reason()
                    .map(|reason| format!("{} {}", status.as_u16(), reason))
                    .unwrap_or_else(|| status.as_u16().to_string());
                let mut response_headers = response_headers_to_map(response.headers());
                let raw_body = response
                    .bytes()
                    .await
                    .map_err(|error| format!("failed to read replay response: {error}"))?
                    .to_vec();
                let encoding = header_value(&response_headers, "content-encoding");
                let mut decoded = decode_body(&raw_body, &encoding);
                if self
                    .plugins
                    .has_hook(HookKind::PostReceive, Some(HookScope::Replay))
                {
                    let input = response_hook(
                        status.as_u16(),
                        &response_headers,
                        &decoded,
                        header_value(&response_headers, "content-type"),
                    );
                    let result = self
                        .plugins
                        .run_response_chain(
                            HookKind::PostReceive,
                            WireHook::PostReceive,
                            Some(HookScope::Replay),
                            hook.clone(),
                            input,
                            true,
                        )
                        .await;
                    if result.changed {
                        let value = result.value;
                        status_code = i64::from(value.status_code);
                        status_text = value.status_code.to_string();
                        response_headers = value
                            .headers
                            .iter()
                            .map(|(name, value)| (name.clone(), value.clone()))
                            .collect();
                        decoded = value.body;
                    }
                }
                let success = (200..400).contains(&status_code);
                let response_body = STANDARD.encode(&decoded);
                let response_body_raw = STANDARD.encode(&raw_body);
                let response_size = raw_body.len() as i64;

                logger::record_traffic(
                    &self.db,
                    &self.traffic,
                    &self.emit,
                    &logger::facts(
                        method_text,
                        url_text,
                        &host,
                        &path,
                        &query,
                        &headers,
                        &body_bytes,
                        &url,
                    ),
                    Some(logger::outcome(
                        duration,
                        status_code,
                        &status_text,
                        &response_headers,
                        &raw_body,
                    )),
                )
                .await;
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
                logger::record_traffic(
                    &self.db,
                    &self.traffic,
                    &self.emit,
                    &logger::facts(
                        method_text,
                        url_text,
                        &host,
                        &path,
                        &query,
                        &headers,
                        &body_bytes,
                        &url,
                    ),
                    None,
                )
                .await;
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

#[cfg(test)]
mod tests;

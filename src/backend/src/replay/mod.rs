use std::collections::HashMap;
use std::sync::{Arc, RwLock};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use reqwest::{Client, Url};
use serde_json::{json, Value};

use crate::db::{Db, ReplayRecordInsert};
use crate::dto::ReplayRecordDto;
use crate::environment::EnvironmentService;
use crate::events::EventSink;
use crate::network::NetworkState;
use crate::plugin::PluginRuntime;
use crate::scope::ScopeStore;
use crate::session::SessionService;
use crate::traffic::TrafficService;

pub(crate) mod auth_bridge;
pub(crate) mod client;
pub(crate) mod execute;
mod logger;
pub(crate) mod manual_binding;
pub(crate) mod parse;
pub(crate) mod pipeline_hooks;
pub(crate) mod redirect_gate;
mod streaming;

use parse::now;

/// 绑定重放“发网前本地阻止”错误的稳定前缀；前端据此区分本地阻止与已发网网络失败。
pub const MANUAL_PIPELINE_BLOCKED_PREFIX: &str = "MANUAL_PIPELINE_BLOCKED:";

/// 执行内核产出的成功交换：最终（插件链后）的请求与响应，供记录/展示。
pub struct ExecutedExchange {
    pub method: String,
    pub url: String,
    pub host: String,
    pub path: String,
    pub query: Option<String>,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
    pub status_code: i64,
    pub status_text: String,
    pub response_headers: HashMap<String, String>,
    pub decoded_body: Vec<u8>,
    pub raw_body: Vec<u8>,
    pub duration_ms: i64,
}

/// 执行失败但已耗时的结果：携带发请求前已知的最终请求要素，供失败记录。
pub struct ExecuteFailure {
    pub message: String,
    pub duration_ms: i64,
    pub method: String,
    pub url: String,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
    /// 绑定加密成功前的失败：敏感，禁止写入流量日志/重放历史与记录错误详情。
    pub sensitive: bool,
}

pub struct ReplayService {
    db: Db,
    client: RwLock<Arc<Client>>,
    stream_client: RwLock<Arc<Client>>,
    plugins: Arc<PluginRuntime>,
    traffic: Arc<TrafficService>,
    network: Arc<NetworkState>,
    scope: Arc<ScopeStore>,
    session: Arc<SessionService>,
    environment: Arc<EnvironmentService>,
    pipeline: Arc<crate::pipeline::PipelineService>,
    emit: EventSink,
}

impl ReplayService {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        db: Db,
        plugins: Arc<PluginRuntime>,
        traffic: Arc<TrafficService>,
        network: Arc<NetworkState>,
        scope: Arc<ScopeStore>,
        session: Arc<SessionService>,
        environment: Arc<EnvironmentService>,
        pipeline: Arc<crate::pipeline::PipelineService>,
        emit: EventSink,
    ) -> Self {
        let client = client::build_replay_client(network.snapshot())
            .expect("failed to build replay HTTP client");
        let stream_client = client::build_stream_client(network.snapshot())
            .expect("failed to build replay stream client");
        Self {
            db,
            client: RwLock::new(Arc::new(client)),
            stream_client: RwLock::new(Arc::new(stream_client)),
            plugins,
            traffic,
            network,
            scope,
            session,
            environment,
            pipeline,
            emit,
        }
    }

    /// 网络设置保存后重建 reqwest 客户端（下次请求生效）。
    pub fn rebuild_client(&self) -> Result<(), String> {
        let runtime = self.network.snapshot();
        let client = client::build_replay_client(Arc::clone(&runtime))?;
        let stream_client = client::build_stream_client(runtime)?;
        *self
            .client
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = Arc::new(client);
        *self
            .stream_client
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = Arc::new(stream_client);
        Ok(())
    }

    fn stream_client(&self) -> Arc<Client> {
        Arc::clone(
            &self
                .stream_client
                .read()
                .unwrap_or_else(|poisoned| poisoned.into_inner()),
        )
    }

    fn client(&self) -> Arc<Client> {
        Arc::clone(
            &self
                .client
                .read()
                .unwrap_or_else(|poisoned| poisoned.into_inner()),
        )
    }

    /// 共享执行客户端（网络设置保存后重建）；供权限测试等模块复用。
    pub(crate) fn shared_client(&self) -> Arc<Client> {
        self.client()
    }

    pub async fn replay(&self, request_data: Value) -> Result<Value, String> {
        let streaming_url = request_data
            .get("url")
            .and_then(Value::as_str)
            .unwrap_or_default();
        if !streaming_url.is_empty() {
            let runtime = self.network.snapshot();
            let scope = self.scope.snapshot();
            if crate::network::http_behavior::is_streaming(&runtime.settings, &scope, streaming_url)
            {
                if manual_binding::has_binding(&request_data) {
                    return Err(format!(
                        "{MANUAL_PIPELINE_BLOCKED_PREFIX}绑定加密重放不支持流式响应，请调整网络流式设置后重试"
                    ));
                }
                return self.replay_streaming(request_data).await;
            }
        }
        let original_request_id = request_data
            .get("original_request_id")
            .or_else(|| request_data.get("originalRequestId"))
            .and_then(Value::as_i64)
            .filter(|id| *id > 0)
            .unwrap_or(1);
        let executed_at = now();

        let client = self.client();
        let exchange = match self.execute_with(&client, &request_data, None).await {
            Ok(exchange) => exchange,
            Err(failure) => {
                if failure.sensitive {
                    // 绑定加密成功前失败：不发网、不落明文（流量日志与 SQLite 重放历史均跳过）。
                    return Err(format!(
                        "{MANUAL_PIPELINE_BLOCKED_PREFIX}{}",
                        failure.message
                    ));
                }
                let url = Url::parse(&failure.url).unwrap_or_else(|_| {
                    Url::parse("http://invalid.invalid/").expect("static url parses")
                });
                let (host, path, query) = parse_url_parts(&url);
                logger::record_traffic(
                    &self.db,
                    &self.traffic,
                    &self.emit,
                    &logger::facts(
                        &failure.method,
                        &failure.url,
                        &host,
                        &path,
                        &query,
                        &failure.headers,
                        &failure.body,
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
                        method: failure.method.clone(),
                        url: failure.url.clone(),
                        host,
                        path,
                        query,
                        headers: failure.headers,
                        body: failure.body,
                        replay_count: 1,
                        concurrency: 1,
                        delay: 0,
                        timeout: 30,
                        executed_at,
                        duration: failure.duration_ms,
                        status_code: 0,
                        response_size: 0,
                        response_body: Vec::new(),
                        success: false,
                        error_message: Some(failure.message.clone()),
                    })
                    .await;
                return Err(failure.message);
            }
        };

        let success = (200..400).contains(&exchange.status_code);
        let url = Url::parse(&exchange.url)
            .map_err(|error| format!("invalid replay url after execute: {error}"))?;
        logger::record_traffic(
            &self.db,
            &self.traffic,
            &self.emit,
            &logger::facts(
                &exchange.method,
                &exchange.url,
                &exchange.host,
                &exchange.path,
                &exchange.query,
                &exchange.headers,
                &exchange.body,
                &url,
            ),
            Some(logger::outcome(
                exchange.duration_ms,
                exchange.status_code,
                &exchange.status_text,
                &exchange.response_headers,
                &exchange.raw_body,
            )),
        )
        .await;
        let record = ReplayRecordInsert {
            project_id: 1,
            original_request_id,
            method: exchange.method.clone(),
            url: exchange.url.clone(),
            host: exchange.host.clone(),
            path: exchange.path.clone(),
            query: exchange.query.clone(),
            headers: exchange.headers.clone(),
            body: exchange.body.clone(),
            replay_count: 1,
            concurrency: 1,
            delay: 0,
            timeout: 30,
            executed_at: executed_at.clone(),
            duration: exchange.duration_ms,
            status_code: exchange.status_code,
            response_size: exchange.raw_body.len() as i64,
            response_body: exchange.raw_body.clone(),
            success,
            error_message: if success {
                None
            } else {
                Some(format!("HTTP {}", exchange.status_code))
            },
        };
        let (record_id, seq) = self.db.insert_replay(record).await?;

        Ok(json!({
            "success": true,
            "record": {
                "id": record_id,
                "seq": seq,
                "project_id": 1,
                "original_request_id": original_request_id,
                "method": exchange.method,
                "url": exchange.url,
                "host": exchange.host,
                "path": exchange.path,
                "query": exchange.query,
                "headers": exchange.headers,
                "body": STANDARD.encode(&exchange.body),
                "replay_count": 1,
                "concurrency": 1,
                "delay": 0,
                "timeout": 30,
                "executed_at": executed_at,
                "duration": exchange.duration_ms,
                "status_code": exchange.status_code,
                "response_size": exchange.raw_body.len() as i64,
                "response_body": STANDARD.encode(&exchange.raw_body),
                "success": success,
                "error_message": null,
                "created_at": executed_at,
                "updated_at": executed_at,
            },
            "response": {
                "statusCode": exchange.status_code,
                "status": exchange.status_text,
                "headers": exchange.response_headers,
                "body": STANDARD.encode(&exchange.decoded_body),
            },
            "responseTime": exchange.duration_ms,
        }))
    }

    pub async fn history(&self, limit: i64, offset: i64) -> Result<Vec<ReplayRecordDto>, String> {
        self.db.get_replay_history(limit, offset).await
    }
}

fn parse_url_parts(url: &Url) -> (String, String, Option<String>) {
    (
        url.host_str().unwrap_or_default().to_string(),
        url.path().to_string(),
        url.query().map(str::to_string),
    )
}

#[cfg(test)]
mod tests;
#[cfg(test)]
mod tests_manual_binding;
#[cfg(test)]
mod tests_manual_binding_failures;
#[cfg(test)]
mod tests_streaming;

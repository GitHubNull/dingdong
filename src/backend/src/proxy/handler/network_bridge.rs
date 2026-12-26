//! 代理栈的 401/407 认证桥：用独立上游客户端按引擎要求重发请求，
//! 并把最终响应替换进捕获流程（重试交换不入库，与 Burp 一致）。

use std::sync::Arc;

use bytes::Bytes;
use http::Uri;
use http_body_util::{BodyExt, Full};
use hudsucker::hyper::body::Incoming;
use hudsucker::hyper::Response;
use hyper_util::client::legacy::Client;
use hyper_util::rt::TokioExecutor;
use tracing::warn;

use crate::network::auth::{AuthRequestInfo, AuthScope, ResponseInfo};
use crate::network::connector::NetworkConnector;
use crate::network::NetworkState;
use crate::plugin::RequestHook;

type UpstreamClient = Client<NetworkConnector, Full<Bytes>>;

pub struct NetworkBridge {
    network: Arc<NetworkState>,
    scope: Arc<crate::scope::ScopeStore>,
    client: UpstreamClient,
}

impl NetworkBridge {
    pub fn new(network: Arc<NetworkState>, scope: Arc<crate::scope::ScopeStore>) -> Self {
        let runtime = network.snapshot();
        let client = Client::builder(TokioExecutor::new()).build(NetworkConnector::new(runtime));
        Self {
            network,
            scope,
            client,
        }
    }

    /// 请求头注入点：Remove 100 Continue headers（剥 Expect）。
    pub fn apply_request_headers(&self, headers: &mut http::HeaderMap) {
        let runtime = self.network.snapshot();
        crate::network::http_behavior::apply_status_100(&runtime.settings, headers);
    }

    /// 流式响应判定（URL 规则 / 高级 Scope / SSE Content-Type）。
    /// 规则/Scope 命中沿用 Open-ended 空闲超时；仅 SSE 自动命中时不设空闲截断
    /// （默认 10s 会静默截断心跳稀疏或首包较慢的 SSE）。
    pub fn streaming_plan(&self, url: &str, headers: &http::HeaderMap) -> Option<StreamingPlan> {
        let runtime = self.network.snapshot();
        let scope = self.scope.snapshot();
        let by_rule = crate::network::http_behavior::is_streaming(&runtime.settings, &scope, url);
        if !by_rule && !is_event_stream(headers) {
            return None;
        }
        Some(StreamingPlan {
            store: runtime.settings.http.streaming.store_responses,
            idle_timeout: if by_rule {
                runtime.open_ended_timeout
            } else {
                None
            },
        })
    }

    #[cfg(test)]
    pub fn for_test() -> Arc<Self> {
        let path = std::env::temp_dir().join(format!(
            "dingdong-bridge-{}-{}.json",
            std::process::id(),
            rand::random::<u64>()
        ));
        let store = crate::network::NetworkConfigStore::load(path);
        let sink: crate::events::EventSink = Arc::new(|_: &'static str, _: serde_json::Value| {});
        let state = Arc::new(crate::network::NetworkState::new(store, sink).expect("state"));
        let scope = Arc::new(crate::scope::ScopeStore::load(std::env::temp_dir().join(
            format!(
                "dingdong-bridge-scope-{}-{}.json",
                std::process::id(),
                rand::random::<u64>()
            ),
        )));
        Arc::new(Self::new(state, scope))
    }

    /// 401/407 时尝试认证重试；返回最终响应（未重试时原样返回）。
    pub async fn on_response(
        &self,
        request: &RequestHook,
        response: Response<hudsucker::Body>,
    ) -> Response<hudsucker::Body> {
        let status = response.status().as_u16();
        if status != 401 && status != 407 {
            return response;
        }
        let Ok(uri) = request.url.parse::<Uri>() else {
            return response;
        };
        let Some(host) = uri.host().map(str::to_string) else {
            return response;
        };
        let port = uri.port_u16().unwrap_or(match uri.scheme_str() {
            Some("https") => 443,
            _ => 80,
        });
        let (parts, body) = response.into_parts();
        let collected = match body.collect().await {
            Ok(collected) => collected.to_bytes().to_vec(),
            Err(error) => {
                warn!(%error, "failed to read response body before authentication retry");
                return Response::from_parts(parts, hudsucker::Body::empty());
            }
        };
        let initial = ResponseInfo {
            status,
            headers: parts
                .headers
                .iter()
                .map(|(name, value)| {
                    (
                        name.as_str().to_string(),
                        value.to_str().unwrap_or_default().to_string(),
                    )
                })
                .collect(),
            body: collected.clone(),
        };
        let scope = if status == 407 {
            AuthScope::Proxy
        } else {
            AuthScope::Origin
        };
        let header_name = if scope == AuthScope::Proxy {
            "proxy-authorization"
        } else {
            "authorization"
        };
        let runtime = self.network.snapshot();
        let auth_info = AuthRequestInfo {
            host: host.clone(),
            method: request.method.clone(),
            uri: uri
                .path_and_query()
                .map(|value| value.as_str().to_string())
                .unwrap_or_else(|| "/".to_string()),
            body: request.body.clone(),
        };
        let method = request.method.clone();
        let headers = request.headers.clone();
        let body_bytes = request.body.clone();
        let client = self.client.clone();
        let send = move |authorization: Option<String>| {
            let client = client.clone();
            let method = method.clone();
            let uri = uri.clone();
            let headers = headers.clone();
            let body_bytes = body_bytes.clone();
            async move {
                send_upstream(
                    client,
                    method,
                    uri,
                    headers,
                    body_bytes,
                    authorization,
                    header_name,
                )
                .await
            }
        };
        let context = crate::network::auth::engine::AuthContext {
            runtime: &runtime,
            port,
            scope,
            request: &auth_info,
        };
        let final_response = self.network.auth().authorize(&context, initial, send).await;
        let unchanged = final_response.status == status && final_response.body == collected;
        if unchanged {
            return Response::from_parts(
                parts,
                hudsucker::Body::from(Full::new(Bytes::from(collected))),
            );
        }
        let mut builder = Response::builder().status(final_response.status);
        for (name, value) in &final_response.headers {
            if let (Ok(name), Ok(value)) = (
                http::header::HeaderName::from_bytes(name.as_bytes()),
                http::header::HeaderValue::from_str(value),
            ) {
                builder = builder.header(name, value);
            }
        }
        builder
            .body(hudsucker::Body::from(Full::new(Bytes::from(
                final_response.body,
            ))))
            .unwrap_or_else(|_| {
                Response::from_parts(
                    parts,
                    hudsucker::Body::from(Full::new(Bytes::from(collected))),
                )
            })
    }
}

async fn send_upstream(
    client: UpstreamClient,
    method: String,
    uri: Uri,
    headers: std::collections::BTreeMap<String, String>,
    body: Vec<u8>,
    authorization: Option<String>,
    header_name: &str,
) -> Result<ResponseInfo, String> {
    let builder = http::Request::builder().method(method.as_str()).uri(uri);
    let mut builder = builder;
    for (name, value) in &headers {
        if name.eq_ignore_ascii_case(header_name) {
            continue;
        }
        if let (Ok(name), Ok(value)) = (
            http::header::HeaderName::from_bytes(name.as_bytes()),
            http::header::HeaderValue::from_str(value),
        ) {
            builder = builder.header(name, value);
        }
    }
    if let Some(value) = authorization {
        builder = builder.header(header_name, value);
    }
    let request = builder
        .body(Full::new(Bytes::from(body)))
        .map_err(|error| format!("构建认证重试请求失败: {error}"))?;
    let response: Response<Incoming> = client
        .request(request)
        .await
        .map_err(|error| format!("认证重试请求失败: {error}"))?;
    let status = response.status().as_u16();
    let headers = response
        .headers()
        .iter()
        .map(|(name, value)| {
            (
                name.as_str().to_string(),
                value.to_str().unwrap_or_default().to_string(),
            )
        })
        .collect();
    let body = response
        .into_body()
        .collect()
        .await
        .map_err(|error| format!("读取认证重试响应失败: {error}"))?
        .to_bytes()
        .to_vec();
    Ok(ResponseInfo {
        status,
        headers,
        body,
    })
}

/// 流式响应执行计划：store=是否 tee 聚合入库；idle_timeout=块间空闲截断（None=不截断）。
pub struct StreamingPlan {
    pub store: bool,
    pub idle_timeout: Option<std::time::Duration>,
}

fn is_event_stream(headers: &http::HeaderMap) -> bool {
    headers
        .get(http::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(';').next())
        .map(|mime| mime.trim().eq_ignore_ascii_case("text/event-stream"))
        .unwrap_or(false)
}

#[cfg(test)]
mod sse_tests {
    use super::is_event_stream;

    #[test]
    fn detects_event_stream_content_type() {
        let mut headers = http::HeaderMap::new();
        assert!(!is_event_stream(&headers));
        headers.insert(
            http::header::CONTENT_TYPE,
            http::HeaderValue::from_static("Text/Event-Stream; charset=utf-8"),
        );
        assert!(is_event_stream(&headers));
        headers.insert(
            http::header::CONTENT_TYPE,
            http::HeaderValue::from_static("text/plain"),
        );
        assert!(!is_event_stream(&headers));
    }
}

//! 重放/入侵器的 401/407 认证重试：reqwest 重发并替换最终响应。

use std::collections::HashMap;

use reqwest::header::{HeaderName, HeaderValue};
use reqwest::{Client, Url};

use crate::network::auth::engine::AuthContext;
use crate::network::auth::{AuthRequestInfo, AuthScope, ResponseInfo};

use super::parse::response_headers_to_map;
use super::ReplayService;

pub struct AuthExchange {
    pub status_code: i64,
    pub status_text: String,
    pub response_headers: HashMap<String, String>,
    pub raw_body: Vec<u8>,
}

impl ReplayService {
    /// 发送后的认证处理：401 用平台认证规则、407 用上游代理规则重试（最多 3 轮）。
    pub(super) async fn authenticated_exchange(
        &self,
        client: &Client,
        method_text: &str,
        url_text: &str,
        headers: &HashMap<String, String>,
        body_bytes: &[u8],
        response: reqwest::Response,
    ) -> Result<AuthExchange, String> {
        let status = response.status().as_u16();
        let headers_map = response_headers_to_map(response.headers());
        let raw_body = response
            .bytes()
            .await
            .map_err(|error| format!("failed to read replay response: {error}"))?
            .to_vec();
        if status != 401 && status != 407 {
            return Ok(auth_exchange(status, headers_map, raw_body));
        }
        let Ok(url) = Url::parse(url_text) else {
            return Ok(auth_exchange(status, headers_map, raw_body));
        };
        let Some(host) = url.host_str().map(str::to_string) else {
            return Ok(auth_exchange(status, headers_map, raw_body));
        };
        let port = url.port_or_known_default().unwrap_or(80);
        let runtime = self.network.snapshot();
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
        let initial = ResponseInfo {
            status,
            headers: headers_map
                .iter()
                .map(|(name, value)| (name.clone(), value.clone()))
                .collect(),
            body: raw_body.clone(),
        };
        let auth_info = AuthRequestInfo {
            host: host.clone(),
            method: method_text.to_string(),
            uri: match url.query() {
                Some(query) => format!("{}?{query}", url.path()),
                None => url.path().to_string(),
            },
            body: body_bytes.to_vec(),
        };
        let context = AuthContext {
            runtime: &runtime,
            host: &host,
            port,
            scope,
            request: &auth_info,
        };
        let method = method_text.to_string();
        let url_owned = url.clone();
        let headers_owned = headers.clone();
        let body_owned = body_bytes.to_vec();
        let send = move |authorization: Option<String>| {
            let client = client.clone();
            let method = method.clone();
            let url = url_owned.clone();
            let headers = headers_owned.clone();
            let body = body_owned.clone();
            async move {
                send_replay(
                    client,
                    method,
                    url,
                    headers,
                    body,
                    authorization,
                    header_name,
                )
                .await
            }
        };
        let final_response = self.network.auth().authorize(&context, initial, send).await;
        Ok(auth_exchange(
            final_response.status,
            final_response
                .headers
                .into_iter()
                .collect::<HashMap<String, String>>(),
            final_response.body,
        ))
    }
}

fn auth_exchange(status: u16, headers: HashMap<String, String>, body: Vec<u8>) -> AuthExchange {
    let status_text = reqwest::StatusCode::from_u16(status)
        .ok()
        .and_then(|code| code.canonical_reason().map(str::to_string))
        .map(|reason| format!("{status} {reason}"))
        .unwrap_or_else(|| status.to_string());
    AuthExchange {
        status_code: i64::from(status),
        status_text,
        response_headers: headers,
        raw_body: body,
    }
}

async fn send_replay(
    client: Client,
    method: String,
    url: Url,
    headers: HashMap<String, String>,
    body: Vec<u8>,
    authorization: Option<String>,
    header_name: &str,
) -> Result<ResponseInfo, String> {
    let mut builder = client.request(
        reqwest::Method::from_bytes(method.as_bytes())
            .map_err(|error| format!("无效的请求方法: {error}"))?,
        url,
    );
    let mut header_map = reqwest::header::HeaderMap::new();
    for (name, value) in &headers {
        if name.eq_ignore_ascii_case(header_name) {
            continue;
        }
        if let (Ok(name), Ok(value)) = (
            HeaderName::from_bytes(name.as_bytes()),
            HeaderValue::from_str(value),
        ) {
            header_map.insert(name, value);
        }
    }
    builder = builder.headers(header_map);
    if let Some(value) = authorization {
        builder = builder.header(header_name, value);
    }
    if !body.is_empty() {
        builder = builder.body(body);
    }
    let response = builder
        .send()
        .await
        .map_err(|error| format!("认证重试请求失败: {error}"))?;
    let status = response.status().as_u16();
    let headers = response_headers_to_map(response.headers());
    let body = response
        .bytes()
        .await
        .map_err(|error| format!("读取认证重试响应失败: {error}"))?
        .to_vec();
    Ok(ResponseInfo {
        status,
        headers: headers.into_iter().collect(),
        body,
    })
}

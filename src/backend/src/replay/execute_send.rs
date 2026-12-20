//! 重放发送与重定向循环（从 execute.rs 拆出控制文件行数）。
//! 错误以纯字符串返回，由 execute 内核在正确敏感边界包装为 ExecuteFailure。

use std::collections::HashMap;

use reqwest::header::{HeaderName, HeaderValue, USER_AGENT};
use reqwest::{Client, Method, Url};

use super::super::redirect_gate::RedirectGate;
use super::super::ReplayService;

pub(super) struct SendParams<'a> {
    pub client: &'a Client,
    pub gate: Option<&'a RedirectGate>,
    pub method: Method,
    pub url: Url,
    pub headers: &'a HashMap<String, String>,
    pub body: &'a [u8],
}

impl ReplayService {
    pub(super) async fn send_with_redirects(
        &self,
        params: SendParams<'_>,
    ) -> Result<crate::replay::auth_bridge::AuthExchange, String> {
        let SendParams {
            client,
            gate,
            method,
            url,
            headers,
            body,
        } = params;
        let redirect_settings = self.network.snapshot().settings.http.redirects.clone();
        let mut current_method = method;
        let mut current_url = url.clone();
        let mut current_body = body.to_vec();
        let mut hops = 0usize;
        let auth_exchange = loop {
            let mut builder = client.request(current_method.clone(), current_url.clone());
            let mut header_map = reqwest::header::HeaderMap::new();
            for (name, value) in headers {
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
            if !current_body.is_empty() {
                builder = builder.body(current_body.clone());
            }
            let response = builder
                .send()
                .await
                .map_err(|error| format!("重放请求失败: {error}"))?;
            let exchange = self
                .authenticated_exchange(
                    client,
                    current_method.as_str(),
                    current_url.as_str(),
                    headers,
                    &current_body,
                    response,
                )
                .await?;
            let status = reqwest::StatusCode::from_u16(exchange.status_code as u16)
                .unwrap_or(reqwest::StatusCode::OK);
            let next = crate::network::http_behavior::redirect_target(
                &redirect_settings,
                &current_url,
                status,
                &exchange.response_headers,
                &exchange.raw_body,
            );
            let Some(next_url) = next else {
                break exchange;
            };
            if hops >= 10 {
                break exchange;
            }
            if let Some(gate) = gate {
                if !gate.allows(&next_url) {
                    break exchange;
                }
            }
            hops += 1;
            match exchange.status_code {
                303 => {
                    current_method = reqwest::Method::GET;
                    current_body.clear();
                }
                301 | 302 if current_method == reqwest::Method::POST => {
                    current_method = reqwest::Method::GET;
                    current_body.clear();
                }
                _ => {}
            }
            current_url = next_url;
        };
        Ok(auth_exchange)
    }
}

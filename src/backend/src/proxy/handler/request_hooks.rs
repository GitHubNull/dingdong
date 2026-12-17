//! 请求替换钩子编排：会话自动替换（代理通道，默认关闭）之后执行环境变量替换，
//! 让历史记录与上行请求看到替换后的报文。

use std::collections::HashMap;

use http::{header, Uri};

use super::super::meta::{non_empty, request_meta, sync_content_length_after_rewrite, RequestMeta};
use super::session_hook;
use super::CaptureState;
use crate::environment::{EnvChannel, EnvironmentService};
use crate::scope::ScopeConfig;
use crate::utils::http_decode::header_value;

/// 依次执行会话自动替换与环境变量替换；返回是否发生了改写。
pub(super) async fn apply(
    state: &CaptureState,
    scope: &ScopeConfig,
    parts: &mut http::request::Parts,
    headers: &mut HashMap<String, String>,
    body: &mut Vec<u8>,
    meta: &mut RequestMeta,
) -> bool {
    let session_changed =
        session_hook::apply(&state.session, scope, &meta.url, parts, headers, body);
    let environment_changed =
        apply_environment(&state.environment, parts, headers, body, meta).await;
    session_changed || environment_changed
}

/// 按 `{{变量名}}` 规则改写 URL/头/正文；返回是否发生了替换。
async fn apply_environment(
    environment: &std::sync::Arc<EnvironmentService>,
    parts: &mut http::request::Parts,
    headers: &mut HashMap<String, String>,
    body: &mut Vec<u8>,
    meta: &mut RequestMeta,
) -> bool {
    let Some(mut substitution) = environment.prepare(EnvChannel::History) else {
        return false;
    };
    let mut next_headers = headers.clone();
    let mut next_body = body.clone();
    let mut next_url = meta.url.clone();
    let mut url_changed = substitution.apply_url(&mut next_url).await && next_url != meta.url;
    if url_changed {
        match next_url.parse::<Uri>() {
            Ok(uri) => parts.uri = uri,
            Err(_) => url_changed = false,
        }
    }
    let headers_changed = substitution.apply_headers_map(&mut next_headers).await;
    let content_type = non_empty(header_value(&next_headers, "content-type"));
    let body_changed = substitution
        .apply_body(content_type.as_deref(), &mut next_body)
        .await;
    if !url_changed && !headers_changed && !body_changed {
        return false;
    }
    if headers_changed {
        for (name, value) in &next_headers {
            if headers.get(name) == Some(value) {
                continue;
            }
            let Ok(header_name) = header::HeaderName::from_bytes(name.as_bytes()) else {
                continue;
            };
            let Ok(header_value) = header::HeaderValue::from_str(value) else {
                continue;
            };
            parts.headers.insert(header_name, header_value);
        }
        *headers = next_headers;
    }
    if body_changed {
        *body = next_body;
    }
    sync_content_length_after_rewrite(&mut parts.headers, body.len());
    if url_changed || headers_changed {
        *meta = request_meta(parts, headers);
    }
    true
}

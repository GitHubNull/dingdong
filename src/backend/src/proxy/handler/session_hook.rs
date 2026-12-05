//! 会话自动替换（代理通道，默认关闭）：拦截与插件 PreSend 之后、Mock 与入库之前。

use std::collections::HashMap;

use http::header;

use super::super::meta::sync_content_length_after_rewrite;
use crate::session::{SessionChannel, SessionService};

/// 尝试按激活会话改写请求；返回是否发生了替换。
pub(super) fn apply(
    session: &SessionService,
    scope: &crate::scope::ScopeConfig,
    url: &str,
    parts: &mut http::request::Parts,
    headers: &mut HashMap<String, String>,
    body: &mut Vec<u8>,
) -> bool {
    let mut session_headers = headers.clone();
    let mut session_body = body.clone();
    let hit = session.apply_if_enabled(
        SessionChannel::Proxy,
        url,
        scope,
        &mut session_headers,
        &mut session_body,
    );
    if hit.is_none() || (session_headers == *headers && session_body == *body) {
        return false;
    }
    for (name, value) in &session_headers {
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
    *headers = session_headers;
    *body = session_body;
    sync_content_length_after_rewrite(&mut parts.headers, body.len());
    true
}

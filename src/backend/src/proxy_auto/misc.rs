//! Burp Proxy settings > Miscellaneous 对齐的请求/响应行为。
//! 请求侧挂在收 body 之后、拦截判定之前（拦截视图看到解压后内容，Burp 语义）；
//! 响应侧挂在全量缓冲之后；流式响应跳过（无法缓冲解码）。
//! 平台限制：hudsucker `normalize_request` 强制上行 HTTP/1.1，上行版本不可改写。

use http::HeaderMap;
use hudsucker::hyper::header;
use hudsucker::hyper::{StatusCode, Version};

use super::config::MiscConfig;
use crate::utils::http_decode::decode_body;

const PROXY_RESIDUE_HEADERS: [&str; 3] = [
    "proxy-authorization",
    "proxy-authenticate",
    "proxy-connection",
];

/// 应用 Misc 配置到入站请求（拦截/匹配替换/插件之前）。返回是否改动了请求。
pub fn apply_request_misc(
    misc: &MiscConfig,
    parts: &mut http::request::Parts,
    body: &mut Vec<u8>,
) -> bool {
    let mut changed = false;
    if misc.strip_proxy_headers {
        changed |= strip_proxy_residue_headers(&mut parts.headers);
    }
    if misc.set_connection_header_on_requests && is_http1(parts.version) {
        changed |= ensure_connection_keep_alive(&mut parts.headers);
    }
    if misc.unpack_requests {
        changed |= unpack_body(&mut parts.headers, body);
    }
    changed
}

/// 应用 Misc 配置到缓冲响应（入库前，即入库的即解压后字节）。
pub fn apply_response_misc(
    misc: &MiscConfig,
    parts: &mut http::response::Parts,
    body: &mut Vec<u8>,
) -> bool {
    let mut changed = false;
    if misc.unpack_responses {
        changed |= unpack_body(&mut parts.headers, body);
    }
    if misc.set_connection_close_on_response {
        parts
            .headers
            .insert(header::CONNECTION, "close".parse().unwrap());
        changed = true;
    }
    if misc.http10_responses_to_client && is_http1(parts.version) {
        parts.version = Version::HTTP_10;
        changed = true;
    }
    changed
}

fn is_http1(version: Version) -> bool {
    matches!(version, Version::HTTP_10 | Version::HTTP_11)
}

fn strip_proxy_residue_headers(headers: &mut HeaderMap) -> bool {
    let mut changed = false;
    for name in PROXY_RESIDUE_HEADERS {
        changed |= headers.remove(name).is_some();
    }
    changed
}

/// Burp「Set Connection header on incoming requests」：HTTP/1 请求缺失时补
/// `Connection: keep-alive`（与 network HTTP 节 keep-alive 默认开一致）。
fn ensure_connection_keep_alive(headers: &mut HeaderMap) -> bool {
    if headers.contains_key(header::CONNECTION) {
        return false;
    }
    headers.insert(header::CONNECTION, "keep-alive".parse().unwrap());
    true
}

/// 按 Content-Encoding 解压 body；成功（输出与输入不同）才删编码头并同步长度，
/// 解码失败保持原样，避免下游按 identity 误读。
fn unpack_body(headers: &mut HeaderMap, body: &mut Vec<u8>) -> bool {
    let Some(encoding) = headers
        .get(header::CONTENT_ENCODING)
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
    else {
        return false;
    };
    if encoding.is_empty() || body.is_empty() {
        return false;
    }
    let decoded = decode_body(body, encoding);
    if decoded == *body {
        return false;
    }
    *body = decoded;
    headers.remove(header::CONTENT_ENCODING);
    headers.remove(header::TRANSFER_ENCODING);
    crate::proxy::meta::update_content_length_header(headers, body.len(), true);
    true
}

/// suppress_error_messages 关闭时（Burp 默认）返回带错误描述的 HTML 错误页；
/// 开启时返回空 502（不向浏览器泄露错误详情）。
pub fn proxy_error_response(
    suppress: bool,
    message: &str,
) -> hudsucker::hyper::Response<hudsucker::Body> {
    let builder = hudsucker::hyper::Response::builder().status(StatusCode::BAD_GATEWAY);
    if !suppress {
        return builder
            .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
            .body(hudsucker::Body::from(error_page_html(message)))
            .expect("failed to build error response");
    }
    builder
        .body(hudsucker::Body::empty())
        .expect("failed to build error response")
}

fn error_page_html(message: &str) -> String {
    let escaped = message
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    format!(
        "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>502 Bad Gateway</title></head>\
         <body><h1>502 Bad Gateway</h1><p>叮咚代理无法转发该请求。</p><pre>{escaped}</pre></body></html>"
    )
}

#[cfg(test)]
#[path = "misc_tests.rs"]
mod tests;

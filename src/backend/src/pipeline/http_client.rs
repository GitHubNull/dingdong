//! httpRequest 节点专用客户端：rustls、不跟随重定向、不读系统代理、流式限额读取。

use std::sync::OnceLock;
use std::time::Duration;

use futures_util::StreamExt;

fn client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .use_rustls_tls()
            .redirect(reqwest::redirect::Policy::none())
            .no_proxy()
            .build()
            .expect("reqwest client 构建失败")
    })
}

pub struct HttpResponseData {
    pub status: u16,
    /// 响应头（保留给 W6+ 的响应头回写扩展；当前不消费）。
    #[allow(dead_code)]
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
}

/// 发起 HTTP 请求：仅 http/https；响应体流式累计并限制大小。
pub async fn send(
    method: &str,
    url: &str,
    headers: &[(String, String)],
    body: Vec<u8>,
    timeout: Duration,
    max_response_bytes: usize,
) -> Result<HttpResponseData, String> {
    if body.len() > 1024 * 1024 {
        return Err("httpRequest 请求体超过 1 MiB 上限".to_string());
    }
    let method: reqwest::Method = method
        .parse()
        .map_err(|_| format!("非法 HTTP 方法: {method}"))?;
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Err("httpRequest 仅支持 http/https URL".to_string());
    }
    let mut request = client().request(method, url).timeout(timeout).body(body);
    for (name, value) in headers {
        request = request.header(name, value);
    }
    let response = request
        .send()
        .await
        .map_err(|error| format!("HTTP 请求失败: {error}"))?;
    let status = response.status().as_u16();
    let headers: Vec<(String, String)> = response
        .headers()
        .iter()
        .map(|(name, value)| {
            (
                name.as_str().to_string(),
                String::from_utf8_lossy(value.as_bytes()).into_owned(),
            )
        })
        .collect();
    let mut body = Vec::new();
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|error| format!("读取响应失败: {error}"))?;
        if body.len() + chunk.len() > max_response_bytes {
            return Err(format!(
                "httpRequest 响应体超过上限 {} KiB",
                max_response_bytes / 1024
            ));
        }
        body.extend_from_slice(&chunk);
    }
    Ok(HttpResponseData {
        status,
        headers,
        body,
    })
}

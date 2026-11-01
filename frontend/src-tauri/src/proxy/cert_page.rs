use hudsucker::hyper::header;
use hudsucker::hyper::{Request, Response, StatusCode};
use hudsucker::Body;

use super::skip;

pub fn intercept_cert_page(
    request: &Request<Body>,
    ca_pem: &str,
    proxy_port: u16,
) -> Option<Response<Body>> {
    let authority = request
        .uri()
        .authority()
        .map(|value| value.to_string())
        .or_else(|| {
            request
                .headers()
                .get(header::HOST)
                .and_then(|value| value.to_str().ok())
                .map(str::to_string)
        })
        .unwrap_or_default();
    let (host, port) = skip::split_authority(&authority);
    let host = host.to_ascii_lowercase();

    if host == "dingdong" {
        return Some(ca_response(ca_pem));
    }
    if matches!(host.as_str(), "localhost" | "127.0.0.1" | "::1") && port == Some(proxy_port) {
        let path = request.uri().path();
        if path == "/cert" || path == "/ca.crt" {
            return Some(ca_response(ca_pem));
        }
        return Some(landing_response(proxy_port));
    }
    None
}

fn ca_response(ca_pem: &str) -> Response<Body> {
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "application/x-x509-ca-cert")
        .header(
            header::CONTENT_DISPOSITION,
            r#"attachment; filename="dingdong-ca.crt""#,
        )
        .body(Body::from(ca_pem.to_string()))
        .expect("failed to build CA response")
}

fn landing_response(proxy_port: u16) -> Response<Body> {
    let html = format!(
        r#"<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<title>叮咚 CA 证书下载</title></head><body style="font-family:sans-serif;max-width:640px;margin:48px auto">
<h2>叮咚代理运行中</h2><p>下载 CA 根证书并安装到系统信任存储：</p>
<p><a href="/cert">下载 CA 证书（dingdong-ca.crt）</a></p>
<p>代理端口：{}</p></body></html>"#,
        proxy_port
    );
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
        .body(Body::from(html))
        .expect("failed to build certificate landing page")
}

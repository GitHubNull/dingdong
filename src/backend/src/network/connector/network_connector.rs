//! 自定义上游 TCP 连接器：SOCKS5/链式上游代理/DNS 覆盖/IP 版本偏好/超时。
//!
//! TLS 由外层 hyper-rustls 完成：SNI 取自原始 URI 主机名，
//! 因此 DNS 覆盖与隧道化只改变拨号方式，不影响证书校验与 Host 头。
//! HTTPS 目标走上游代理时建立 CONNECT 隧道；HTTP 目标直连代理并以
//! absolute-form 发送请求行（Connected::proxy(true)）。

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::task::{Context, Poll};

use http::Uri;
use hyper_util::rt::TokioIo;
use tokio::net::TcpStream;
use tokio::time::timeout;
use tower_service::Service;

use crate::network::runtime::NetworkRuntime;

use super::resolver;
use super::socks::{self, SocksRequest};
use super::streams::{BoxedStream, DialedStream, IdleTimeoutStream, PrefixedStream};
use super::tunnel::{self, TunnelRequest};

#[derive(Clone)]
pub struct NetworkConnector {
    runtime: Arc<NetworkRuntime>,
}

impl NetworkConnector {
    pub fn new(runtime: Arc<NetworkRuntime>) -> Self {
        Self { runtime }
    }
}

impl Service<Uri> for NetworkConnector {
    type Response = TokioIo<DialedStream>;
    type Error = String;
    type Future = Pin<Box<dyn Future<Output = Result<Self::Response, String>> + Send>>;

    fn poll_ready(&mut self, _cx: &mut Context<'_>) -> Poll<Result<(), Self::Error>> {
        Poll::Ready(Ok(()))
    }

    fn call(&mut self, uri: Uri) -> Self::Future {
        let runtime = Arc::clone(&self.runtime);
        Box::pin(async move { dial(&runtime, &uri).await.map(TokioIo::new) })
    }
}

/// 打通到目标（经 SOCKS / 上游代理隧道 / 直连），HTTPS 目标在本层完成 TLS。
pub async fn dial(runtime: &NetworkRuntime, uri: &Uri) -> Result<DialedStream, String> {
    let host = uri
        .host()
        .ok_or_else(|| "上游请求缺少主机名".to_string())?
        .trim_matches(['[', ']'])
        .to_string();
    let port = uri.port_u16().unwrap_or(match uri.scheme_str() {
        Some("https") => 443,
        _ => 80,
    });
    let tls = uri.scheme_str() == Some("https");
    tracing::debug!(host, port, tls, uri = %uri, "network connector dial");
    let (stream, proxied, h2) = route(runtime, &host, port, tls).await?;
    Ok(
        IdleTimeoutStream::new(stream, runtime.response_idle_timeout)
            .with_proxied(proxied)
            .with_h2(h2),
    )
}

async fn route(
    runtime: &NetworkRuntime,
    host: &str,
    port: u16,
    tls: bool,
) -> Result<(BoxedStream, bool, bool), String> {
    let Some(rule) = runtime.upstream_for(host, port) else {
        let stream = dial_node(runtime, host, port).await?;
        return finish_route(runtime, host, port, stream, false, tls).await;
    };
    let proxy_host = rule.proxy_host.trim();
    if proxy_host.is_empty() {
        let stream = dial_node(runtime, host, port).await?;
        return finish_route(runtime, host, port, stream, false, tls).await;
    }
    if tls {
        let base = dial_node(runtime, proxy_host, rule.proxy_port).await?;
        let request = TunnelRequest {
            target_host: host,
            target_port: port,
            auth: super::tunnel::TunnelAuth {
                auth_type: rule.auth_type,
                username: &rule.username,
                password: &rule.password,
                domain: &rule.domain,
                workstation: &rule.domain_hostname,
                spnego: rule.spnego_encoding,
                scheme: rule.negotiate_auth_scheme,
            },
        };
        let (stream, remainder) = tunnel::negotiate(base, &request).await?;
        let stream = BoxedStream::new(PrefixedStream::new(remainder, stream));
        finish_route(runtime, host, port, stream, false, true).await
    } else {
        // HTTP 目标：连接代理本身，hyper 依据 Connected::proxy(true) 发送 absolute-form。
        Ok((
            dial_node(runtime, proxy_host, rule.proxy_port).await?,
            true,
            false,
        ))
    }
}

async fn finish_route(
    runtime: &NetworkRuntime,
    host: &str,
    port: u16,
    stream: BoxedStream,
    proxied: bool,
    tls: bool,
) -> Result<(BoxedStream, bool, bool), String> {
    if !tls {
        return Ok((stream, proxied, false));
    }
    let (stream, h2) = crate::network::tls::connect_tls(runtime, host, port, stream).await?;
    Ok((stream, proxied, h2))
}

/// 到节点（目标或代理主机）的底层连接：SOCKS5（未命中绕过列表）优先，否则直连。
async fn dial_node(runtime: &NetworkRuntime, host: &str, port: u16) -> Result<BoxedStream, String> {
    if let Some(socks) = runtime.socks.as_ref() {
        if !socks.bypasses(host, port) {
            let request = SocksRequest {
                socks,
                target_host: host,
                target_port: port,
            };
            let stream = socks::connect(runtime, &request).await?;
            return Ok(BoxedStream::new(stream));
        }
    }
    let stream = dial_tcp(runtime, host, port).await?;
    Ok(BoxedStream::new(stream))
}

async fn dial_tcp(runtime: &NetworkRuntime, host: &str, port: u16) -> Result<TcpStream, String> {
    let addrs = resolver::resolve(runtime, host, port).await?;
    let mut last_error = None;
    for addr in addrs {
        let attempt = TcpStream::connect(addr);
        let result = match runtime.connect_timeout {
            Some(limit) => match timeout(limit, attempt).await {
                Ok(result) => result,
                Err(_) => {
                    last_error = Some(format!("连接 {addr} 超时"));
                    continue;
                }
            },
            None => attempt.await,
        };
        match result {
            Ok(stream) => {
                let _ = stream.set_nodelay(true);
                return Ok(stream);
            }
            Err(error) => last_error = Some(format!("连接 {addr} 失败: {error}")),
        }
    }
    Err(last_error.unwrap_or_else(|| format!("无法连接 {host}:{port}")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::SocketAddr;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    fn runtime_with(settings: crate::network::settings::NetworkSettings) -> Arc<NetworkRuntime> {
        Arc::new(NetworkRuntime::build(&settings).unwrap())
    }

    #[tokio::test]
    async fn dials_through_dns_override_and_keeps_host_in_uri() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr: SocketAddr = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            socket.write_all(b"pong").await.unwrap();
            socket.shutdown().await.ok();
        });

        let mut settings = crate::network::settings::NetworkSettings::default();
        settings.dns.overrides = vec![crate::network::settings::DnsOverrideRule {
            hostname: "override.test".into(),
            ip_address: addr.ip().to_string(),
            ..Default::default()
        }];
        let runtime = runtime_with(settings);
        let uri: Uri = format!("http://override.test:{}/", addr.port())
            .parse()
            .unwrap();
        let mut stream = dial(&runtime, &uri).await.unwrap();
        let mut buffer = [0u8; 4];
        stream.read_exact(&mut buffer).await.unwrap();
        assert_eq!(&buffer, b"pong");
        assert_eq!(uri.host(), Some("override.test"));
        server.await.unwrap();
    }

    #[tokio::test]
    async fn connect_error_is_reported() {
        let mut settings = crate::network::settings::NetworkSettings::default();
        settings.connections.timeouts.connect = 1;
        // 127.0.0.1:1 通常无监听 → 连接被拒，验证错误路径快速返回。
        settings.dns.overrides = vec![crate::network::settings::DnsOverrideRule {
            hostname: "refused.test".into(),
            ip_address: "127.0.0.1".into(),
            ..Default::default()
        }];
        let runtime = runtime_with(settings);
        let uri: Uri = "http://refused.test:1/".parse().unwrap();
        let started = std::time::Instant::now();
        let result = dial(&runtime, &uri).await;
        assert!(result.is_err());
        assert!(started.elapsed() < std::time::Duration::from_secs(5));
    }

    #[tokio::test]
    async fn missing_host_is_rejected() {
        let runtime = Arc::new(NetworkRuntime::build(&Default::default()).unwrap());
        let uri: Uri = "/relative".parse().unwrap();
        assert!(dial(&runtime, &uri).await.is_err());
    }

    #[tokio::test]
    async fn https_target_uses_connect_tunnel_to_upstream_proxy() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let proxy_port = listener.local_addr().unwrap().port();
        let saw_connect = tokio::spawn(async move {
            let (mut client, _) = listener.accept().await.unwrap();
            let mut request = Vec::new();
            let mut chunk = [0u8; 512];
            loop {
                let read = client.read(&mut chunk).await.unwrap();
                request.extend_from_slice(&chunk[..read]);
                if request.windows(4).any(|window| window == b"\r\n\r\n") {
                    break;
                }
            }
            client
                .write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                .await
                .unwrap();
            String::from_utf8_lossy(&request).to_string()
        });

        let mut settings = crate::network::settings::NetworkSettings::default();
        settings.connections.upstream_proxies = vec![crate::network::settings::UpstreamProxyRule {
            enabled: true,
            destination_host: "*.secure.test".into(),
            proxy_host: "127.0.0.1".into(),
            proxy_port,
            auth_type: crate::network::settings::ProxyAuthType::None,
            ..Default::default()
        }];
        let runtime = runtime_with(settings);
        let uri: Uri = "https://api.secure.test:443/".parse().unwrap();
        // 伪代理只完成 CONNECT 就关闭连接，隧道上的 TLS 握手失败属于预期。
        let _ = dial(&runtime, &uri).await;
        let request = saw_connect.await.unwrap();
        assert!(request.starts_with("CONNECT api.secure.test:443 HTTP/1.1"));
    }

    #[tokio::test]
    async fn http_target_connects_proxy_directly_with_proxy_flag() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let proxy_port = listener.local_addr().unwrap().port();
        let server = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buffer = [0u8; 128];
            let read = socket.read(&mut buffer).await.unwrap();
            socket.write_all(&buffer[..read]).await.unwrap();
        });

        let mut settings = crate::network::settings::NetworkSettings::default();
        settings.connections.upstream_proxies = vec![crate::network::settings::UpstreamProxyRule {
            enabled: true,
            destination_host: "*".into(),
            proxy_host: "127.0.0.1".into(),
            proxy_port,
            auth_type: crate::network::settings::ProxyAuthType::None,
            ..Default::default()
        }];
        let runtime = runtime_with(settings);
        let uri: Uri = "http://plain.test/".parse().unwrap();
        let mut stream = dial(&runtime, &uri).await.unwrap();
        stream
            .write_all(b"GET http://plain.test/ HTTP/1.1\r\n\r\n")
            .await
            .unwrap();
        let mut buffer = [0u8; 16];
        let read = stream.read(&mut buffer).await.unwrap();
        assert!(read > 0);
        server.await.unwrap();
    }
}

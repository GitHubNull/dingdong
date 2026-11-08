//! 自定义上游 TCP 连接器：DNS 覆盖/IP 版本偏好/连接与空闲超时（M2），
//! 链式上游代理与 SOCKS5 在 M3 接入同一拨号入口。
//!
//! TLS 由外层 hyper-rustls 完成：SNI 取自原始 URI 主机名，
//! 因此 DNS 覆盖只改变拨号地址，不影响证书校验与 Host 头。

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
use super::timeout_stream::IdleTimeoutStream;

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
    type Response = TokioIo<IdleTimeoutStream>;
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

/// 打通到目标（或链式代理）的 TCP 连接。
pub async fn dial(runtime: &NetworkRuntime, uri: &Uri) -> Result<IdleTimeoutStream, String> {
    let host = uri
        .host()
        .ok_or_else(|| "上游请求缺少主机名".to_string())?
        .trim_matches(['[', ']'])
        .to_string();
    let port = uri.port_u16().unwrap_or(match uri.scheme_str() {
        Some("https") => 443,
        _ => 80,
    });
    dial_direct(runtime, &host, port).await
}

async fn dial_direct(
    runtime: &NetworkRuntime,
    host: &str,
    port: u16,
) -> Result<IdleTimeoutStream, String> {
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
                return Ok(IdleTimeoutStream::new(
                    stream,
                    runtime.response_idle_timeout,
                ));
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
    use std::sync::Arc;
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
}

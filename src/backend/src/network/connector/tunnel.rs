//! HTTP 上游代理 CONNECT 隧道：在给定流上发送 CONNECT → 解析响应头 → 返回预读字节。
//! 407 时按配置的 Basic 凭据重试一次（NTLM 由 M5 认证引擎接管）。

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};

use crate::network::settings::ProxyAuthType;

const MAX_HEADER_BYTES: usize = 64 * 1024;

pub struct TunnelRequest<'a> {
    pub target_host: &'a str,
    pub target_port: u16,
    pub auth_type: ProxyAuthType,
    pub username: &'a str,
    pub password: &'a str,
}

/// 在已连接的代理流上完成 CONNECT 握手；返回流与握手时一并读到的后续字节。
/// Basic 凭据为预置发送；收到 407 直接报错（NTLM 多轮认证由 M5 引擎接管）。
pub async fn negotiate<S>(
    mut stream: S,
    request: &TunnelRequest<'_>,
) -> Result<(S, Vec<u8>), String>
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    let authority = format_authority(request.target_host, request.target_port);
    let authorization = preemptive_basic(request);
    send_connect(&mut stream, &authority, authorization.as_deref()).await?;
    let (status, remainder) = read_response_head(&mut stream).await?;
    match status {
        200..=299 => Ok((stream, remainder)),
        407 => Err(match request.auth_type {
            ProxyAuthType::None => "上游代理要求认证，但规则未配置认证类型".to_string(),
            ProxyAuthType::Basic => "上游代理认证失败（407），请检查用户名/密码".to_string(),
            ProxyAuthType::NtlmV1 | ProxyAuthType::NtlmV2 => {
                "上游代理要求 NTLM 认证（多轮握手在后续引擎接入）".to_string()
            }
        }),
        status => Err(format!(
            "上游代理拒绝 CONNECT（HTTP {status}）: {}",
            String::from_utf8_lossy(&remainder)
                .lines()
                .take(1)
                .collect::<String>()
        )),
    }
}

fn format_authority(host: &str, port: u16) -> String {
    if host.contains(':') && !host.starts_with('[') {
        format!("[{host}]:{port}")
    } else {
        format!("{host}:{port}")
    }
}

fn preemptive_basic(request: &TunnelRequest<'_>) -> Option<String> {
    if request.auth_type != ProxyAuthType::Basic || request.username.is_empty() {
        return None;
    }
    let token = STANDARD.encode(format!("{}:{}", request.username, request.password));
    Some(format!("Basic {token}"))
}

async fn send_connect<S: AsyncWrite + Unpin>(
    stream: &mut S,
    authority: &str,
    authorization: Option<&str>,
) -> Result<(), String> {
    let mut request = format!(
        "CONNECT {authority} HTTP/1.1\r\nHost: {authority}\r\nProxy-Connection: Keep-Alive\r\n"
    );
    if let Some(value) = authorization {
        request.push_str(&format!("Proxy-Authorization: {value}\r\n"));
    }
    request.push_str("\r\n");
    stream
        .write_all(request.as_bytes())
        .await
        .map_err(|error| format!("发送 CONNECT 失败: {error}"))
}

/// 读取响应头直到 CRLFCRLF，返回状态码与可能一并读到的后续字节。
async fn read_response_head<S: AsyncRead + Unpin>(
    stream: &mut S,
) -> Result<(u16, Vec<u8>), String> {
    let mut buffer = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    loop {
        let read = stream
            .read(&mut chunk)
            .await
            .map_err(|error| format!("读取上游代理响应失败: {error}"))?;
        if read == 0 {
            return Err("上游代理在返回完整响应头前关闭了连接".to_string());
        }
        buffer.extend_from_slice(&chunk[..read]);
        if let Some(position) = find_header_end(&buffer) {
            let header = &buffer[..position];
            let remainder = buffer[position..].to_vec();
            return parse_status_line(header).map(|status| (status, remainder));
        }
        if buffer.len() > MAX_HEADER_BYTES {
            return Err("上游代理响应头过大".to_string());
        }
    }
}

fn find_header_end(buffer: &[u8]) -> Option<usize> {
    buffer
        .windows(4)
        .position(|window| window == b"\r\n\r\n")
        .map(|position| position + 4)
}

fn parse_status_line(header: &[u8]) -> Result<u16, String> {
    let text = String::from_utf8_lossy(header);
    let status_line = text.lines().next().unwrap_or_default();
    let mut parts = status_line.split_whitespace();
    let version = parts.next().unwrap_or_default();
    if !version.starts_with("HTTP/") {
        return Err(format!("上游代理响应不是 HTTP: {status_line}"));
    }
    let status = parts
        .next()
        .and_then(|value| value.parse::<u16>().ok())
        .ok_or_else(|| format!("无法解析上游代理状态行: {status_line}"))?;
    Ok(status)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;
    use tokio::net::TcpStream;

    #[test]
    fn parses_status_line() {
        assert_eq!(
            parse_status_line(b"HTTP/1.1 200 Connection Established\r\n\r\n").unwrap(),
            200
        );
        assert_eq!(
            parse_status_line(b"HTTP/1.1 407 Proxy Authentication Required").unwrap(),
            407
        );
        assert!(parse_status_line(b"garbage").is_err());
    }

    #[test]
    fn finds_header_end_with_remainder() {
        let buffer = b"HTTP/1.1 200 OK\r\n\r\npayload";
        let position = find_header_end(buffer).unwrap();
        assert_eq!(&buffer[position..], b"payload");
    }

    #[test]
    fn formats_authority_for_ipv6() {
        assert_eq!(format_authority("::1", 443), "[::1]:443");
        assert_eq!(format_authority("example.com", 443), "example.com:443");
    }

    #[test]
    fn preemptive_basic_only_for_basic_auth() {
        let request = TunnelRequest {
            target_host: "example.com",
            target_port: 443,
            auth_type: ProxyAuthType::Basic,
            username: "user",
            password: "pass",
        };
        assert_eq!(
            preemptive_basic(&request).unwrap(),
            format!("Basic {}", STANDARD.encode("user:pass"))
        );
        let none = TunnelRequest {
            auth_type: ProxyAuthType::None,
            ..request
        };
        assert!(preemptive_basic(&none).is_none());
    }

    #[tokio::test]
    async fn establishes_tunnel_against_local_proxy_stub() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let proxy_port = listener.local_addr().unwrap().port();
        let origin = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let origin_port = origin.local_addr().unwrap().port();
        let origin_task = tokio::spawn(async move {
            let (mut socket, _) = origin.accept().await.unwrap();
            let mut buffer = [0u8; 64];
            let read = socket.read(&mut buffer).await.unwrap();
            socket.write_all(&buffer[..read]).await.unwrap();
        });
        let proxy_task = tokio::spawn(async move {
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
            let text = String::from_utf8_lossy(&request).to_string();
            assert!(text.starts_with(&format!("CONNECT 127.0.0.1:{origin_port} HTTP/1.1")));
            let mut upstream = TcpStream::connect(("127.0.0.1", origin_port))
                .await
                .unwrap();
            client
                .write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                .await
                .unwrap();
            tokio::io::copy_bidirectional(&mut client, &mut upstream)
                .await
                .unwrap();
        });

        let stream = tokio::time::timeout(
            Duration::from_secs(5),
            TcpStream::connect(("127.0.0.1", proxy_port)),
        )
        .await
        .unwrap()
        .unwrap();
        let request = TunnelRequest {
            target_host: "127.0.0.1",
            target_port: origin_port,
            auth_type: ProxyAuthType::None,
            username: "",
            password: "",
        };
        let (mut tunnel, remainder) = negotiate(stream, &request).await.unwrap();
        assert!(remainder.is_empty());
        tunnel.write_all(b"ping").await.unwrap();
        let mut response = [0u8; 4];
        tunnel.read_exact(&mut response).await.unwrap();
        assert_eq!(&response, b"ping");
        drop(tunnel);
        proxy_task.await.unwrap();
        origin_task.await.unwrap();
    }

    #[tokio::test]
    async fn sends_preemptive_basic_credentials_and_reports_407() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let proxy_port = listener.local_addr().unwrap().port();
        let proxy_task = tokio::spawn(async move {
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
                .write_all(b"HTTP/1.1 407 Proxy Authentication Required\r\n\r\n")
                .await
                .unwrap();
            String::from_utf8_lossy(&request).to_string()
        });
        let stream = TcpStream::connect(("127.0.0.1", proxy_port)).await.unwrap();
        let request = TunnelRequest {
            target_host: "example.com",
            target_port: 443,
            auth_type: ProxyAuthType::Basic,
            username: "user",
            password: "secret",
        };
        let result = negotiate(stream, &request).await;
        assert!(result.is_err());
        let sent = proxy_task.await.unwrap();
        let expected = format!(
            "Proxy-Authorization: Basic {}",
            STANDARD.encode("user:secret")
        );
        assert!(sent.contains(&expected));
    }
}

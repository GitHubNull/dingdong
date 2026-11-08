//! CONNECT 隧道单元测试：状态行/头解析、预置 Basic 与 NTLM 多轮、隧道转发。

use super::*;
use std::time::Duration;
use tokio::net::TcpStream;

fn auth_basic<'a>(username: &'a str, password: &'a str) -> TunnelAuth<'a> {
    TunnelAuth {
        auth_type: ProxyAuthType::Basic,
        username,
        password,
        domain: "",
        workstation: "",
        spnego: SpnegoEncoding::Der,
        scheme: NegotiateAuthScheme::Negotiate,
    }
}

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
fn parses_header_lines() {
    let headers = parse_header_lines(
        b"HTTP/1.1 407 Auth\r\nProxy-Authenticate: NTLM abc\r\nContent-Length: 0\r\n\r\n",
    );
    assert!(headers
        .iter()
        .any(|(name, value)| name == "Proxy-Authenticate" && value == "NTLM abc"));
}

#[test]
fn formats_authority_for_ipv6() {
    assert_eq!(format_authority("::1", 443), "[::1]:443");
    assert_eq!(format_authority("example.com", 443), "example.com:443");
}

#[test]
fn preemptive_basic_only_with_supplied_values() {
    let auth = auth_basic("user", "pass");
    assert_eq!(
        preemptive_basic(&auth).unwrap(),
        format!("Basic {}", STANDARD.encode("user:pass"))
    );
    let anonymous = auth_basic("", "");
    assert!(preemptive_basic(&anonymous).is_none());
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
        auth: TunnelAuth {
            auth_type: ProxyAuthType::None,
            username: "",
            password: "",
            domain: "",
            workstation: "",
            spnego: SpnegoEncoding::Der,
            scheme: NegotiateAuthScheme::Negotiate,
        },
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
        auth: auth_basic("user", "secret"),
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

#[tokio::test]
async fn ntlm_proxy_auth_completes_three_rounds() {
    // 伪代理：第 1 轮 407（无令牌，要求 NTLM）→ 第 2 轮 407（带 Type2 挑战）→ 第 3 轮 200。
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let proxy_port = listener.local_addr().unwrap().port();
    let proxy_task = tokio::spawn(async move {
        let (mut client, _) = listener.accept().await.unwrap();
        let mut requests = Vec::new();
        for round in 0..3 {
            let mut request = Vec::new();
            let mut chunk = [0u8; 2048];
            loop {
                let read = client.read(&mut chunk).await.unwrap();
                request.extend_from_slice(&chunk[..read]);
                if request.windows(4).any(|window| window == b"\r\n\r\n") {
                    break;
                }
            }
            requests.push(String::from_utf8_lossy(&request).to_string());
            match round {
                0 => client
                    .write_all(b"HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: NTLM\r\n\r\n")
                    .await
                    .unwrap(),
                1 => {
                    let type2 = build_type2();
                    let token = STANDARD.encode(&type2);
                    let response = format!(
                        "HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: NTLM {token}\r\n\r\n"
                    );
                    client.write_all(response.as_bytes()).await.unwrap();
                }
                _ => client
                    .write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                    .await
                    .unwrap(),
            }
        }
        requests
    });
    let stream = TcpStream::connect(("127.0.0.1", proxy_port)).await.unwrap();
    let request = TunnelRequest {
        target_host: "secure.example",
        target_port: 443,
        auth: TunnelAuth {
            auth_type: ProxyAuthType::NtlmV2,
            username: "user",
            password: "pass",
            domain: "CORP",
            workstation: "WS",
            spnego: SpnegoEncoding::RawToken,
            scheme: NegotiateAuthScheme::Ntlm,
        },
    };
    let (_stream, _remainder) = negotiate(stream, &request).await.unwrap();
    let requests = proxy_task.await.unwrap();
    assert_eq!(requests.len(), 3);
    assert!(requests[0].starts_with("CONNECT secure.example:443"));
    assert!(requests[1].contains("Proxy-Authorization: NTLM"));
    assert!(requests[2].contains("Proxy-Authorization: NTLM"));
}

fn build_type2() -> Vec<u8> {
    let mut message = Vec::new();
    message.extend_from_slice(b"NTLMSSP\0");
    message.extend_from_slice(&2u32.to_le_bytes());
    message.extend_from_slice(&0u16.to_le_bytes());
    message.extend_from_slice(&0u16.to_le_bytes());
    message.extend_from_slice(&48u32.to_le_bytes());
    message.extend_from_slice(&0x0088_8205u32.to_le_bytes());
    message.extend_from_slice(&[1, 2, 3, 4, 5, 6, 7, 8]);
    message.extend_from_slice(&[0u8; 8]);
    message.extend_from_slice(&0u16.to_le_bytes());
    message.extend_from_slice(&0u16.to_le_bytes());
    message.extend_from_slice(&48u32.to_le_bytes());
    message
}

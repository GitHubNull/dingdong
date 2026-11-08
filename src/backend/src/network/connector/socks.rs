//! SOCKS5 拨号：域名模式（SOCKS5h，由代理解析）或本地解析后传 IP。
//! 仅支持 SOCKS5（SOCKS4 为已知限制）。

use std::net::SocketAddr;

use tokio::net::TcpStream;
use tokio_socks::tcp::Socks5Stream;

use crate::network::runtime::{NetworkRuntime, SocksRuntime};

use super::resolver;

pub struct SocksRequest<'a> {
    pub socks: &'a SocksRuntime,
    pub target_host: &'a str,
    pub target_port: u16,
}

pub async fn connect(
    runtime: &NetworkRuntime,
    request: &SocksRequest<'_>,
) -> Result<Socks5Stream<TcpStream>, String> {
    let proxy = format!("{}:{}", request.socks.host, request.socks.port);
    let target: Target = if request.socks.dns_over_socks {
        Target::Domain(request.target_host.to_string(), request.target_port)
    } else {
        let addrs = resolver::resolve(runtime, request.target_host, request.target_port).await?;
        Target::Address(addrs[0])
    };
    let connect = async {
        match target {
            Target::Domain(host, port) => {
                let target = (host.as_str(), port);
                let result = if request.socks.username.is_empty() {
                    Socks5Stream::connect(proxy.as_str(), target).await
                } else {
                    Socks5Stream::connect_with_password(
                        proxy.as_str(),
                        target,
                        request.socks.username.as_str(),
                        request.socks.password.as_str(),
                    )
                    .await
                };
                result.map_err(|error| format!("SOCKS5 拨号失败: {error}"))
            }
            Target::Address(addr) => {
                let result = if request.socks.username.is_empty() {
                    Socks5Stream::connect(proxy.as_str(), addr).await
                } else {
                    Socks5Stream::connect_with_password(
                        proxy.as_str(),
                        addr,
                        request.socks.username.as_str(),
                        request.socks.password.as_str(),
                    )
                    .await
                };
                result.map_err(|error| format!("SOCKS5 拨号失败: {error}"))
            }
        }
    };
    match runtime.connect_timeout {
        Some(limit) => match tokio::time::timeout(limit, connect).await {
            Ok(result) => result,
            Err(_) => Err(format!("连接 SOCKS 代理 {proxy} 超时")),
        },
        None => connect.await,
    }
}

enum Target {
    Domain(String, u16),
    Address(SocketAddr),
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    async fn socks_stub(require_password: bool) -> (u16, tokio::task::JoinHandle<(String, u16)>) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let task = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut greeting = [0u8; 2];
            socket.read_exact(&mut greeting).await.unwrap();
            assert_eq!(greeting[0], 5);
            let mut methods = vec![0u8; greeting[1] as usize];
            socket.read_exact(&mut methods).await.unwrap();
            if require_password {
                assert!(methods.contains(&2));
                socket.write_all(&[5, 2]).await.unwrap();
                let mut auth_header = [0u8; 2];
                socket.read_exact(&mut auth_header).await.unwrap();
                let mut username = vec![0u8; auth_header[1] as usize];
                socket.read_exact(&mut username).await.unwrap();
                let mut password_len = [0u8; 1];
                socket.read_exact(&mut password_len).await.unwrap();
                let mut password = vec![0u8; password_len[0] as usize];
                socket.read_exact(&mut password).await.unwrap();
                socket.write_all(&[1, 0]).await.unwrap();
            } else {
                assert!(methods.contains(&0));
                socket.write_all(&[5, 0]).await.unwrap();
            }
            let mut head = [0u8; 4];
            socket.read_exact(&mut head).await.unwrap();
            assert_eq!(head[0], 5);
            assert_eq!(head[1], 1);
            let target = match head[3] {
                1 => {
                    let mut addr = [0u8; 4];
                    socket.read_exact(&mut addr).await.unwrap();
                    std::net::Ipv4Addr::from(addr).to_string()
                }
                3 => {
                    let mut len = [0u8; 1];
                    socket.read_exact(&mut len).await.unwrap();
                    let mut host = vec![0u8; len[0] as usize];
                    socket.read_exact(&mut host).await.unwrap();
                    String::from_utf8(host).unwrap()
                }
                other => panic!("unexpected atyp {other}"),
            };
            let mut port_bytes = [0u8; 2];
            socket.read_exact(&mut port_bytes).await.unwrap();
            let target_port = u16::from_be_bytes(port_bytes);
            socket
                .write_all(&[5, 0, 0, 1, 0, 0, 0, 0, 0, 0])
                .await
                .unwrap();
            socket.write_all(b"ok").await.unwrap();
            (target, target_port)
        });
        (port, task)
    }

    fn runtime_with_socks(
        port: u16,
        dns_over_socks: bool,
        username: &str,
    ) -> std::sync::Arc<NetworkRuntime> {
        let mut settings = crate::network::settings::NetworkSettings::default();
        settings.connections.socks.enabled = true;
        settings.connections.socks.host = "127.0.0.1".into();
        settings.connections.socks.port = port;
        settings.connections.socks.dns_over_socks = dns_over_socks;
        settings.connections.socks.username = username.into();
        if !username.is_empty() {
            settings.connections.socks.password = "pass".into();
        }
        std::sync::Arc::new(NetworkRuntime::build(&settings).unwrap())
    }

    #[tokio::test]
    async fn dials_domain_through_socks_without_auth() {
        let (port, task) = socks_stub(false).await;
        let runtime = runtime_with_socks(port, true, "");
        let request = SocksRequest {
            socks: runtime.socks.as_ref().unwrap(),
            target_host: "remote.internal",
            target_port: 8443,
        };
        let mut stream = connect(&runtime, &request).await.unwrap();
        let mut buffer = [0u8; 2];
        stream.read_exact(&mut buffer).await.unwrap();
        assert_eq!(&buffer, b"ok");
        let (target, target_port) = task.await.unwrap();
        assert_eq!(target, "remote.internal");
        assert_eq!(target_port, 8443);
    }

    #[tokio::test]
    async fn dials_with_password_auth() {
        let (port, task) = socks_stub(true).await;
        let runtime = runtime_with_socks(port, true, "user");
        let request = SocksRequest {
            socks: runtime.socks.as_ref().unwrap(),
            target_host: "remote.internal",
            target_port: 443,
        };
        let _stream = connect(&runtime, &request).await.unwrap();
        let (target, _) = task.await.unwrap();
        assert_eq!(target, "remote.internal");
    }

    #[tokio::test]
    async fn local_dns_mode_sends_ip() {
        let (port, task) = socks_stub(false).await;
        let mut settings = crate::network::settings::NetworkSettings::default();
        settings.connections.socks.enabled = true;
        settings.connections.socks.host = "127.0.0.1".into();
        settings.connections.socks.port = port;
        settings.connections.socks.dns_over_socks = false;
        settings.dns.overrides = vec![crate::network::settings::DnsOverrideRule {
            hostname: "pinned.example".into(),
            ip_address: "10.9.8.7".into(),
            ..Default::default()
        }];
        let runtime = std::sync::Arc::new(NetworkRuntime::build(&settings).unwrap());
        let request = SocksRequest {
            socks: runtime.socks.as_ref().unwrap(),
            target_host: "pinned.example",
            target_port: 80,
        };
        let _stream = connect(&runtime, &request).await.unwrap();
        let (target, target_port) = task.await.unwrap();
        assert_eq!(target, "10.9.8.7");
        assert_eq!(target_port, 80);
    }
}

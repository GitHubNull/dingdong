//! 重放/入侵器共用的 reqwest 客户端构造：超时、连接池、HTTP 版本、DNS 解析
//! 与按目标选择的 SOCKS / 上游 HTTP 代理均取网络设置运行时快照。
//!
//! 限制（与代理栈的差异，文档登记）：reqwest 不支持 SOCKS→HTTP 代理链式，
//! 因此 SOCKS 启用时上游 HTTP 代理规则仅在代理栈生效；NTLM 上游代理认证
//! 在重放侧不支持（Basic 预置可用）。

use std::sync::Arc;

use reqwest::dns::{Addrs, Name, Resolve, Resolving};
use reqwest::{Client, Proxy, Url};

use crate::network::connector::resolver;
use crate::network::runtime::{NetworkRuntime, SocksRuntime};
use crate::network::settings::ProxyAuthType;

struct NetworkReqwestResolver {
    runtime: Arc<NetworkRuntime>,
}

impl Resolve for NetworkReqwestResolver {
    fn resolve(&self, name: Name) -> Resolving {
        let runtime = Arc::clone(&self.runtime);
        Box::pin(async move {
            let host = name.as_str().to_string();
            let addrs = resolver::resolve(&runtime, &host, 0)
                .await
                .map_err(|error| -> Box<dyn std::error::Error + Send + Sync> { error.into() })?;
            let iter: Addrs = Box::new(addrs.into_iter());
            Ok(iter)
        })
    }
}

pub fn build_replay_client(runtime: Arc<NetworkRuntime>) -> Result<Client, String> {
    build_client(runtime, true)
}

/// 流式重放客户端：不设总超时（由 Open-ended 空闲超时在读取循环里控制）。
pub fn build_stream_client(runtime: Arc<NetworkRuntime>) -> Result<Client, String> {
    build_client(runtime, false)
}

fn build_client(runtime: Arc<NetworkRuntime>, total_timeout: bool) -> Result<Client, String> {
    let mut builder = Client::builder()
        .use_rustls_tls()
        .dns_resolver(Arc::new(NetworkReqwestResolver {
            runtime: Arc::clone(&runtime),
        }))
        .proxy(proxy_selector(Arc::clone(&runtime)))
        // 重定向由执行内核按网络设置类型自控（Refresh/meta/JS 需要读正文）。
        .redirect(reqwest::redirect::Policy::none());
    if total_timeout {
        if let Some(timeout) = runtime.response_idle_timeout {
            builder = builder.timeout(timeout);
        }
    }
    if let Some(connect) = runtime.connect_timeout {
        builder = builder.connect_timeout(connect);
    }
    if !runtime.http1_keep_alive {
        builder = builder.pool_max_idle_per_host(0);
    }
    if !runtime.http2_prefer {
        builder = builder.http1_only();
    }
    builder
        .build()
        .map_err(|error| format!("构建重放 HTTP 客户端失败: {error}"))
}

/// 按目标动态选择代理：SOCKS（未命中绕过）优先，其次上游 HTTP 代理规则；无匹配则直连。
fn proxy_selector(runtime: Arc<NetworkRuntime>) -> Proxy {
    Proxy::custom(move |url: &Url| select_proxy_url(&runtime, url))
}

fn select_proxy_url(runtime: &NetworkRuntime, url: &Url) -> Option<Url> {
    let host = url.host_str()?;
    let port = url.port_or_known_default().unwrap_or(80);
    if let Some(socks) = runtime.socks.as_ref() {
        if !socks.bypasses(host, port) {
            return socks_proxy(socks);
        }
    }
    let rule = runtime.upstream_for(host, port)?;
    let proxy_host = rule.proxy_host.trim();
    if proxy_host.is_empty() {
        return None;
    }
    let mut proxy_url = Url::parse(&format!("http://{proxy_host}:{}", rule.proxy_port)).ok()?;
    if rule.auth_type == ProxyAuthType::Basic && !rule.username.is_empty() {
        let _ = proxy_url.set_username(&rule.username);
        let _ = proxy_url.set_password(Some(&rule.password));
    }
    Some(proxy_url)
}

fn socks_proxy(socks: &SocksRuntime) -> Option<Url> {
    let scheme = if socks.dns_over_socks {
        "socks5h"
    } else {
        "socks5"
    };
    let mut url = Url::parse(&format!("{scheme}://{}:{}", socks.host, socks.port)).ok()?;
    if !socks.username.is_empty() {
        let _ = url.set_username(&socks.username);
        let _ = url.set_password(Some(&socks.password));
    }
    Some(url)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::network::settings::{NetworkSettings, SocksProxySettings, UpstreamProxyRule};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    fn runtime_with(settings: NetworkSettings) -> Arc<NetworkRuntime> {
        Arc::new(NetworkRuntime::build(&settings).unwrap())
    }

    #[test]
    fn proxy_selection_prefers_socks_and_respects_bypass() {
        let mut settings = NetworkSettings::default();
        settings.connections.socks = SocksProxySettings {
            enabled: true,
            host: "127.0.0.1".into(),
            port: 1080,
            dns_over_socks: true,
            bypass_hosts: vec!["direct.example".into()],
            ..Default::default()
        };
        settings.connections.upstream_proxies = vec![UpstreamProxyRule {
            destination_host: "*".into(),
            proxy_host: "proxy.corp".into(),
            proxy_port: 3128,
            ..Default::default()
        }];
        let runtime = runtime_with(settings);
        let selected =
            select_proxy_url(&runtime, &Url::parse("https://target.example/").unwrap()).unwrap();
        assert_eq!(selected.scheme(), "socks5h");
        let bypassed =
            select_proxy_url(&runtime, &Url::parse("https://direct.example/").unwrap()).unwrap();
        assert_eq!(bypassed.scheme(), "http");
        assert_eq!(bypassed.host_str(), Some("proxy.corp"));
    }

    #[test]
    fn basic_credentials_embed_in_proxy_url() {
        let mut settings = NetworkSettings::default();
        settings.connections.upstream_proxies = vec![UpstreamProxyRule {
            destination_host: "*".into(),
            proxy_host: "proxy.corp".into(),
            proxy_port: 3128,
            auth_type: ProxyAuthType::Basic,
            username: "user".into(),
            password: "pass".into(),
            ..Default::default()
        }];
        let runtime = runtime_with(settings);
        let selected =
            select_proxy_url(&runtime, &Url::parse("http://target.example/").unwrap()).unwrap();
        assert_eq!(selected.username(), "user");
        assert_eq!(selected.password(), Some("pass"));
    }

    #[tokio::test]
    async fn replay_client_sends_request_through_upstream_proxy() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let proxy_port = listener.local_addr().unwrap().port();
        let recorder = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buffer = vec![0u8; 4096];
            let read = socket.read(&mut buffer).await.unwrap();
            let request = String::from_utf8_lossy(&buffer[..read]).to_string();
            socket
                .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok")
                .await
                .unwrap();
            request
        });

        let mut settings = NetworkSettings::default();
        settings.connections.upstream_proxies = vec![UpstreamProxyRule {
            destination_host: "*".into(),
            proxy_host: "127.0.0.1".into(),
            proxy_port,
            ..Default::default()
        }];
        let runtime = runtime_with(settings);
        let client = build_replay_client(Arc::clone(&runtime)).unwrap();
        let response = client
            .get("http://plain.example/path")
            .send()
            .await
            .unwrap();
        assert_eq!(response.status().as_u16(), 200);
        let request = recorder.await.unwrap();
        assert!(request.starts_with("GET http://plain.example/path HTTP/1.1"));
    }
}

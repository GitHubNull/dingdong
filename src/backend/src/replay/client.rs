//! 重放/入侵器共用的 reqwest 客户端构造：超时、连接池、HTTP 版本与 DNS 解析
//! 均取网络设置运行时快照（上游代理/SOCKS 在 M3 接入）。

use std::sync::Arc;

use reqwest::dns::{Addrs, Name, Resolve, Resolving};
use reqwest::Client;

use crate::network::connector::resolver;
use crate::network::runtime::NetworkRuntime;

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
    let mut builder =
        Client::builder()
            .use_rustls_tls()
            .dns_resolver(Arc::new(NetworkReqwestResolver {
                runtime: Arc::clone(&runtime),
            }));
    if let Some(timeout) = runtime.response_idle_timeout {
        builder = builder.timeout(timeout);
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

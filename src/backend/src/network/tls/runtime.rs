//! TLS 运行时：基础客户端配置 + 按目标主机懒加载客户端证书配置 + 已见证书仓储。

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use rustls::pki_types::ServerName;
use rustls::ClientConfig;
use tokio_rustls::TlsConnector;

use crate::network::connector::streams::BoxedStream;
use crate::network::settings::{NetworkSettings, TlsSection};

use super::client_cert::load_client_cert;
use super::factory::{build_client_config, matching_cert_rule};
use super::verifier::SeenCertStore;

type RuleConfigCache = Mutex<HashMap<usize, Result<Arc<ClientConfig>, String>>>;

pub struct TlsRuntime {
    tls: TlsSection,
    http2_prefer: bool,
    base: Arc<ClientConfig>,
    per_rule: RuleConfigCache,
    seen: Arc<SeenCertStore>,
}

impl TlsRuntime {
    /// 测试便捷构造（生产路径经 `NetworkState::build_runtime` 共享已见证书记录）。
    #[cfg(test)]
    pub fn build(settings: &NetworkSettings) -> Result<Self, String> {
        Self::build_with_seen(settings, Arc::new(SeenCertStore::new()))
    }

    pub fn build_with_seen(
        settings: &NetworkSettings,
        seen: Arc<SeenCertStore>,
    ) -> Result<Self, String> {
        let tls = settings.tls.clone();
        let http2_prefer = settings.http.http2.prefer;
        let base = Arc::new(build_client_config(&tls, http2_prefer, &seen, None)?);
        Ok(Self {
            tls,
            http2_prefer,
            base,
            per_rule: Mutex::new(HashMap::new()),
            seen,
        })
    }

    /// 按目标主机选择客户端证书配置；无匹配规则时返回基础配置。
    pub fn config_for_host(&self, host: &str, port: u16) -> Result<Arc<ClientConfig>, String> {
        let Some((index, rule)) = matching_cert_rule(&self.tls.client_certificates, host, port)
        else {
            return Ok(Arc::clone(&self.base));
        };
        if let Some(cached) = self
            .per_rule
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .get(&index)
        {
            return cached.clone();
        }
        let built = (|| {
            let loaded = load_client_cert(rule)?;
            build_client_config(&self.tls, self.http2_prefer, &self.seen, Some(&loaded))
                .map(Arc::new)
        })();
        self.per_rule
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .insert(index, built.clone());
        built
    }

    pub fn base_config(&self) -> Arc<ClientConfig> {
        Arc::clone(&self.base)
    }

    pub fn seen(&self) -> &Arc<SeenCertStore> {
        &self.seen
    }
}

/// 在已拨号的流上完成 TLS 握手；返回流与 ALPN 是否协商为 h2。
pub async fn connect_tls(
    runtime: &crate::network::runtime::NetworkRuntime,
    host: &str,
    port: u16,
    stream: BoxedStream,
) -> Result<(BoxedStream, bool), String> {
    let config = runtime.tls.config_for_host(host, port)?;
    let connector = TlsConnector::from(config);
    let server_name =
        ServerName::try_from(host.to_string()).map_err(|_| format!("无效的 TLS 主机名: {host}"))?;
    let tls_stream = connector
        .connect(server_name, stream)
        .await
        .map_err(|error| format!("上游 TLS 握手失败（{host}:{port}）: {error}"))?;
    let alpn_h2 = tls_stream.get_ref().1.alpn_protocol() == Some(b"h2");
    Ok((BoxedStream::new(tls_stream), alpn_h2))
}

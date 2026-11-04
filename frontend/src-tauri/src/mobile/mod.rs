pub mod ca_server;

use std::net::IpAddr;
use std::sync::Arc;

use crate::cert::CertManager;
use crate::dto::ProxyQrPayload;
use crate::proxy::{ListenerStatus, ProxyManager};

/// 移动端连接二维码的自定义协议 scheme。
pub const QR_SCHEME: &str = "dingdong-proxy";

pub struct MobileService {
    cert: Arc<CertManager>,
    ca_server: ca_server::CaServer,
}

impl MobileService {
    pub fn new(cert: Arc<CertManager>) -> Self {
        Self {
            cert,
            ca_server: ca_server::CaServer::new(),
        }
    }

    /// 本机局域网地址（回环/未指定/链路本地已过滤，IPv4 私网优先）。
    pub fn lan_addresses(&self) -> Vec<String> {
        lan_ip_addrs().iter().map(ToString::to_string).collect()
    }

    pub fn ca_pem(&self) -> String {
        self.cert.ca_pem().to_string()
    }

    /// 构建二维码负载：确保 CA 端点运行、解析可用连接地址。
    pub async fn qr_payload(&self, proxy: &ProxyManager) -> ProxyQrPayload {
        let status = proxy.status().await;
        let fp = self.cert.info().sha256.clone();
        let lan_ips = lan_ip_addrs();

        let (connect_ip, candidates) = resolve_connect(&status.listeners, &lan_ips);
        let ips: Vec<String> = candidates.iter().map(display_ip).collect();
        let port = status
            .listeners
            .first()
            .map(|listener| listener.port)
            .unwrap_or(status.port);
        let ca_port = self.ca_server.ensure_started(self.cert.ca_pem()).await.ok();

        let (url, ca_url) = match (connect_ip, port, ca_port) {
            (Some(ip), port, Some(ca_port)) => {
                let display = display_ip(&ip);
                let ca_url = format!("http://{display}:{ca_port}/ca.crt");
                let url =
                    format!("{QR_SCHEME}://v1/connect?h={display}&p={port}&ca={ca_url}&fp={fp}");
                (Some(url), Some(ca_url))
            }
            (Some(ip), port, None) => {
                let url = format!(
                    "{QR_SCHEME}://v1/connect?h={}&p={port}&fp={fp}",
                    display_ip(&ip)
                );
                (Some(url), None)
            }
            _ => (None, None),
        };

        ProxyQrPayload {
            url,
            ips,
            port,
            running: status.running,
            ca_url,
            ca_port,
            fp,
        }
    }
}

/// 收集局域网地址：过滤回环/未指定/IPv6 链路本地，IPv4 私网在前、其余在后。
fn lan_ip_addrs() -> Vec<IpAddr> {
    let mut ips: Vec<IpAddr> = local_ip_address::list_afinet_netifas()
        .map(|interfaces| {
            interfaces
                .into_iter()
                .map(|(_, ip)| ip)
                .filter(|ip| !ip.is_loopback() && !ip.is_unspecified())
                .filter(|ip| !is_ipv6_link_local(ip))
                .collect()
        })
        .unwrap_or_default();
    ips.sort_by_key(|ip| (ip_rank(ip), ip.to_string()));
    ips.dedup();
    ips
}

fn is_ipv6_link_local(ip: &IpAddr) -> bool {
    match ip {
        IpAddr::V4(_) => false,
        IpAddr::V6(v6) => v6.segments()[0] & 0xffc0 == 0xfe80,
    }
}

fn ip_rank(ip: &IpAddr) -> u8 {
    match ip {
        IpAddr::V4(v4) if v4.is_private() => 0,
        IpAddr::V4(_) => 1,
        IpAddr::V6(_) => 2,
    }
}

/// 解析对外连接地址：通配地址替换为局域网 IP，回环地址不可用。
fn resolve_connect(
    listeners: &[ListenerStatus],
    lan_ips: &[IpAddr],
) -> (Option<IpAddr>, Vec<IpAddr>) {
    let Some(listener) = listeners.first() else {
        return (None, Vec::new());
    };
    let candidates: Vec<IpAddr> = match listener.host.parse::<IpAddr>() {
        Ok(ip) if ip.is_unspecified() => lan_ips.to_vec(),
        Ok(ip) if ip.is_loopback() => Vec::new(),
        Ok(ip) => vec![ip],
        Err(_) => lan_ips.to_vec(),
    };
    (candidates.first().copied(), candidates)
}

fn display_ip(ip: &IpAddr) -> String {
    match ip {
        IpAddr::V4(_) => ip.to_string(),
        IpAddr::V6(_) => format!("[{ip}]"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn listener(host: &str, port: u16) -> ListenerStatus {
        ListenerStatus {
            host: host.to_string(),
            port,
            running: true,
        }
    }

    #[test]
    fn wildcard_host_maps_to_lan_ips() {
        let lan = vec!["192.168.1.5".parse::<IpAddr>().unwrap()];
        let (connect, candidates) = resolve_connect(&[listener("0.0.0.0", 8888)], &lan);
        assert_eq!(connect, Some("192.168.1.5".parse().unwrap()));
        assert_eq!(candidates, lan);
    }

    #[test]
    fn loopback_host_is_unusable() {
        let lan = vec!["192.168.1.5".parse::<IpAddr>().unwrap()];
        let (connect, candidates) = resolve_connect(&[listener("127.0.0.1", 8888)], &lan);
        assert!(connect.is_none());
        assert!(candidates.is_empty());
    }

    #[test]
    fn specific_host_is_used_directly() {
        let (connect, candidates) = resolve_connect(&[listener("192.168.1.5", 8888)], &[]);
        assert_eq!(connect, Some("192.168.1.5".parse().unwrap()));
        assert_eq!(candidates.len(), 1);
    }

    #[test]
    fn ipv6_display_is_bracketed() {
        assert_eq!(display_ip(&"fd00::1".parse().unwrap()), "[fd00::1]");
        assert_eq!(display_ip(&"192.168.1.5".parse().unwrap()), "192.168.1.5");
    }
}

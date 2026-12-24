pub mod adb_install;
pub mod ca_server;
pub mod connect_url;
pub mod host;
pub mod identity;
pub mod nickname;
mod nickname_words;
pub mod pairing;
mod pairing_http;
mod pairing_state;

use std::net::IpAddr;
use std::path::Path;
use std::sync::Arc;

use crate::cert::CertManager;
use crate::dto::{MobilePairingInfo, MobilePairingStatus, ProxyQrPayload, QrLink};
use crate::proxy::{ListenerStatus, ProxyManager};

use identity::MobileIdentityStore;
use nickname::NickStyle;
use pairing::{PairServer, PairingConfig};

/// 移动端连接二维码的自定义协议 scheme。
pub const QR_SCHEME: &str = "dingdong-proxy";

pub struct MobileService {
    cert: Arc<CertManager>,
    ca_server: ca_server::CaServer,
    identity: MobileIdentityStore,
    pairing: PairServer,
}

impl MobileService {
    pub fn new(cert: Arc<CertManager>, config_dir: &Path) -> Self {
        Self {
            cert,
            ca_server: ca_server::CaServer::new(),
            identity: MobileIdentityStore::load(config_dir.join("mobile.yaml")),
            pairing: PairServer::new(),
        }
    }

    /// 启动局域网配对会话：基于当前二维码负载（端口/CA 端点/指纹/昵称）广播。
    pub async fn start_pairing(&self, proxy: &ProxyManager) -> Result<MobilePairingInfo, String> {
        let payload = self.qr_payload(proxy).await;
        let config = PairingConfig {
            nickname: payload.nickname,
            hostname: payload.hostname,
            proxy_port: payload.port,
            ca_port: payload.ca_port,
            fingerprint: payload.fp,
            ips: payload.ips,
        };
        self.pairing.start(config, pairing::PAIRING_TTL).await
    }

    /// 查询配对状态；仍在广播时顺带续期 CA 下发端点，避免手机配对成功后取不到证书。
    pub async fn pairing_status(&self) -> MobilePairingStatus {
        let status = self.pairing.status();
        if status.active {
            let _ = self.ca_server.ensure_started(self.cert.ca_pem()).await;
        }
        status
    }

    pub fn stop_pairing(&self) {
        self.pairing.stop();
    }

    /// 本机局域网地址（回环/未指定/链路本地已过滤，IPv4 私网优先）。
    pub fn lan_addresses(&self) -> Vec<String> {
        lan_ip_addrs().iter().map(ToString::to_string).collect()
    }

    pub fn ca_pem(&self) -> String {
        self.cert.ca_pem().to_string()
    }

    /// 经 ADB 把根 CA 一键写入已连接手机的系统证书区（需 root 或 userdebug）。
    pub async fn adb_install_ca(&self) -> adb_install::AdbInstallResult {
        adb_install::install_ca_system(self.cert.ca_pem()).await
    }

    /// 换一个设备昵称（可同时切换风格），下次拉起二维码即生效。
    pub fn regenerate_nickname(&self, style: Option<NickStyle>) -> Result<(), String> {
        self.identity.regenerate(style).map(|_| ())
    }

    /// 构建二维码负载：确保 CA 端点运行、解析可用连接地址。
    pub async fn qr_payload(&self, proxy: &ProxyManager) -> ProxyQrPayload {
        let status = proxy.status().await;
        let fp = self.cert.info().sha256.clone();
        let lan_ips = lan_ip_addrs();
        let identity = self.identity.snapshot();
        let nickname = identity.current().to_string();
        let style = identity.style().as_str().to_string();
        let hostname = host::hostname();

        let (connect_ip, candidates) = resolve_connect(&status.listeners, &lan_ips);
        let ips: Vec<String> = candidates.iter().map(display_ip).collect();
        let port = status
            .listeners
            .first()
            .map(|listener| listener.port)
            .unwrap_or(status.port);
        let ca_port = self.ca_server.ensure_started(self.cert.ca_pem()).await.ok();

        let links: Vec<QrLink> = candidates
            .iter()
            .map(|ip| {
                let display = display_ip(ip);
                QrLink {
                    url: connect_url::build_link(&display, port, ca_port, &fp, &nickname),
                    ip: display,
                }
            })
            .collect();
        let url = links.first().map(|link| link.url.clone());
        let ca_url = match (connect_ip, ca_port) {
            (Some(ip), Some(ca_port)) => Some(connect_url::ca_url(&display_ip(&ip), ca_port)),
            _ => None,
        };

        ProxyQrPayload {
            url,
            ips,
            links,
            port,
            running: status.running,
            ca_url,
            ca_port,
            fp,
            nickname,
            hostname,
            style,
        }
    }
}

/// 收集局域网地址：过滤回环/未指定/IPv6 链路本地/虚拟网卡，
/// 内核默认路由所用源 IP 最优先（Windows 下避免默认选中 Hyper-V 等虚拟网卡），
/// 物理网卡优先、隧道靠后，IPv4 私网优先。
fn lan_ip_addrs() -> Vec<IpAddr> {
    let mut rows: Vec<(String, IpAddr)> = local_ip_address::list_afinet_netifas()
        .map(|interfaces| {
            interfaces
                .into_iter()
                .filter(|(name, ip)| {
                    !ip.is_loopback()
                        && !ip.is_unspecified()
                        && !is_ipv4_link_local(ip)
                        && !is_ipv6_link_local(ip)
                        && !is_virtual_interface(name)
                })
                .collect()
        })
        .unwrap_or_default();
    sort_lan_rows(&mut rows, default_route_ip());
    rows.dedup_by_key(|(_, ip)| *ip);
    rows.into_iter().map(|(_, ip)| ip).collect()
}

/// 默认路由所用的本机源 IP：UDP connect 不实际发包，只让内核按路由表选路。
fn default_route_ip() -> Option<IpAddr> {
    let socket = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("8.8.8.8:80").ok()?;
    match socket.local_addr().ok()? {
        std::net::SocketAddr::V4(addr) => Some(IpAddr::V4(*addr.ip())),
        std::net::SocketAddr::V6(addr) => Some(IpAddr::V6(*addr.ip())),
    }
}

fn sort_lan_rows(rows: &mut [(String, IpAddr)], default_route: Option<IpAddr>) {
    rows.sort_by_key(|(name, ip)| {
        (
            if default_route == Some(*ip) { 0u8 } else { 1 },
            iface_rank(name),
            ip_rank(ip),
            ip.to_string(),
        )
    });
}

/// docker/网桥/虚拟机/隧道（WireGuard/Wintun/Clash/ZeroTier）等虚拟网卡不出现在扫码候选里。
fn is_virtual_interface(name: &str) -> bool {
    const VIRTUAL_KEYWORDS: [&str; 20] = [
        "docker",
        "veth",
        "br-",
        "virbr",
        "vmnet",
        "vboxnet",
        "vethernet",
        "hyper-v",
        "wsl",
        "virtualbox",
        "vmware",
        "bluetooth",
        "npcap",
        "loopback",
        "pseudo",
        "wireguard",
        "wintun",
        "vgate",
        "clash",
        "zt-",
    ];
    let n = name.to_ascii_lowercase();
    VIRTUAL_KEYWORDS.iter().any(|keyword| n.contains(keyword))
}

/// 物理网卡（en*/eth*/wl*）优先，未知次之，隧道（wg*/tun*/tailscale）靠后。
fn iface_rank(name: &str) -> u8 {
    let n = name.to_ascii_lowercase();
    if n.starts_with("en") || n.starts_with("eth") || n.starts_with("wl") {
        0
    } else if n.starts_with("wg") || n.starts_with("tun") || n.starts_with("tailscale") {
        2
    } else {
        1
    }
}

fn is_ipv4_link_local(ip: &IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => v4.is_link_local(),
        IpAddr::V6(_) => false,
    }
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

    #[test]
    fn virtual_interfaces_are_filtered() {
        assert!(is_virtual_interface("docker0"));
        assert!(is_virtual_interface("veth3f2a1b"));
        assert!(is_virtual_interface("br-0a1b2c"));
        assert!(is_virtual_interface("virbr0"));
        assert!(is_virtual_interface("vEthernet (Default Switch)"));
        assert!(is_virtual_interface("vEthernet (WSL)"));
        assert!(is_virtual_interface("Bluetooth Network Connection"));
        assert!(is_virtual_interface("Npcap Loopback Adapter"));
        assert!(is_virtual_interface("vgate0"));
        assert!(is_virtual_interface("Clash"));
        assert!(is_virtual_interface("WireGuard Tunnel"));
        assert!(is_virtual_interface("zt-abc123"));
        assert!(!is_virtual_interface("enp2s0"));
        assert!(!is_virtual_interface("wlan0"));
        assert!(!is_virtual_interface("wg0"));
        assert!(!is_virtual_interface("以太网"));
        assert!(!is_virtual_interface("WLAN"));
        assert!(!is_virtual_interface("sz-maxitx-win11"));
    }

    #[test]
    fn ipv4_link_local_is_filtered() {
        assert!(is_ipv4_link_local(&"169.254.168.144".parse().unwrap()));
        assert!(!is_ipv4_link_local(&"192.168.31.206".parse().unwrap()));
        assert!(!is_ipv4_link_local(&"10.0.0.3".parse().unwrap()));
        assert!(!is_ipv4_link_local(&"fe80::1".parse().unwrap()));
    }

    #[test]
    fn default_route_ip_ranks_first() {
        let mut rows = vec![
            (
                "WLAN".to_string(),
                "192.168.31.114".parse::<IpAddr>().unwrap(),
            ),
            (
                "以太网".to_string(),
                "172.28.96.1".parse::<IpAddr>().unwrap(),
            ),
        ];
        sort_lan_rows(&mut rows, Some("192.168.31.114".parse().unwrap()));
        assert_eq!(rows[0].1, "192.168.31.114".parse::<IpAddr>().unwrap());
    }

    #[test]
    fn physical_interface_ranks_before_unknown_without_default_route() {
        let mut rows = vec![
            (
                "zt-abc123".to_string(),
                "10.0.0.8".parse::<IpAddr>().unwrap(),
            ),
            ("enp2s0".to_string(), "10.0.0.9".parse::<IpAddr>().unwrap()),
        ];
        sort_lan_rows(&mut rows, None);
        assert_eq!(rows[0].0, "enp2s0");
    }

    #[test]
    fn physical_interfaces_rank_first() {
        assert_eq!(iface_rank("enp2s0"), 0);
        assert_eq!(iface_rank("eth0"), 0);
        assert_eq!(iface_rank("wlan0"), 0);
        assert_eq!(iface_rank("wg0"), 2);
        assert_eq!(iface_rank("tun0"), 2);
    }
}

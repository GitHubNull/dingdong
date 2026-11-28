//! NetworkSettings → 运行时派生视图（连接器/解析器/重放客户端共用）。
//! 每次保存后重建；连接器在监听启动时捕获快照，因此连接器类配置需重启监听生效。

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::settings::{
    ConnectionsSection, DnsSection, IpVersionPreference, NetworkSettings, SocksProxySettings,
    UpstreamProxyRule,
};
use super::tls::TlsRuntime;
use super::validate::validate_settings;
use super::wildcard::HostPattern;

#[derive(Debug)]
pub struct DnsRuntime {
    pub overrides: HashMap<String, IpAddr>,
    pub preferred: IpVersionPreference,
    pub resolution_timeout: Option<Duration>,
    pub failed_cache_ttl: Option<Duration>,
    failures: Mutex<HashMap<String, Instant>>,
}

impl DnsRuntime {
    pub fn record_failure(&self, host: &str) {
        if let Some(ttl) = self.failed_cache_ttl {
            if ttl.is_zero() {
                return;
            }
            let mut failures = self.failures.lock().unwrap_or_else(|e| e.into_inner());
            failures.insert(host.to_lowercase(), Instant::now() + ttl);
        }
    }

    /// 失败负缓存命中返回 true（未过期）。
    pub fn recently_failed(&self, host: &str) -> bool {
        let mut failures = self.failures.lock().unwrap_or_else(|e| e.into_inner());
        let now = Instant::now();
        failures.retain(|_, expires| *expires > now);
        failures.contains_key(&host.to_lowercase())
    }
}

/// 上游代理/SOCKS 运行时编译结果在 M3 拨号接入时消费。
#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct SocksRuntime {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub password: String,
    pub dns_over_socks: bool,
    pub bypass: Vec<HostPattern>,
}

#[allow(dead_code)]
impl SocksRuntime {
    pub fn bypasses(&self, host: &str, port: u16) -> bool {
        self.bypass
            .iter()
            .any(|pattern| pattern.matches(host, port))
    }
}

#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct UpstreamRuleRuntime {
    pub pattern: HostPattern,
    pub rule: UpstreamProxyRule,
}

pub struct NetworkRuntime {
    pub settings: NetworkSettings,
    #[allow(dead_code)]
    pub upstream_rules: Vec<UpstreamRuleRuntime>,
    #[allow(dead_code)]
    pub socks: Option<SocksRuntime>,
    pub dns: DnsRuntime,
    pub tls: TlsRuntime,
    pub connect_timeout: Option<Duration>,
    pub response_idle_timeout: Option<Duration>,
    pub open_ended_timeout: Option<Duration>,
    pub http1_keep_alive: bool,
    pub http2_prefer: bool,
}

impl NetworkRuntime {
    /// 测试便捷构造（生产路径经 `NetworkState::build_runtime` 共享已见证书记录）。
    #[cfg(test)]
    pub fn build(settings: &NetworkSettings) -> Result<Self, String> {
        Self::build_with_seen(
            settings,
            Arc::new(super::tls::verifier::SeenCertStore::new()),
        )
    }

    pub fn build_with_seen(
        settings: &NetworkSettings,
        seen: Arc<super::tls::verifier::SeenCertStore>,
    ) -> Result<Self, String> {
        validate_settings(settings)?;
        let connections = &settings.connections;
        Ok(Self {
            settings: settings.clone(),
            upstream_rules: compile_upstream_rules(connections)?,
            socks: compile_socks(&connections.socks)?,
            dns: compile_dns(&settings.dns, connections),
            tls: TlsRuntime::build_with_seen(settings, seen)?,
            connect_timeout: seconds(connections.timeouts.connect),
            response_idle_timeout: seconds(connections.timeouts.normal),
            open_ended_timeout: seconds(connections.timeouts.open_ended),
            http1_keep_alive: settings.http.http1.use_keep_alive,
            http2_prefer: settings.http.http2.prefer,
        })
    }

    /// 该规则命中的上游代理（启用且首条匹配）。
    #[allow(dead_code)]
    pub fn upstream_for(&self, host: &str, port: u16) -> Option<&UpstreamProxyRule> {
        self.upstream_rules
            .iter()
            .find(|entry| entry.pattern.matches(host, port))
            .map(|entry| &entry.rule)
    }
}

fn compile_upstream_rules(
    connections: &ConnectionsSection,
) -> Result<Vec<UpstreamRuleRuntime>, String> {
    connections
        .upstream_proxies
        .iter()
        .filter(|rule| rule.enabled)
        .map(|rule| {
            let pattern = HostPattern::parse(&rule.destination_host)
                .map_err(|error| format!("上游代理规则: {error}"))?;
            Ok(UpstreamRuleRuntime {
                pattern,
                rule: rule.clone(),
            })
        })
        .collect()
}

fn compile_socks(socks: &SocksProxySettings) -> Result<Option<SocksRuntime>, String> {
    if !socks.enabled {
        return Ok(None);
    }
    let bypass = socks
        .bypass_hosts
        .iter()
        .map(|entry| HostPattern::parse(entry))
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("SOCKS 绕过主机: {error}"))?;
    Ok(Some(SocksRuntime {
        host: socks.host.trim().to_string(),
        port: socks.port,
        username: socks.username.clone(),
        password: socks.password.clone(),
        dns_over_socks: socks.dns_over_socks,
        bypass,
    }))
}

fn compile_dns(dns: &DnsSection, connections: &ConnectionsSection) -> DnsRuntime {
    let overrides = dns
        .overrides
        .iter()
        .filter(|rule| rule.enabled)
        .filter_map(|rule| {
            rule.ip_address
                .parse::<IpAddr>()
                .ok()
                .map(|ip| (rule.hostname.trim().to_lowercase(), ip))
        })
        .collect();
    DnsRuntime {
        overrides,
        preferred: dns.preferred_ip_version,
        resolution_timeout: seconds(connections.timeouts.dns_resolution),
        failed_cache_ttl: seconds(connections.timeouts.failed_dns),
        failures: Mutex::new(HashMap::new()),
    }
}

pub fn seconds(value: u32) -> Option<Duration> {
    if value == 0 {
        None
    } else {
        Some(Duration::from_secs(u64::from(value)))
    }
}

/// 保存时判断哪些节变更需要重启代理监听（连接器在监听启动时捕获运行时快照）。
pub fn section_needs_restart(
    section: &str,
    previous: &NetworkSettings,
    next: &NetworkSettings,
) -> bool {
    match section {
        "connections" | "tls" | "dns" => true,
        "http" => {
            previous.http.http1.use_keep_alive != next.http.http1.use_keep_alive
                || previous.http.http2.prefer != next.http.http2.prefer
        }
        // 设置包整份导入：任何影响连接器/TLS/解析的段落变化都需要重启。
        "all" => {
            previous.connections != next.connections
                || previous.tls != next.tls
                || previous.dns != next.dns
                || previous.http.http1.use_keep_alive != next.http.http1.use_keep_alive
                || previous.http.http2.prefer != next.http.http2.prefer
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::network::settings::{DnsOverrideRule, UpstreamProxyRule};

    #[test]
    fn builds_runtime_from_default_settings() {
        let runtime = NetworkRuntime::build(&NetworkSettings::default()).unwrap();
        assert!(runtime.upstream_rules.is_empty());
        assert!(runtime.socks.is_none());
        assert_eq!(runtime.connect_timeout, Some(Duration::from_secs(120)));
        assert_eq!(
            runtime.response_idle_timeout,
            Some(Duration::from_secs(120))
        );
        assert_eq!(runtime.open_ended_timeout, Some(Duration::from_secs(10)));
        assert!(!runtime.http1_keep_alive);
        assert!(runtime.http2_prefer);
    }

    #[test]
    fn first_matching_upstream_rule_wins_and_disabled_skipped() {
        let mut settings = NetworkSettings::default();
        settings.connections.upstream_proxies = vec![
            UpstreamProxyRule {
                enabled: false,
                destination_host: "*".into(),
                proxy_host: "disabled.proxy".into(),
                proxy_port: 8080,
                ..Default::default()
            },
            UpstreamProxyRule {
                destination_host: "*.example.com".into(),
                proxy_host: "proxy-a".into(),
                proxy_port: 3128,
                ..Default::default()
            },
            UpstreamProxyRule {
                destination_host: "*".into(),
                proxy_host: "proxy-b".into(),
                proxy_port: 8080,
                ..Default::default()
            },
        ];
        let runtime = NetworkRuntime::build(&settings).unwrap();
        assert_eq!(
            runtime
                .upstream_for("api.example.com", 443)
                .unwrap()
                .proxy_host,
            "proxy-a"
        );
        assert_eq!(
            runtime.upstream_for("other.org", 443).unwrap().proxy_host,
            "proxy-b"
        );
    }

    #[test]
    fn socks_bypass_patterns_match() {
        let mut settings = NetworkSettings::default();
        settings.connections.socks.enabled = true;
        settings.connections.socks.host = "127.0.0.1".into();
        settings.connections.socks.port = 1080;
        settings.connections.socks.bypass_hosts = vec!["localhost".into(), "*.internal".into()];
        let runtime = NetworkRuntime::build(&settings).unwrap();
        let socks = runtime.socks.as_ref().unwrap();
        assert!(socks.bypasses("localhost", 80));
        assert!(socks.bypasses("db.internal", 443));
        assert!(!socks.bypasses("example.com", 443));
    }

    #[test]
    fn dns_overrides_lowercase_and_skip_disabled() {
        let mut settings = NetworkSettings::default();
        settings.dns.overrides = vec![
            DnsOverrideRule {
                enabled: true,
                hostname: "API.Example.com".into(),
                ip_address: "127.0.0.1".into(),
            },
            DnsOverrideRule {
                enabled: false,
                hostname: "off.example.com".into(),
                ip_address: "127.0.0.2".into(),
            },
        ];
        let runtime = NetworkRuntime::build(&settings).unwrap();
        assert_eq!(
            runtime.dns.overrides.get("api.example.com"),
            Some(&"127.0.0.1".parse().unwrap())
        );
        assert!(!runtime.dns.overrides.contains_key("off.example.com"));
    }

    #[test]
    fn section_restart_classification() {
        let base = NetworkSettings::default();
        let mut http_changed = base.clone();
        http_changed.http.streaming.store_responses = !base.http.streaming.store_responses;
        assert!(!section_needs_restart("http", &base, &http_changed));

        let mut http_proto = base.clone();
        http_proto.http.http2.prefer = !base.http.http2.prefer;
        assert!(section_needs_restart("http", &base, &http_proto));

        assert!(section_needs_restart("connections", &base, &base));
        assert!(section_needs_restart("tls", &base, &base));
        assert!(section_needs_restart("dns", &base, &base));
    }
}

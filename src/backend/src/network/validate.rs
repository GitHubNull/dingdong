//! network.yaml 各节校验。错误消息为中文，可直接用于前端 toast。
//! `validate_settings` 在加载与保存时都会执行（整体回落语义）；
//! `ensure_client_cert_files_exist` 只在保存命令里调用（加载时容忍文件暂时不可用）。

use std::net::IpAddr;
use std::path::Path;

use super::settings::{
    ClientCertRule, ConnectionsSection, DnsOverrideRule, DnsSection, HttpSection, NetworkSettings,
    PlatformAuthRule, ProxyAuthType, SocksProxySettings, StreamingRule, TimeoutSettings,
    TlsCustomSettings, TlsSection, UpstreamProxyRule,
};
use super::tls_suites;
use super::wildcard::{has_wildcard, HostPattern};

const MAX_RULES: usize = 256;
const MAX_TIMEOUT_SECONDS: u32 = 86_400;

pub fn validate_settings(settings: &NetworkSettings) -> Result<(), String> {
    validate_connections(&settings.connections)?;
    validate_http(&settings.http)?;
    validate_tls(&settings.tls)?;
    validate_dns(&settings.dns)?;
    Ok(())
}

pub fn validate_connections(connections: &ConnectionsSection) -> Result<(), String> {
    validate_timeouts(&connections.timeouts)?;
    if connections.platform_auth.rules.len() > MAX_RULES {
        return Err(format!("平台认证规则最多 {MAX_RULES} 条"));
    }
    for (index, rule) in connections.platform_auth.rules.iter().enumerate() {
        validate_platform_auth_rule(rule, index + 1)?;
    }
    if connections.upstream_proxies.len() > MAX_RULES {
        return Err(format!("上游代理规则最多 {MAX_RULES} 条"));
    }
    for (index, rule) in connections.upstream_proxies.iter().enumerate() {
        validate_upstream_rule(rule, index + 1)?;
    }
    validate_socks(&connections.socks)?;
    Ok(())
}

fn validate_timeouts(timeouts: &TimeoutSettings) -> Result<(), String> {
    let fields = [
        ("Connect", timeouts.connect),
        ("Normal", timeouts.normal),
        ("Open-ended responses", timeouts.open_ended),
        ("Domain name resolution", timeouts.dns_resolution),
        ("Failed domain name resolution", timeouts.failed_dns),
    ];
    for (name, value) in fields {
        if value > MAX_TIMEOUT_SECONDS {
            return Err(format!("超时项 {name} 不能超过 {MAX_TIMEOUT_SECONDS} 秒"));
        }
    }
    Ok(())
}

fn validate_platform_auth_rule(rule: &PlatformAuthRule, position: usize) -> Result<(), String> {
    let pattern = HostPattern::parse(&rule.destination_host)
        .map_err(|error| format!("平台认证规则 #{position}: {error}"))?;
    if pattern.matches_any_port("*") {
        return Err(format!("平台认证规则 #{position}: 目标主机不能为 *"));
    }
    if rule.username.trim().is_empty() {
        return Err(format!("平台认证规则 #{position}: 用户名不能为空"));
    }
    Ok(())
}

fn validate_upstream_rule(rule: &UpstreamProxyRule, position: usize) -> Result<(), String> {
    HostPattern::parse(&rule.destination_host)
        .map_err(|error| format!("上游代理规则 #{position}: {error}"))?;
    if rule.proxy_host.trim().is_empty() {
        if rule.proxy_port != 0 {
            return Err(format!(
                "上游代理规则 #{position}: 代理主机为空时端口必须为空"
            ));
        }
    } else if rule.proxy_port == 0 {
        return Err(format!(
            "上游代理规则 #{position}: 已填代理主机时端口必须为 1-65535"
        ));
    }
    if !rule.proxy_host.trim().is_empty()
        && rule.auth_type != ProxyAuthType::None
        && rule.username.trim().is_empty()
    {
        return Err(format!(
            "上游代理规则 #{position}: 启用认证时用户名不能为空"
        ));
    }
    Ok(())
}

fn validate_socks(socks: &SocksProxySettings) -> Result<(), String> {
    if !socks.enabled {
        return Ok(());
    }
    if socks.host.trim().is_empty() {
        return Err("启用 SOCKS 代理时必须填写 SOCKS 主机".to_string());
    }
    if socks.port == 0 {
        return Err("启用 SOCKS 代理时端口必须为 1-65535".to_string());
    }
    if socks.bypass_hosts.len() > MAX_RULES {
        return Err(format!("SOCKS 绕过主机最多 {MAX_RULES} 条"));
    }
    for entry in &socks.bypass_hosts {
        HostPattern::parse(entry)
            .map_err(|error| format!("SOCKS 绕过主机 \"{entry}\": {error}"))?;
    }
    Ok(())
}

pub fn validate_http(http: &HttpSection) -> Result<(), String> {
    if http.streaming.rules.len() > MAX_RULES {
        return Err(format!("流式响应 URL 规则最多 {MAX_RULES} 条"));
    }
    for (index, rule) in http.streaming.rules.iter().enumerate() {
        validate_streaming_rule(rule, index + 1)?;
    }
    Ok(())
}

fn validate_streaming_rule(rule: &StreamingRule, position: usize) -> Result<(), String> {
    let prefix = rule.prefix.trim();
    if prefix.is_empty() {
        return Err(format!("流式响应规则 #{position}: URL 前缀不能为空"));
    }
    if prefix.len() > 2048 {
        return Err(format!("流式响应规则 #{position}: URL 前缀过长"));
    }
    if !prefix.starts_with("http://") && !prefix.starts_with("https://") {
        return Err(format!(
            "流式响应规则 #{position}: URL 前缀必须以 http:// 或 https:// 开头"
        ));
    }
    if prefix.chars().any(|c| c.is_whitespace()) {
        return Err(format!(
            "流式响应规则 #{position}: URL 前缀不能包含空白字符"
        ));
    }
    Ok(())
}

pub fn validate_tls(tls: &TlsSection) -> Result<(), String> {
    validate_custom_tls(&tls.custom)?;
    if tls.client_certificates.len() > MAX_RULES {
        return Err(format!("客户端证书规则最多 {MAX_RULES} 条"));
    }
    for (index, rule) in tls.client_certificates.iter().enumerate() {
        validate_client_cert_rule(rule, index + 1)?;
    }
    Ok(())
}

fn validate_custom_tls(custom: &TlsCustomSettings) -> Result<(), String> {
    if !custom.enable_tls12 && !custom.enable_tls13 {
        return Err("自定义 TLS 协议版本至少启用 TLS 1.2 或 TLS 1.3 之一".to_string());
    }
    if custom.cipher_suites.len() > tls_suites::ALL_SUITE_NAMES.len() {
        return Err("加密套件数量超出支持范围".to_string());
    }
    for name in &custom.cipher_suites {
        if !tls_suites::is_valid_suite_name(name) {
            return Err(format!("不支持的加密套件: {name}"));
        }
        if !custom.enable_tls13 && tls_suites::suite_belongs_to_version(name, true) {
            return Err(format!("套件 {name} 属于 TLS 1.3，但 TLS 1.3 未启用"));
        }
        if !custom.enable_tls12 && tls_suites::suite_belongs_to_version(name, false) {
            return Err(format!("套件 {name} 属于 TLS 1.2，但 TLS 1.2 未启用"));
        }
    }
    let mut seen = std::collections::BTreeSet::new();
    for name in &custom.cipher_suites {
        if !seen.insert(name.as_str()) {
            return Err(format!("加密套件重复: {name}"));
        }
    }
    Ok(())
}

fn validate_client_cert_rule(rule: &ClientCertRule, position: usize) -> Result<(), String> {
    HostPattern::parse(&rule.destination_host)
        .map_err(|error| format!("客户端证书规则 #{position}: {error}"))?;
    if rule.cert_path.trim().is_empty() {
        return Err(format!("客户端证书规则 #{position}: 证书文件路径不能为空"));
    }
    Ok(())
}

pub fn validate_dns(dns: &DnsSection) -> Result<(), String> {
    if dns.overrides.len() > MAX_RULES {
        return Err(format!("域名解析覆盖最多 {MAX_RULES} 条"));
    }
    let mut seen = std::collections::BTreeSet::new();
    for (index, rule) in dns.overrides.iter().enumerate() {
        validate_dns_override(rule, index + 1)?;
        let key = (rule.hostname.to_lowercase(), rule.ip_address.clone());
        if !seen.insert(key) {
            return Err(format!(
                "域名解析覆盖重复: {} -> {}",
                rule.hostname, rule.ip_address
            ));
        }
    }
    Ok(())
}

fn validate_dns_override(rule: &DnsOverrideRule, position: usize) -> Result<(), String> {
    let hostname = rule.hostname.trim();
    if hostname.is_empty() {
        return Err(format!("域名解析覆盖 #{position}: 主机名不能为空"));
    }
    if hostname.len() > 253 {
        return Err(format!("域名解析覆盖 #{position}: 主机名过长"));
    }
    if hostname.chars().any(|c| c.is_whitespace()) || has_wildcard(hostname) {
        return Err(format!("域名解析覆盖 #{position}: 主机名不支持通配符"));
    }
    rule.ip_address.parse::<IpAddr>().map_err(|_| {
        format!(
            "域名解析覆盖 #{position}: 无效的 IP 地址 \"{}\"",
            rule.ip_address
        )
    })?;
    Ok(())
}

/// 保存时校验客户端证书文件存在（懒加载解析在 M4 TLS 工厂内做，密码错误届时才暴露）。
pub fn ensure_client_cert_files_exist(tls: &TlsSection) -> Result<(), String> {
    for (index, rule) in tls.client_certificates.iter().enumerate() {
        let path = Path::new(rule.cert_path.trim());
        if !path.is_absolute() {
            return Err(format!(
                "客户端证书规则 #{index}: 证书路径必须是绝对路径（{}）",
                rule.cert_path
            ));
        }
        if !path.is_file() {
            return Err(format!(
                "客户端证书规则 #{}: 证书文件不存在（{}）",
                index + 1,
                rule.cert_path
            ));
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "validate_tests.rs"]
mod tests;

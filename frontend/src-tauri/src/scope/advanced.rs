use std::net::IpAddr;

use ipnet::IpNet;
use regex::Regex;
use url::{Host, Url};

use super::error::ScopeError;
use super::model::ScopeRule;

#[derive(Debug)]
pub(crate) struct Target {
    pub scheme: String,
    pub host: String,
    pub ip: Option<IpAddr>,
    pub port: u16,
    pub path: String,
}

impl Target {
    pub fn parse(raw: &str) -> Result<Self, ScopeError> {
        let url = parse_http_url(raw)?;
        let (host, ip) = match url.host() {
            Some(Host::Domain(domain)) => (normalize_domain(domain), None),
            Some(Host::Ipv4(ip)) => (ip.to_string(), Some(IpAddr::V4(ip))),
            Some(Host::Ipv6(ip)) => (ip.to_string(), Some(IpAddr::V6(ip))),
            None => return Err(ScopeError::InvalidUrl(format!("missing host: {raw}"))),
        };
        let port = url.port_or_known_default().ok_or_else(|| {
            ScopeError::InvalidUrl(format!("cannot determine effective port: {raw}"))
        })?;
        Ok(Self {
            scheme: url.scheme().to_ascii_lowercase(),
            host,
            ip,
            port,
            path: url.path().to_string(),
        })
    }
}

pub(crate) fn parse_http_url(raw: &str) -> Result<Url, ScopeError> {
    let url = Url::parse(raw).map_err(|error| ScopeError::InvalidUrl(format!("{raw}: {error}")))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err(ScopeError::InvalidUrl(format!(
            "only http and https are supported: {raw}"
        )));
    }
    if url.host().is_none() {
        return Err(ScopeError::InvalidUrl(format!("missing host: {raw}")));
    }
    Ok(url)
}

pub(crate) fn normalize_domain(domain: &str) -> String {
    domain.trim_end_matches('.').to_ascii_lowercase()
}

pub(crate) fn validate_advanced(rule: &ScopeRule) -> Result<(), ScopeError> {
    let prefix = rule.prefix.trim();
    if !prefix.is_empty() {
        Target::parse(prefix)?;
    }
    for (field, pattern) in [
        ("protocol", rule.protocol.as_str()),
        ("port", rule.port.as_str()),
        ("file", rule.file.as_str()),
    ] {
        if !pattern.is_empty() {
            compile_regex(field, pattern)?;
        }
    }
    if !rule.host_or_ip_range.trim().is_empty() {
        parse_host_pattern(&rule.host_or_ip_range)?;
    }
    Ok(())
}

pub(crate) fn non_host_matches(rule: &ScopeRule, target: &Target) -> Result<bool, ScopeError> {
    if !rule.protocol.is_empty()
        && !compile_regex("protocol", &rule.protocol)?.is_match(&target.scheme)
    {
        return Ok(false);
    }
    if !rule.port.is_empty()
        && !compile_regex("port", &rule.port)?.is_match(&target.port.to_string())
    {
        return Ok(false);
    }
    if !rule.file.is_empty() && !compile_regex("file", &rule.file)?.is_match(&target.path) {
        return Ok(false);
    }
    Ok(true)
}

#[derive(Debug)]
pub(crate) enum HostPattern {
    Ip(IpMatcher),
    Regex(Regex),
}

#[derive(Debug)]
pub(crate) enum IpMatcher {
    Exact(IpAddr),
    Network(IpNet),
    Range(IpAddr, IpAddr),
}

impl IpMatcher {
    fn contains(&self, candidate: IpAddr) -> bool {
        match self {
            Self::Exact(expected) => *expected == candidate,
            Self::Network(network) => network.contains(&candidate),
            Self::Range(start, end) => match (*start, *end, candidate) {
                (IpAddr::V4(start), IpAddr::V4(end), IpAddr::V4(candidate)) => {
                    u32::from(start) <= u32::from(candidate)
                        && u32::from(candidate) <= u32::from(end)
                }
                (IpAddr::V6(start), IpAddr::V6(end), IpAddr::V6(candidate)) => {
                    u128::from(start) <= u128::from(candidate)
                        && u128::from(candidate) <= u128::from(end)
                }
                _ => false,
            },
        }
    }
}

pub(crate) fn parse_host_pattern(raw: &str) -> Result<HostPattern, ScopeError> {
    let pattern = raw.trim();
    if let Ok(ip) = pattern.parse::<IpAddr>() {
        return Ok(HostPattern::Ip(IpMatcher::Exact(ip)));
    }
    if pattern.contains('/') {
        let network = pattern.parse::<IpNet>().map_err(|error| {
            ScopeError::InvalidConfig(format!("invalid IP network {pattern:?}: {error}"))
        })?;
        return Ok(HostPattern::Ip(IpMatcher::Network(network)));
    }
    if let Some((start, end)) = pattern.split_once('-') {
        if let (Ok(start), Ok(end)) = (start.trim().parse::<IpAddr>(), end.trim().parse::<IpAddr>())
        {
            validate_range(start, end, pattern)?;
            return Ok(HostPattern::Ip(IpMatcher::Range(start, end)));
        }
    }
    compile_regex("hostOrIpRange", pattern).map(HostPattern::Regex)
}

pub(crate) fn match_host(
    pattern: &HostPattern,
    raw_rule: &str,
    target: &Target,
    resolved: Option<&[IpAddr]>,
) -> Result<bool, ScopeError> {
    match pattern {
        HostPattern::Regex(regex) => Ok(regex.is_match(&target.host)),
        HostPattern::Ip(matcher) => {
            if let Some(ip) = target.ip {
                return Ok(matcher.contains(ip));
            }
            let addresses = resolved.ok_or_else(|| ScopeError::DnsRequired {
                host: target.host.clone(),
                rule: raw_rule.to_string(),
            })?;
            Ok(addresses.iter().any(|ip| matcher.contains(*ip)))
        }
    }
}

fn compile_regex(field: &str, pattern: &str) -> Result<Regex, ScopeError> {
    Regex::new(&format!(r"\A(?:{pattern})\z")).map_err(|error| ScopeError::Regex {
        field: field.to_string(),
        pattern: pattern.to_string(),
        message: error.to_string(),
    })
}

fn validate_range(start: IpAddr, end: IpAddr, raw: &str) -> Result<(), ScopeError> {
    let valid = match (start, end) {
        (IpAddr::V4(start), IpAddr::V4(end)) => u32::from(start) <= u32::from(end),
        (IpAddr::V6(start), IpAddr::V6(end)) => u128::from(start) <= u128::from(end),
        _ => false,
    };
    if valid {
        Ok(())
    } else {
        Err(ScopeError::InvalidConfig(format!(
            "invalid or mixed-family IP range {raw:?}"
        )))
    }
}

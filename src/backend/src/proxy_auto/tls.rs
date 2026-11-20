use ipnet::IpNet;
use regex::Regex;
use tracing::warn;

use super::config::TlsPassthroughEntry;

#[derive(Clone)]
pub struct TlsMatcher {
    entries: Vec<CompiledTlsEntry>,
}

#[derive(Clone)]
struct CompiledTlsEntry {
    host: HostMatcher,
    port: Option<u16>,
}

#[derive(Clone)]
enum HostMatcher {
    Net(IpNet),
    Regex(Regex),
    Exact(String),
}

impl TlsMatcher {
    pub fn compile(entries: &[TlsPassthroughEntry]) -> Self {
        let compiled = entries
            .iter()
            .filter(|entry| entry.enabled)
            .filter_map(compile_entry)
            .collect();
        Self { entries: compiled }
    }

    pub fn bypass(
        &self,
        host: &str,
        port: u16,
        in_scope: bool,
        apply_to_out_of_scope: bool,
    ) -> bool {
        // 默认（false）直通只对 Scope 内目标生效；开启 apply_to_out_of_scope 后不受限。
        if !in_scope && !apply_to_out_of_scope {
            return false;
        }
        self.entries.iter().any(|entry| entry.matches(host, port))
    }
}

impl CompiledTlsEntry {
    fn matches(&self, host: &str, port: u16) -> bool {
        if let Some(expected) = self.port {
            if expected != port {
                return false;
            }
        }
        self.host.matches(host)
    }
}

impl HostMatcher {
    fn matches(&self, host: &str) -> bool {
        match self {
            Self::Net(net) => host
                .parse::<std::net::IpAddr>()
                .map(|addr| net.contains(&addr))
                .unwrap_or(false),
            Self::Regex(regex) => regex.is_match(host),
            Self::Exact(expected) => expected.eq_ignore_ascii_case(host),
        }
    }
}

fn compile_entry(entry: &TlsPassthroughEntry) -> Option<CompiledTlsEntry> {
    let port = if entry.port.is_empty() {
        None
    } else {
        match entry.port.parse::<u16>() {
            Ok(port) => Some(port),
            Err(_) => {
                warn!(host = %entry.host, port = %entry.port, "跳过端口无效的 TLS 直通条目");
                return None;
            }
        }
    };
    let host = if entry.is_regex {
        match Regex::new(&entry.host) {
            Ok(regex) => HostMatcher::Regex(regex),
            Err(error) => {
                warn!(host = %entry.host, %error, "跳过正则无效的 TLS 直通条目");
                return None;
            }
        }
    } else if let Ok(net) = entry.host.parse::<IpNet>() {
        HostMatcher::Net(net)
    } else if let Ok(addr) = entry.host.parse::<std::net::IpAddr>() {
        HostMatcher::Net(IpNet::from(addr))
    } else {
        HostMatcher::Exact(entry.host.trim().to_string())
    };
    Some(CompiledTlsEntry { host, port })
}

#[cfg(test)]
#[path = "tls_tests.rs"]
mod tests;

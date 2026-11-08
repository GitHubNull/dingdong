//! DNS 解析：主机名覆盖表 → 系统解析（带超时与失败负缓存）→ IP 版本排序。

use std::net::{IpAddr, SocketAddr};

use tokio::time::timeout;

use crate::network::runtime::NetworkRuntime;
use crate::network::settings::IpVersionPreference;

pub async fn resolve(
    runtime: &NetworkRuntime,
    host: &str,
    port: u16,
) -> Result<Vec<SocketAddr>, String> {
    let host = host.trim_matches(['[', ']']);
    if let Ok(ip) = host.parse::<IpAddr>() {
        return Ok(vec![SocketAddr::new(ip, port)]);
    }
    let key = host.trim_end_matches('.').to_lowercase();
    if let Some(ip) = runtime.dns.overrides.get(&key) {
        return Ok(vec![SocketAddr::new(*ip, port)]);
    }
    if runtime.dns.recently_failed(&key) {
        return Err(format!("域名解析失败（负缓存命中）: {host}"));
    }

    let lookup = tokio::net::lookup_host((host, port));
    let addrs = match runtime.dns.resolution_timeout {
        Some(limit) => match timeout(limit, lookup).await {
            Ok(result) => result,
            Err(_) => {
                runtime.dns.record_failure(&key);
                return Err(format!("域名解析超时: {host}"));
            }
        },
        None => lookup.await,
    };
    let mut addrs: Vec<SocketAddr> = match addrs {
        Ok(addrs) => addrs.collect(),
        Err(error) => {
            runtime.dns.record_failure(&key);
            return Err(format!("域名解析失败: {host}: {error}"));
        }
    };
    if addrs.is_empty() {
        runtime.dns.record_failure(&key);
        return Err(format!("域名解析没有返回地址: {host}"));
    }
    sort_by_preference(&mut addrs, runtime.dns.preferred);
    Ok(addrs)
}

pub fn sort_by_preference(addrs: &mut [SocketAddr], preferred: IpVersionPreference) {
    match preferred {
        IpVersionPreference::System => {}
        IpVersionPreference::PreferIpv4 => {
            addrs.sort_by_key(|addr| u8::from(addr.is_ipv6()));
        }
        IpVersionPreference::PreferIpv6 => {
            addrs.sort_by_key(|addr| u8::from(addr.is_ipv4()));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn addrs() -> Vec<SocketAddr> {
        vec![
            "[2001:db8::1]:443".parse().unwrap(),
            "127.0.0.1:443".parse().unwrap(),
        ]
    }

    #[test]
    fn preference_orders_families() {
        let mut list = addrs();
        sort_by_preference(&mut list, IpVersionPreference::PreferIpv4);
        assert!(list[0].is_ipv4());

        let mut list = addrs();
        sort_by_preference(&mut list, IpVersionPreference::PreferIpv6);
        assert!(list[0].is_ipv6());
    }

    #[test]
    fn system_preference_keeps_order() {
        let mut list = addrs();
        let expected = list.clone();
        sort_by_preference(&mut list, IpVersionPreference::System);
        assert_eq!(list, expected);
    }

    #[tokio::test]
    async fn override_short_circuits_resolution() {
        let mut settings = crate::network::settings::NetworkSettings::default();
        settings.dns.overrides = vec![crate::network::settings::DnsOverrideRule {
            hostname: "overwritten.example".into(),
            ip_address: "10.1.2.3".into(),
            ..Default::default()
        }];
        let runtime = crate::network::runtime::NetworkRuntime::build(&settings).unwrap();
        let result = resolve(&runtime, "OVERWRITTEN.example.", 8443)
            .await
            .unwrap();
        assert_eq!(result, vec!["10.1.2.3:8443".parse::<SocketAddr>().unwrap()]);
    }

    #[tokio::test]
    async fn ip_literal_short_circuits_resolution() {
        let runtime = crate::network::runtime::NetworkRuntime::build(&Default::default()).unwrap();
        let result = resolve(&runtime, "127.0.0.9", 80).await.unwrap();
        assert_eq!(result, vec!["127.0.0.9:80".parse::<SocketAddr>().unwrap()]);
        let result = resolve(&runtime, "[::1]", 8080).await.unwrap();
        assert_eq!(result, vec!["[::1]:8080".parse::<SocketAddr>().unwrap()]);
    }
}

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

use tokio::net::lookup_host;
use tokio::time::timeout;

use super::advanced::{match_host, non_host_matches, parse_host_pattern, HostPattern, Target};
use super::error::ScopeError;
use super::matcher::rule_matches;
use super::model::{ScopeConfig, ScopeRule};

const DEFAULT_CACHE_CAPACITY: usize = 256;
const DEFAULT_DNS_TTL: Duration = Duration::from_secs(60);
const DEFAULT_DNS_TIMEOUT: Duration = Duration::from_secs(2);

/// Async scope evaluator with bounded positive and negative DNS caching.
pub struct ScopeEvaluator {
    dns: DnsCache,
}

impl Default for ScopeEvaluator {
    fn default() -> Self {
        Self::new()
    }
}

impl ScopeEvaluator {
    pub fn new() -> Self {
        Self::with_dns_options(DEFAULT_CACHE_CAPACITY, DEFAULT_DNS_TTL, DEFAULT_DNS_TIMEOUT)
    }

    pub fn with_dns_options(cache_capacity: usize, ttl: Duration, timeout: Duration) -> Self {
        Self {
            dns: DnsCache {
                entries: Mutex::new(HashMap::new()),
                capacity: cache_capacity,
                ttl,
                timeout,
            },
        }
    }

    pub async fn is_in_scope(&self, config: &ScopeConfig, url: &str) -> Result<bool, ScopeError> {
        config.validate()?;
        let target = Target::parse(url)?;
        for rule in config.excludes.iter().filter(|rule| rule.enabled) {
            if self
                .rule_matches(rule, config.advanced_control, &target)
                .await?
            {
                return Ok(false);
            }
        }
        for rule in config.includes.iter().filter(|rule| rule.enabled) {
            if self
                .rule_matches(rule, config.advanced_control, &target)
                .await?
            {
                return Ok(true);
            }
        }
        Ok(false)
    }

    async fn rule_matches(
        &self,
        rule: &ScopeRule,
        advanced: bool,
        target: &Target,
    ) -> Result<bool, ScopeError> {
        if !advanced {
            return rule_matches(rule, false, target);
        }
        if !rule.prefix.trim().is_empty() && !rule_matches(rule, false, target)? {
            return Ok(false);
        }
        if !non_host_matches(rule, target)? {
            return Ok(false);
        }
        let raw_host = rule.host_or_ip_range.trim();
        if raw_host.is_empty() {
            return Ok(true);
        }
        let pattern = parse_host_pattern(raw_host)?;
        let resolved = if matches!(pattern, HostPattern::Ip(_)) && target.ip.is_none() {
            Some(self.dns.resolve(&target.host).await?)
        } else {
            None
        };
        match_host(&pattern, raw_host, target, resolved.as_deref())
    }
}

struct DnsCache {
    entries: Mutex<HashMap<String, CachedDns>>,
    capacity: usize,
    ttl: Duration,
    timeout: Duration,
}

struct CachedDns {
    result: Result<Vec<IpAddr>, ScopeError>,
    expires: Instant,
}

impl DnsCache {
    async fn resolve(&self, host: &str) -> Result<Vec<IpAddr>, ScopeError> {
        if let Some(result) = self.cached(host) {
            return result;
        }
        let result = self.lookup(host).await;
        self.insert(host, result.clone());
        result
    }

    async fn lookup(&self, host: &str) -> Result<Vec<IpAddr>, ScopeError> {
        match timeout(self.timeout, lookup_host((host, 0))).await {
            Err(_) => Err(ScopeError::DnsTimeout {
                host: host.to_string(),
            }),
            Ok(Err(error)) => Err(ScopeError::Dns {
                host: host.to_string(),
                message: error.to_string(),
            }),
            Ok(Ok(addresses)) => {
                let mut addresses: Vec<IpAddr> = addresses.map(|address| address.ip()).collect();
                addresses.sort_unstable();
                addresses.dedup();
                if addresses.is_empty() {
                    Err(ScopeError::Dns {
                        host: host.to_string(),
                        message: "lookup returned no addresses".to_string(),
                    })
                } else {
                    Ok(addresses)
                }
            }
        }
    }

    fn cached(&self, host: &str) -> Option<Result<Vec<IpAddr>, ScopeError>> {
        let mut entries = self.lock();
        let entry = entries.get(host)?;
        if entry.expires > Instant::now() {
            return Some(entry.result.clone());
        }
        entries.remove(host);
        None
    }

    fn insert(&self, host: &str, result: Result<Vec<IpAddr>, ScopeError>) {
        if self.capacity == 0 || self.ttl.is_zero() {
            return;
        }
        let mut entries = self.lock();
        let now = Instant::now();
        entries.retain(|_, entry| entry.expires > now);
        if entries.len() >= self.capacity && !entries.contains_key(host) {
            if let Some(key) = entries.keys().next().cloned() {
                entries.remove(&key);
            }
        }
        entries.insert(
            host.to_string(),
            CachedDns {
                result,
                expires: now + self.ttl,
            },
        );
    }

    fn lock(&self) -> MutexGuard<'_, HashMap<String, CachedDns>> {
        self.entries
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

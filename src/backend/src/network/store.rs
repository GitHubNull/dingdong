//! network.json 配置仓：Mutex 快照 + 分节更新 + tmp/rename 原子写。
//! 损坏、版本不符或校验失败时整体回落默认（与 proxy/config.rs 同语义）。

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use tracing::{info, warn};

use super::settings::{
    ConnectionsSection, DnsSection, HttpSection, NetworkSettings, TlsSection, CONFIG_VERSION,
};
use super::validate::validate_settings;

pub struct NetworkConfigStore {
    path: PathBuf,
    settings: Mutex<NetworkSettings>,
}

impl NetworkConfigStore {
    pub fn load(path: PathBuf) -> Self {
        let settings = load_settings(&path);
        info!(path = %path.display(), "network config loaded");
        Self {
            path,
            settings: Mutex::new(settings),
        }
    }

    pub fn snapshot(&self) -> NetworkSettings {
        self.lock().clone()
    }

    pub fn update_connections(
        &self,
        connections: ConnectionsSection,
    ) -> Result<NetworkSettings, String> {
        self.update(|settings| {
            settings.connections = connections;
            Ok(())
        })
    }

    pub fn update_http(&self, http: HttpSection) -> Result<NetworkSettings, String> {
        self.update(|settings| {
            settings.http = http;
            Ok(())
        })
    }

    pub fn update_tls(&self, tls: TlsSection) -> Result<NetworkSettings, String> {
        self.update(|settings| {
            settings.tls = tls;
            Ok(())
        })
    }

    pub fn update_dns(&self, dns: DnsSection) -> Result<NetworkSettings, String> {
        self.update(|settings| {
            settings.dns = dns;
            Ok(())
        })
    }

    fn update<F>(&self, mutate: F) -> Result<NetworkSettings, String>
    where
        F: FnOnce(&mut NetworkSettings) -> Result<(), String>,
    {
        let mut guard = self.lock();
        let mut candidate = guard.clone();
        mutate(&mut candidate)?;
        candidate.version = CONFIG_VERSION;
        validate_settings(&candidate)?;
        persist(&self.path, &candidate)?;
        *guard = candidate.clone();
        Ok(candidate)
    }

    fn lock(&self) -> MutexGuard<'_, NetworkSettings> {
        self.settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn persist(path: &Path, settings: &NetworkSettings) -> Result<(), String> {
    let serialized = serde_json::to_vec_pretty(settings)
        .map_err(|error| format!("序列化网络配置失败: {error}"))?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("创建配置目录 {} 失败: {error}", parent.display()))?;
    }
    let temporary = path.with_extension("json.tmp");
    fs::write(&temporary, serialized)
        .map_err(|error| format!("写入配置文件 {} 失败: {error}", temporary.display()))?;
    fs::rename(&temporary, path)
        .map_err(|error| format!("保存配置文件 {} 失败: {error}", path.display()))?;
    Ok(())
}

fn load_settings(path: &Path) -> NetworkSettings {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return NetworkSettings::default();
        }
        Err(error) => {
            warn!(path = %path.display(), %error, "failed to read network config; using defaults");
            return NetworkSettings::default();
        }
    };
    let settings = match serde_json::from_slice::<NetworkSettings>(&bytes) {
        Ok(settings) => settings,
        Err(error) => {
            warn!(path = %path.display(), %error, "invalid network config; using defaults");
            return NetworkSettings::default();
        }
    };
    if settings.version != CONFIG_VERSION {
        warn!(
            path = %path.display(),
            version = settings.version,
            "unsupported network config version; using defaults"
        );
        return NetworkSettings::default();
    }
    if let Err(error) = validate_settings(&settings) {
        warn!(path = %path.display(), %error, "invalid network settings; using defaults");
        return NetworkSettings::default();
    }
    settings
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::network::settings::{DnsOverrideRule, UpstreamProxyRule};

    #[test]
    fn round_trips_and_survives_restart() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("config").join("network.json");
        let store = NetworkConfigStore::load(path.clone());
        assert_eq!(store.snapshot().connections.timeouts.connect, 120);

        let mut settings = store.snapshot();
        settings.dns.overrides.push(DnsOverrideRule {
            hostname: "example.com".into(),
            ip_address: "127.0.0.1".into(),
            ..Default::default()
        });
        store.update_dns(settings.dns).unwrap();

        let reloaded = NetworkConfigStore::load(path);
        assert_eq!(reloaded.snapshot().dns.overrides.len(), 1);
        assert_eq!(reloaded.snapshot().dns.overrides[0].hostname, "example.com");
        assert_eq!(reloaded.snapshot().connections.timeouts.connect, 120);
    }

    #[test]
    fn corrupted_config_falls_back_to_default() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("network.json");
        fs::write(&path, b"{not-json").unwrap();
        let store = NetworkConfigStore::load(path);
        assert_eq!(store.snapshot(), NetworkSettings::default());
    }

    #[test]
    fn wrong_version_falls_back_to_default() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("network.json");
        let settings = NetworkSettings {
            version: 99,
            ..NetworkSettings::default()
        };
        fs::write(&path, serde_json::to_vec(&settings).unwrap()).unwrap();
        let store = NetworkConfigStore::load(path);
        assert_eq!(store.snapshot(), NetworkSettings::default());
    }

    #[test]
    fn section_update_preserves_other_sections() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("network.json");
        let store = NetworkConfigStore::load(path);

        let mut http = store.snapshot().http;
        http.http1.use_keep_alive = true;
        store.update_http(http).unwrap();

        let mut tls = store.snapshot().tls;
        tls.verify_upstream_tls = true;
        store.update_tls(tls).unwrap();

        let snapshot = store.snapshot();
        assert!(snapshot.http.http1.use_keep_alive);
        assert!(snapshot.tls.verify_upstream_tls);
    }

    #[test]
    fn invalid_section_keeps_previous_snapshot() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("network.json");
        let store = NetworkConfigStore::load(path);

        let mut connections = store.snapshot().connections;
        connections.upstream_proxies.push(UpstreamProxyRule {
            destination_host: "*".into(),
            proxy_host: "127.0.0.1".into(),
            proxy_port: 0,
            ..Default::default()
        });
        assert!(store.update_connections(connections).is_err());
        assert!(store.snapshot().connections.upstream_proxies.is_empty());
    }

    #[test]
    fn write_failure_keeps_previous_snapshot() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("network.json");
        fs::create_dir(&path).unwrap();
        let store = NetworkConfigStore::load(path);
        let mut dns = store.snapshot().dns;
        dns.preferred_ip_version = crate::network::settings::IpVersionPreference::PreferIpv4;
        assert!(store.update_dns(dns).is_err());
        assert_eq!(
            store.snapshot().dns.preferred_ip_version,
            crate::network::settings::IpVersionPreference::System
        );
    }
}

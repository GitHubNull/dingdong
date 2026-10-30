use std::fs;
use std::net::{IpAddr, SocketAddr};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use serde::{Deserialize, Serialize};
use tracing::{info, warn};

pub const DEFAULT_HOST: &str = "0.0.0.0";
pub const DEFAULT_PORT: u16 = 8888;
pub const MAX_LISTENERS: usize = 16;
pub const CONFIG_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListenerConfig {
    pub host: IpAddr,
    pub port: u16,
}

impl ListenerConfig {
    pub fn socket_addr(&self) -> SocketAddr {
        SocketAddr::new(self.host, self.port)
    }

    pub fn display(&self) -> String {
        format_socket(self.host, self.port)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxyConfig {
    #[serde(default = "config_version")]
    pub version: u32,
    pub listeners: Vec<ListenerConfig>,
}

impl Default for ProxyConfig {
    fn default() -> Self {
        Self {
            version: CONFIG_VERSION,
            listeners: vec![ListenerConfig {
                host: DEFAULT_HOST.parse().expect("valid default host"),
                port: DEFAULT_PORT,
            }],
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListenerInput {
    pub host: String,
    pub port: u32,
}

pub fn validate_listeners(inputs: Vec<ListenerInput>) -> Result<Vec<ListenerConfig>, String> {
    if inputs.is_empty() {
        return Err("至少需要一个监听地址".to_string());
    }
    if inputs.len() > MAX_LISTENERS {
        return Err(format!("最多支持 {MAX_LISTENERS} 个监听地址"));
    }

    let mut listeners = Vec::with_capacity(inputs.len());
    for input in inputs {
        let host = normalize_host(&input.host)?;
        if input.port == 0 || input.port > u16::MAX as u32 {
            return Err(format!("端口必须在 1-65535 之间: {}", input.port));
        }
        listeners.push(ListenerConfig {
            host,
            port: input.port as u16,
        });
    }
    validate_config(&listeners)?;
    Ok(listeners)
}

fn validate_config(listeners: &[ListenerConfig]) -> Result<(), String> {
    if listeners.is_empty() {
        return Err("至少需要一个监听地址".to_string());
    }
    if listeners.len() > MAX_LISTENERS {
        return Err(format!("最多支持 {MAX_LISTENERS} 个监听地址"));
    }
    for (index, listener) in listeners.iter().enumerate() {
        if listener.port == 0 {
            return Err("端口必须在 1-65535 之间: 0".to_string());
        }
        if listeners[..index]
            .iter()
            .any(|other| other.host == listener.host && other.port == listener.port)
        {
            return Err(format!("监听地址重复: {}", listener.display()));
        }
        if listener.host.is_unspecified() {
            let conflicts = listeners
                .iter()
                .enumerate()
                .any(|(other_index, other)| other_index != index && other.port == listener.port);
            if conflicts {
                return Err(format!(
                    "端口 {} 上不能同时使用通配地址与其他地址",
                    listener.port
                ));
            }
        }
    }
    Ok(())
}

fn normalize_host(raw: &str) -> Result<IpAddr, String> {
    let trimmed = raw.trim();
    let value = trimmed
        .strip_prefix('[')
        .and_then(|value| value.strip_suffix(']'))
        .unwrap_or(trimmed);
    value
        .parse::<IpAddr>()
        .map_err(|_| format!("无效的 IP 地址: {trimmed}"))
}

fn format_socket(host: IpAddr, port: u16) -> String {
    if host.is_ipv6() {
        format!("[{host}]:{port}")
    } else {
        format!("{host}:{port}")
    }
}

fn config_version() -> u32 {
    CONFIG_VERSION
}

pub struct ProxyConfigStore {
    path: PathBuf,
    config: Mutex<ProxyConfig>,
}

impl ProxyConfigStore {
    pub fn load(path: PathBuf) -> Self {
        let config = load_config(&path);
        info!(
            path = %path.display(),
            listeners = config.listeners.len(),
            "proxy listen config loaded"
        );
        Self {
            path,
            config: Mutex::new(config),
        }
    }

    pub fn snapshot(&self) -> ProxyConfig {
        self.lock().clone()
    }

    pub fn replace(&self, listeners: Vec<ListenerConfig>) -> Result<(), String> {
        validate_config(&listeners)?;
        let config = ProxyConfig {
            version: CONFIG_VERSION,
            listeners,
        };
        let serialized = serde_json::to_vec_pretty(&config)
            .map_err(|error| format!("序列化监听配置失败: {error}"))?;
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("创建配置目录 {} 失败: {error}", parent.display()))?;
        }
        let temporary = self.path.with_extension("json.tmp");
        fs::write(&temporary, serialized)
            .map_err(|error| format!("写入配置文件 {} 失败: {error}", temporary.display()))?;
        fs::rename(&temporary, &self.path)
            .map_err(|error| format!("保存配置文件 {} 失败: {error}", self.path.display()))?;
        *self.lock() = config;
        Ok(())
    }

    fn lock(&self) -> MutexGuard<'_, ProxyConfig> {
        self.config
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn load_config(path: &Path) -> ProxyConfig {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return ProxyConfig::default()
        }
        Err(error) => {
            warn!(path = %path.display(), %error, "failed to read proxy config; using defaults");
            return ProxyConfig::default();
        }
    };
    let config = match serde_json::from_slice::<ProxyConfig>(&bytes) {
        Ok(config) => config,
        Err(error) => {
            warn!(path = %path.display(), %error, "invalid proxy config; using defaults");
            return ProxyConfig::default();
        }
    };
    if config.version != CONFIG_VERSION {
        warn!(
            path = %path.display(),
            version = config.version,
            "unsupported proxy config version; using defaults"
        );
        return ProxyConfig::default();
    }
    if let Err(error) = validate_config(&config.listeners) {
        warn!(path = %path.display(), %error, "invalid proxy listeners; using defaults");
        return ProxyConfig::default();
    }
    config
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input(host: &str, port: u32) -> ListenerInput {
        ListenerInput {
            host: host.to_string(),
            port,
        }
    }

    #[test]
    fn default_config_listens_on_all_interfaces() {
        let config = ProxyConfig::default();
        assert_eq!(config.listeners.len(), 1);
        assert_eq!(config.listeners[0].display(), "0.0.0.0:8888");
    }

    #[test]
    fn validates_multiple_specific_addresses_on_same_port() {
        let listeners =
            validate_listeners(vec![input("127.0.0.1", 8888), input("192.168.1.5", 8888)]).unwrap();
        assert_eq!(listeners.len(), 2);
    }

    #[test]
    fn normalizes_bracketed_ipv6_host() {
        let listeners = validate_listeners(vec![input("[::1]", 8888)]).unwrap();
        assert_eq!(listeners[0].host, "::1".parse::<IpAddr>().unwrap());
        assert_eq!(listeners[0].display(), "[::1]:8888");
    }

    #[test]
    fn rejects_invalid_listener_inputs() {
        assert!(validate_listeners(vec![]).is_err());
        assert!(validate_listeners(vec![input("example.com", 8888)]).is_err());
        assert!(validate_listeners(vec![input("127.0.0.1", 0)]).is_err());
        assert!(validate_listeners(vec![input("127.0.0.1", 65536)]).is_err());
        assert!(
            validate_listeners(vec![input("127.0.0.1", 8888), input("127.0.0.1", 8888)]).is_err()
        );
        assert!(
            validate_listeners(vec![input("0.0.0.0", 8888), input("127.0.0.1", 8888)]).is_err()
        );
        assert!(validate_listeners(vec![input("0.0.0.0", 8888), input("::", 8888)]).is_err());
    }

    #[test]
    fn rejects_more_than_max_listeners() {
        let inputs = (0..MAX_LISTENERS + 1)
            .map(|index| input("127.0.0.1", 9000 + index as u32))
            .collect();
        assert!(validate_listeners(inputs).is_err());
    }

    #[test]
    fn config_store_round_trips_and_survives_restart() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("config").join("proxy.json");
        let store = ProxyConfigStore::load(path.clone());
        assert_eq!(store.snapshot().listeners[0].display(), "0.0.0.0:8888");

        store
            .replace(validate_listeners(vec![input("127.0.0.1", 8899)]).unwrap())
            .unwrap();
        let reloaded = ProxyConfigStore::load(path);
        assert_eq!(reloaded.snapshot().listeners[0].display(), "127.0.0.1:8899");
    }

    #[test]
    fn corrupted_config_falls_back_to_default() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("proxy.json");
        fs::write(&path, b"{not-json").unwrap();
        let store = ProxyConfigStore::load(path);
        assert_eq!(store.snapshot().listeners[0].display(), "0.0.0.0:8888");
    }

    #[test]
    fn write_failure_keeps_previous_snapshot() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("proxy.json");
        fs::create_dir(&path).unwrap();
        let store = ProxyConfigStore::load(path);
        let result = store.replace(validate_listeners(vec![input("127.0.0.1", 8899)]).unwrap());
        assert!(result.is_err());
        assert_eq!(store.snapshot().listeners[0].display(), "0.0.0.0:8888");
    }
}

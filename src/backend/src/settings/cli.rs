//! 用户级 CLI 接入设置（config/cli.yaml，含远程访问 token，不进入设置包）。

use std::net::IpAddr;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use serde::{Deserialize, Serialize};

use crate::utils::config_io::{load_yaml, write_yaml_atomic, MAX_CONFIG_BYTES};

pub const CLI_SETTINGS_VERSION: u32 = 1;
pub const DEFAULT_CLI_HOST: &str = "127.0.0.1";
pub const DEFAULT_CLI_PORT: u16 = 1421;
pub const MIN_REMOTE_TOKEN_LEN: usize = 16;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct CliSettings {
    pub version: u32,
    /// 未显式设置时按构建环境决定（debug 默认开、release 默认关）。
    pub enabled: Option<bool>,
    pub listen_host: String,
    pub listen_port: u16,
    pub remote_enabled: bool,
    pub remote_token: String,
}

impl Default for CliSettings {
    fn default() -> Self {
        Self {
            version: CLI_SETTINGS_VERSION,
            enabled: None,
            listen_host: DEFAULT_CLI_HOST.to_string(),
            listen_port: DEFAULT_CLI_PORT,
            remote_enabled: false,
            remote_token: String::new(),
        }
    }
}

impl CliSettings {
    pub fn token_valid(&self) -> bool {
        self.remote_token.trim().len() >= MIN_REMOTE_TOKEN_LEN
    }

    pub fn listen_host_is_loopback(&self) -> bool {
        self.listen_host
            .trim()
            .parse::<IpAddr>()
            .map(|ip| ip.is_loopback())
            .unwrap_or(false)
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.version != CLI_SETTINGS_VERSION {
            return Err(format!(
                "不支持的 CLI 设置版本 {}，期望 {CLI_SETTINGS_VERSION}",
                self.version
            ));
        }
        if self.listen_port == 0 {
            return Err("CLI 监听端口必须在 1-65535 之间".to_string());
        }
        let host = self.listen_host.trim();
        if host.is_empty() {
            return Err("CLI 监听地址不能为空".to_string());
        }
        if host.parse::<IpAddr>().is_err() {
            return Err(format!(
                "CLI 监听地址必须是合法 IP 地址（如 127.0.0.1 或 0.0.0.0）: {host}"
            ));
        }
        let token = self.remote_token.trim();
        if !token.is_empty() && !self.token_valid() {
            return Err(format!(
                "远程访问 token 长度至少 {MIN_REMOTE_TOKEN_LEN} 个字符"
            ));
        }
        let requires_token = self.remote_enabled || !self.listen_host_is_loopback();
        if requires_token && !self.token_valid() {
            return Err(format!(
                "开启远程访问或监听非回环地址时必须配置至少 {MIN_REMOTE_TOKEN_LEN} 个字符的远程访问 token"
            ));
        }
        Ok(())
    }

    pub fn normalized(mut self) -> Result<Self, String> {
        if self.version > CLI_SETTINGS_VERSION {
            return Err(format!(
                "CLI 设置版本 {} 高于支持的 {CLI_SETTINGS_VERSION}",
                self.version
            ));
        }
        self.version = CLI_SETTINGS_VERSION;
        self.listen_host = self.listen_host.trim().to_string();
        self.remote_token = self.remote_token.trim().to_string();
        self.validate()?;
        Ok(self)
    }

    /// 脱敏 token（仅首尾 4 字符），供设置页展示。
    pub fn token_masked(&self) -> String {
        let token = self.remote_token.trim();
        if token.is_empty() {
            return String::new();
        }
        if token.len() <= 8 {
            return "****".to_string();
        }
        format!("{}…{}", &token[..4], &token[token.len() - 4..])
    }
}

pub struct CliSettingsStore {
    path: PathBuf,
    settings: Mutex<CliSettings>,
}

impl CliSettingsStore {
    pub fn load(path: impl Into<PathBuf>) -> Self {
        let path = path.into();
        let loaded = load_yaml::<CliSettings>(&path, MAX_CONFIG_BYTES);
        let mut warning = loaded.warning;
        let settings = match loaded.value {
            Some(settings) => match settings.normalized() {
                Ok(settings) => settings,
                Err(error) => {
                    warning = Some(format!("{error}; 已回退默认 CLI 设置"));
                    CliSettings::default()
                }
            },
            None => CliSettings::default(),
        };
        if let Some(warning) = warning {
            tracing::warn!(path = %path.display(), %warning, "failed to load cli settings; using defaults");
        }
        Self {
            path,
            settings: Mutex::new(settings),
        }
    }

    pub fn snapshot(&self) -> CliSettings {
        self.lock().clone()
    }

    /// 校验并原子写盘，成功后发布到内存。
    pub fn replace(&self, settings: CliSettings) -> Result<CliSettings, String> {
        let settings = settings.normalized()?;
        write_yaml_atomic(&self.path, &settings)
            .map_err(|error| format!("保存 CLI 设置失败: {error}"))?;
        *self.lock() = settings.clone();
        Ok(settings)
    }

    fn lock(&self) -> MutexGuard<'_, CliSettings> {
        self.settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_settings_are_loopback_only() {
        let settings = CliSettings::default();
        assert!(settings.enabled.is_none());
        assert_eq!(settings.listen_host, "127.0.0.1");
        assert_eq!(settings.listen_port, 1421);
        assert!(!settings.remote_enabled);
        assert!(settings.validate().is_ok());
    }

    #[test]
    fn remote_enabled_requires_strong_token() {
        let mut settings = CliSettings {
            remote_enabled: true,
            ..CliSettings::default()
        };
        assert!(settings.validate().is_err());
        settings.remote_token = "short".to_string();
        assert!(settings.validate().is_err());
        settings.remote_token = "a".repeat(MIN_REMOTE_TOKEN_LEN);
        assert!(settings.validate().is_ok());
    }

    #[test]
    fn non_loopback_host_requires_token() {
        let mut settings = CliSettings {
            listen_host: "0.0.0.0".to_string(),
            ..CliSettings::default()
        };
        assert!(settings.validate().is_err());
        settings.remote_token = "b".repeat(MIN_REMOTE_TOKEN_LEN);
        assert!(settings.validate().is_ok());
    }

    #[test]
    fn invalid_host_and_port_are_rejected() {
        let host = CliSettings {
            listen_host: "localhost".to_string(),
            ..CliSettings::default()
        };
        assert!(host.validate().is_err());
        let port = CliSettings {
            listen_port: 0,
            ..CliSettings::default()
        };
        assert!(port.validate().is_err());
    }

    #[test]
    fn token_is_masked() {
        let settings = CliSettings {
            remote_token: "abcdefghijklmnop".to_string(),
            ..CliSettings::default()
        };
        assert_eq!(settings.token_masked(), "abcd…mnop");
        assert_eq!(CliSettings::default().token_masked(), "");
    }

    #[test]
    fn store_round_trips_yaml() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("cli.yaml");
        let store = CliSettingsStore::load(&path);
        assert_eq!(store.snapshot(), CliSettings::default());
        let saved = CliSettings {
            enabled: Some(false),
            listen_host: "0.0.0.0".to_string(),
            listen_port: 1422,
            remote_enabled: true,
            remote_token: "c".repeat(24),
            ..CliSettings::default()
        };
        store.replace(saved.clone()).unwrap();
        let reloaded = CliSettingsStore::load(&path);
        assert_eq!(reloaded.snapshot(), saved);
    }
}

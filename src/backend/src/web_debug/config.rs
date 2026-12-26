//! CLI 接入服务的有效配置解析：配置文件（CliSettings）+ 环境变量 + 构建默认值。

use std::fmt;
use std::net::IpAddr;

use serde::Serialize;

use crate::settings::{CliSettings, MIN_REMOTE_TOKEN_LEN};

pub const DEV_DEFAULT_ENABLED: bool = cfg!(debug_assertions);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EnabledSource {
    Default,
    Config,
    Env,
    LegacyWebDebug,
}

impl fmt::Display for EnabledSource {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let value = match self {
            Self::Default => "default",
            Self::Config => "config",
            Self::Env => "env",
            Self::LegacyWebDebug => "legacy_web_debug",
        };
        formatter.write_str(value)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EffectiveCliConfig {
    pub enabled: bool,
    pub enabled_source: EnabledSource,
    pub listen_host: String,
    pub listen_port: u16,
    pub remote_enabled: bool,
    pub remote_token: String,
    pub env_override: bool,
}

impl EffectiveCliConfig {
    pub fn token_valid(&self) -> bool {
        self.remote_token.trim().len() >= MIN_REMOTE_TOKEN_LEN
    }

    /// 实际绑定地址：仅远程访问开启且 token 有效时才监听非回环地址。
    pub fn bind_host(&self) -> String {
        if self.remote_enabled && self.token_valid() {
            self.listen_host.clone()
        } else {
            "127.0.0.1".to_string()
        }
    }

    /// 本地 CLI 发现用的连接地址（0.0.0.0/:: 归一化为回环）。
    pub fn connect_host(&self) -> String {
        let host = self.bind_host();
        match host.parse::<IpAddr>() {
            Ok(ip) if ip.is_unspecified() => "127.0.0.1".to_string(),
            _ => host,
        }
    }
}

/// 解析有效配置。`env` 为环境变量读取函数，便于单测注入。
pub fn resolve(
    settings: &CliSettings,
    dev_default: bool,
    env: &dyn Fn(&str) -> Option<String>,
) -> EffectiveCliConfig {
    let mut enabled = settings.enabled.unwrap_or(dev_default);
    let mut enabled_source = if settings.enabled.is_some() {
        EnabledSource::Config
    } else {
        EnabledSource::Default
    };
    let mut env_override = false;

    if let Some(value) = env("DINGDONG_CLI").filter(|value| !value.trim().is_empty()) {
        if let Some(parsed) = parse_bool(&value) {
            enabled = parsed;
            enabled_source = EnabledSource::Env;
            env_override = true;
        } else {
            tracing::warn!(%value, "invalid DINGDONG_CLI value; ignored");
        }
    } else if let Some(value) = env("DINGDONG_WEB_DEBUG").filter(|value| !value.trim().is_empty()) {
        if parse_bool(&value) == Some(true) {
            enabled = true;
            enabled_source = EnabledSource::LegacyWebDebug;
            env_override = true;
        }
    }

    let mut listen_host = settings.listen_host.trim().to_string();
    if let Some(value) = env("DINGDONG_CLI_HOST").filter(|value| !value.trim().is_empty()) {
        if value.trim().parse::<IpAddr>().is_ok() {
            listen_host = value.trim().to_string();
            env_override = true;
        } else {
            tracing::warn!(%value, "invalid DINGDONG_CLI_HOST value; ignored");
        }
    }

    let mut listen_port = settings.listen_port;
    let port_value = env("DINGDONG_CLI_PORT")
        .filter(|value| !value.trim().is_empty())
        .or_else(|| env("DINGDONG_WEB_DEBUG_PORT").filter(|value| !value.trim().is_empty()));
    if let Some(value) = port_value {
        match value.trim().parse::<u16>() {
            Ok(port) if port > 0 => {
                listen_port = port;
                env_override = true;
            }
            _ => tracing::warn!(%value, "invalid CLI port value; ignored"),
        }
    }

    let mut remote_enabled = settings.remote_enabled;
    if let Some(value) = env("DINGDONG_CLI_REMOTE").filter(|value| !value.trim().is_empty()) {
        if let Some(parsed) = parse_bool(&value) {
            remote_enabled = parsed;
            env_override = true;
        } else {
            tracing::warn!(%value, "invalid DINGDONG_CLI_REMOTE value; ignored");
        }
    }

    let mut remote_token = settings.remote_token.trim().to_string();
    if let Some(value) = env("DINGDONG_CLI_TOKEN").filter(|value| !value.trim().is_empty()) {
        remote_token = value.trim().to_string();
        env_override = true;
    }

    EffectiveCliConfig {
        enabled,
        enabled_source,
        listen_host,
        listen_port,
        remote_enabled,
        remote_token,
        env_override,
    }
}

pub fn parse_bool(value: &str) -> Option<bool> {
    match value.trim().to_ascii_lowercase().as_str() {
        "1" | "true" | "on" | "yes" => Some(true),
        "0" | "false" | "off" | "no" => Some(false),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn no_env(_: &str) -> Option<String> {
        None
    }

    fn env_of(pairs: &'static [(&'static str, &'static str)]) -> impl Fn(&str) -> Option<String> {
        move |key| {
            pairs
                .iter()
                .find(|(name, _)| *name == key)
                .map(|(_, value)| value.to_string())
        }
    }

    #[test]
    fn defaults_follow_build_profile() {
        let settings = CliSettings::default();
        let dev = resolve(&settings, true, &no_env);
        assert!(dev.enabled);
        assert_eq!(dev.enabled_source, EnabledSource::Default);
        let prod = resolve(&settings, false, &no_env);
        assert!(!prod.enabled);
        assert_eq!(prod.enabled_source, EnabledSource::Default);
    }

    #[test]
    fn explicit_config_enabled_overrides_default() {
        let settings = CliSettings {
            enabled: Some(true),
            ..CliSettings::default()
        };
        let resolved = resolve(&settings, false, &no_env);
        assert!(resolved.enabled);
        assert_eq!(resolved.enabled_source, EnabledSource::Config);
    }

    #[test]
    fn env_overrides_config_and_default() {
        let settings = CliSettings {
            enabled: Some(true),
            ..CliSettings::default()
        };
        let env = env_of(&[
            ("DINGDONG_CLI", "0"),
            ("DINGDONG_CLI_PORT", "1999"),
            ("DINGDONG_CLI_REMOTE", "1"),
            ("DINGDONG_CLI_TOKEN", "token-token-token-token"),
        ]);
        let resolved = resolve(&settings, true, &env);
        assert!(!resolved.enabled);
        assert_eq!(resolved.enabled_source, EnabledSource::Env);
        assert_eq!(resolved.listen_port, 1999);
        assert!(resolved.remote_enabled);
        assert_eq!(resolved.remote_token, "token-token-token-token");
        assert!(resolved.env_override);
    }

    #[test]
    fn legacy_web_debug_env_enables_bridge() {
        let settings = CliSettings {
            enabled: Some(false),
            ..CliSettings::default()
        };
        let env = env_of(&[
            ("DINGDONG_WEB_DEBUG", "1"),
            ("DINGDONG_WEB_DEBUG_PORT", "1422"),
        ]);
        let resolved = resolve(&settings, false, &env);
        assert!(resolved.enabled);
        assert_eq!(resolved.enabled_source, EnabledSource::LegacyWebDebug);
        assert_eq!(resolved.listen_port, 1422);
    }

    #[test]
    fn remote_binding_requires_valid_token() {
        let settings = CliSettings {
            listen_host: "0.0.0.0".to_string(),
            enabled: Some(true),
            remote_enabled: true,
            remote_token: "short".to_string(),
            ..CliSettings::default()
        };
        let resolved = resolve(&settings, true, &no_env);
        assert!(!resolved.token_valid());
        assert_eq!(resolved.bind_host(), "127.0.0.1");
        let mut valid = resolved.clone();
        valid.remote_token = "x".repeat(MIN_REMOTE_TOKEN_LEN);
        assert_eq!(valid.bind_host(), "0.0.0.0");
        assert_eq!(valid.connect_host(), "127.0.0.1");
    }
}

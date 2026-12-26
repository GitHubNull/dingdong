//! CLI/调试桥访问策略：本地回环、远程 token、浏览器开发桥分流。

use axum::http::{
    header::{AUTHORIZATION, HOST, ORIGIN},
    HeaderMap,
};
use serde::Serialize;

use crate::settings::MIN_REMOTE_TOKEN_LEN;

pub const BROWSER_DEV_ORIGINS: [&str; 2] = ["http://localhost:1420", "http://127.0.0.1:1420"];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RequestMode {
    /// 本机浏览器开发调试（旧 126 条只读白名单）。
    BrowserLegacy,
    /// CLI 客户端（完整抓包测试能力）。
    Cli,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DenyReason {
    Unauthorized,
    Forbidden,
    OriginForbidden,
    HostForbidden,
    RemoteDisabled,
}

impl DenyReason {
    pub fn status(self) -> u16 {
        match self {
            Self::Unauthorized => 401,
            _ => 403,
        }
    }

    pub fn code(self) -> &'static str {
        match self {
            Self::Unauthorized => "unauthorized",
            Self::Forbidden => "forbidden",
            Self::OriginForbidden => "origin_forbidden",
            Self::HostForbidden => "host_forbidden",
            Self::RemoteDisabled => "remote_disabled",
        }
    }

    pub fn message(self) -> &'static str {
        match self {
            Self::Unauthorized => "missing authorization token",
            Self::Forbidden => "invalid authorization token",
            Self::OriginForbidden => "origin is not allowed",
            Self::HostForbidden => "host is not allowed",
            Self::RemoteDisabled => {
                "remote CLI access is disabled; enable it and configure a remote access token"
            }
        }
    }
}

pub struct PolicyInput<'a> {
    pub peer_is_loopback: bool,
    pub port: u16,
    pub bootstrap_token: &'a str,
    pub remote_enabled: bool,
    pub remote_token: &'a str,
}

/// 常量时间字符串比较（长度不同直接返回 false）。
pub fn constant_time_eq(left: &str, right: &str) -> bool {
    let left = left.as_bytes();
    let right = right.as_bytes();
    if left.len() != right.len() {
        return false;
    }
    let mut diff = 0_u8;
    for (a, b) in left.iter().zip(right.iter()) {
        diff |= a ^ b;
    }
    diff == 0
}

pub fn valid_host(headers: &HeaderMap, port: u16) -> bool {
    let Some(host) = header_value(headers, HOST) else {
        return false;
    };
    is_loopback_host(host, port)
}

fn is_loopback_host(host: &str, port: u16) -> bool {
    host == format!("127.0.0.1:{port}")
        || host == format!("localhost:{port}")
        || host == format!("[::1]:{port}")
}

pub fn allowed_origin(headers: &HeaderMap) -> Option<&str> {
    let origin = header_value(headers, ORIGIN)?;
    BROWSER_DEV_ORIGINS.contains(&origin).then_some(origin)
}

fn header_value(headers: &HeaderMap, name: axum::http::header::HeaderName) -> Option<&str> {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
}

fn bearer_token(headers: &HeaderMap) -> Option<&str> {
    header_value(headers, AUTHORIZATION).and_then(|value| value.strip_prefix("Bearer "))
}

fn remote_token_valid(remote_token: &str) -> bool {
    remote_token.trim().len() >= MIN_REMOTE_TOKEN_LEN
}

/// 评估 `/invoke` 与 `/capabilities` 的访问权限并返回能力分流模式。
pub fn evaluate(headers: &HeaderMap, input: &PolicyInput<'_>) -> Result<RequestMode, DenyReason> {
    let origin = header_value(headers, ORIGIN);
    let bearer = bearer_token(headers);

    if input.peer_is_loopback {
        if let Some(origin) = origin {
            if !BROWSER_DEV_ORIGINS.contains(&origin) {
                return Err(DenyReason::OriginForbidden);
            }
            if !valid_host(headers, input.port) {
                return Err(DenyReason::HostForbidden);
            }
            let Some(bearer) = bearer else {
                return Err(DenyReason::Unauthorized);
            };
            if !constant_time_eq(bearer, input.bootstrap_token) {
                return Err(DenyReason::Unauthorized);
            }
            return Ok(RequestMode::BrowserLegacy);
        }
        if !valid_host(headers, input.port) {
            return Err(DenyReason::HostForbidden);
        }
        let Some(bearer) = bearer else {
            return Err(DenyReason::Unauthorized);
        };
        let bootstrap_ok = constant_time_eq(bearer, input.bootstrap_token);
        let remote_ok = remote_token_valid(input.remote_token)
            && constant_time_eq(bearer, input.remote_token.trim());
        if bootstrap_ok || remote_ok {
            Ok(RequestMode::Cli)
        } else {
            Err(DenyReason::Forbidden)
        }
    } else {
        if origin.is_some() {
            return Err(DenyReason::OriginForbidden);
        }
        if !input.remote_enabled || !remote_token_valid(input.remote_token) {
            return Err(DenyReason::RemoteDisabled);
        }
        let Some(bearer) = bearer else {
            return Err(DenyReason::Unauthorized);
        };
        if constant_time_eq(bearer, input.remote_token.trim()) {
            Ok(RequestMode::Cli)
        } else {
            Err(DenyReason::Forbidden)
        }
    }
}

/// `/events` WebSocket 升级前检查（token 在连接首帧 auth 中校验）。
/// 浏览器开发桥无法自定义 Authorization 头，故升级阶段只校验 Origin/Host 与远程开关。
pub fn evaluate_events(headers: &HeaderMap, input: &PolicyInput<'_>) -> Result<(), DenyReason> {
    let origin = header_value(headers, ORIGIN);
    if input.peer_is_loopback {
        if let Some(origin) = origin {
            if !BROWSER_DEV_ORIGINS.contains(&origin) {
                return Err(DenyReason::OriginForbidden);
            }
        }
        if !valid_host(headers, input.port) {
            return Err(DenyReason::HostForbidden);
        }
        Ok(())
    } else {
        if origin.is_some() {
            return Err(DenyReason::OriginForbidden);
        }
        if !input.remote_enabled || !remote_token_valid(input.remote_token) {
            return Err(DenyReason::RemoteDisabled);
        }
        Ok(())
    }
}

/// WS 首帧 auth 校验：回环接受 bootstrap 或远程 token；远程只接受远程 token。
pub fn ws_auth_token_allowed(token: &str, peer_is_loopback: bool, input: &PolicyInput<'_>) -> bool {
    if peer_is_loopback {
        constant_time_eq(token, input.bootstrap_token)
            || (remote_token_valid(input.remote_token)
                && constant_time_eq(token, input.remote_token.trim()))
    } else {
        input.remote_enabled
            && remote_token_valid(input.remote_token)
            && constant_time_eq(token, input.remote_token.trim())
    }
}

#[cfg(test)]
mod tests {
    use axum::http::{HeaderMap, HeaderValue};

    use super::*;

    const BOOTSTRAP: &str = "bootstrap-token-value";
    const REMOTE: &str = "remote-token-value-1234";

    fn headers(host: &str, origin: Option<&str>, bearer: Option<&str>) -> HeaderMap {
        let mut map = HeaderMap::new();
        map.insert(HOST, HeaderValue::from_str(host).unwrap());
        if let Some(origin) = origin {
            map.insert(ORIGIN, HeaderValue::from_str(origin).unwrap());
        }
        if let Some(bearer) = bearer {
            map.insert(
                AUTHORIZATION,
                HeaderValue::from_str(&format!("Bearer {bearer}")).unwrap(),
            );
        }
        map
    }

    fn input(loopback: bool, remote_enabled: bool) -> PolicyInput<'static> {
        PolicyInput {
            peer_is_loopback: loopback,
            port: 1421,
            bootstrap_token: BOOTSTRAP,
            remote_enabled,
            remote_token: REMOTE,
        }
    }

    #[test]
    fn browser_origin_uses_legacy_mode_only_on_loopback() {
        let h = headers(
            "127.0.0.1:1421",
            Some("http://localhost:1420"),
            Some(BOOTSTRAP),
        );
        assert_eq!(
            evaluate(&h, &input(true, false)),
            Ok(RequestMode::BrowserLegacy)
        );
        let remote = headers(
            "192.168.1.5:1421",
            Some("http://localhost:1420"),
            Some(REMOTE),
        );
        assert_eq!(
            evaluate(&remote, &input(false, true)),
            Err(DenyReason::OriginForbidden)
        );
    }

    #[test]
    fn local_cli_accepts_bootstrap_or_remote_token() {
        let h = headers("127.0.0.1:1421", None, Some(BOOTSTRAP));
        assert_eq!(evaluate(&h, &input(true, false)), Ok(RequestMode::Cli));
        let h = headers("localhost:1421", None, Some(REMOTE));
        assert_eq!(evaluate(&h, &input(true, true)), Ok(RequestMode::Cli));
        let h = headers("127.0.0.1:1421", None, Some("wrong-token"));
        assert_eq!(evaluate(&h, &input(true, true)), Err(DenyReason::Forbidden));
        let h = headers("127.0.0.1:1421", None, None);
        assert_eq!(
            evaluate(&h, &input(true, true)),
            Err(DenyReason::Unauthorized)
        );
        let h = headers("example.com:1421", None, Some(BOOTSTRAP));
        assert_eq!(
            evaluate(&h, &input(true, true)),
            Err(DenyReason::HostForbidden)
        );
    }

    #[test]
    fn remote_requires_enabled_valid_token() {
        let good = headers("192.168.1.5:1421", None, Some(REMOTE));
        assert_eq!(evaluate(&good, &input(false, true)), Ok(RequestMode::Cli));
        assert_eq!(
            evaluate(&good, &input(false, false)),
            Err(DenyReason::RemoteDisabled)
        );
        let missing = headers("192.168.1.5:1421", None, None);
        assert_eq!(
            evaluate(&missing, &input(false, true)),
            Err(DenyReason::Unauthorized)
        );
        let wrong = headers("192.168.1.5:1421", None, Some("nope"));
        assert_eq!(
            evaluate(&wrong, &input(false, true)),
            Err(DenyReason::Forbidden)
        );
        let short_token = PolicyInput {
            remote_token: "short",
            ..input(false, true)
        };
        assert_eq!(
            evaluate(&good, &short_token),
            Err(DenyReason::RemoteDisabled)
        );
    }

    #[test]
    fn events_upgrade_policy() {
        let browser = headers("127.0.0.1:1421", Some("http://127.0.0.1:1420"), None);
        assert_eq!(evaluate_events(&browser, &input(true, false)), Ok(()));
        assert!(ws_auth_token_allowed(BOOTSTRAP, true, &input(true, false)));
        let remote = headers("192.168.1.5:1421", None, None);
        assert_eq!(
            evaluate_events(&remote, &input(false, false)),
            Err(DenyReason::RemoteDisabled)
        );
        assert_eq!(evaluate_events(&remote, &input(false, true)), Ok(()));
        assert!(!ws_auth_token_allowed(
            BOOTSTRAP,
            false,
            &input(false, true)
        ));
        assert!(ws_auth_token_allowed(REMOTE, false, &input(false, true)));
    }

    #[test]
    fn token_comparison_is_exact() {
        assert!(constant_time_eq("same", "same"));
        assert!(!constant_time_eq("same", "diff"));
        assert!(!constant_time_eq("same", "same-longer"));
    }
}

//! 会话运行时：持有生效配置快照，并为发送通道提供自动替换判定链：
//! 总开关 → 通道开关 → 作用域 → 唯一激活且启用的会话。

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::Value;
use tracing::warn;

use crate::scope::ScopeConfig;

use super::auto_parse::{smart_parse, ParseOutcome};
use super::extract;
use super::import_export;
use super::model::{SessionConfig, SessionScope, SessionScopeMode};
use super::parse::parse_raw_http;
use super::replace;
use super::store::SessionStore;
use super::tab_import_export::{self, SessionTab};
use super::update::FieldDiff;

/// 自动替换的发送通道。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SessionChannel {
    Repeater,
    Intruder,
    Proxy,
    /// 权限测试：自动替换默认关闭，手动替换独占（防止激活会话二次覆盖）。
    Authz,
}

/// 手动替换试算的结果：替换后的完整 request_data 与命中统计。
pub struct AppliedRequest {
    pub session_name: String,
    pub applied: usize,
    pub request: Value,
}

pub struct SessionService {
    store: RwLock<Option<SessionStore>>,
    config: RwLock<Arc<SessionConfig>>,
}

impl SessionService {
    pub fn load_layered(user_path: impl Into<PathBuf>, project_path: Option<PathBuf>) -> Self {
        Self::new(Some(SessionStore::new(user_path, project_path)))
    }

    pub fn new(store: Option<SessionStore>) -> Self {
        let (config, warning) = match store.as_ref() {
            Some(store) => store.load(),
            None => (SessionConfig::default(), None),
        };
        if let Some(warning) = warning {
            warn!(%warning, "session config fallback");
        }
        Self {
            store: RwLock::new(store),
            config: RwLock::new(Arc::new(config)),
        }
    }

    pub fn config(&self) -> Arc<SessionConfig> {
        Arc::clone(&read(&self.config))
    }

    /// 判定链全部通过时对请求要素就地替换；返回命中的会话名。
    pub fn apply_if_enabled(
        &self,
        channel: SessionChannel,
        url: &str,
        scope: &ScopeConfig,
        headers: &mut HashMap<String, String>,
        body: &mut Vec<u8>,
    ) -> Option<String> {
        let config = self.config();
        if !config.auto_replace {
            return None;
        }
        let channel_enabled = match channel {
            SessionChannel::Repeater => config.modules.repeater,
            SessionChannel::Intruder => config.modules.intruder,
            SessionChannel::Proxy => config.modules.proxy,
            SessionChannel::Authz => config.modules.authz,
        };
        if !channel_enabled {
            return None;
        }
        if !scope_allows(&config.scope, scope, url) {
            return None;
        }
        let session = config
            .sessions
            .iter()
            .find(|session| session.active && session.enabled)?;
        let applied = replace::apply_session(session, headers, body);
        tracing::debug!(
            session = %session.name,
            applied,
            channel = ?channel,
            "会话自动替换"
        );
        Some(session.name.clone())
    }

    pub fn switch_project(&self, store: Option<SessionStore>) -> Option<String> {
        let (config, warning) = match store.as_ref() {
            Some(store) => store.load(),
            None => (SessionConfig::default(), None),
        };
        *write(&self.store) = store;
        *write(&self.config) = Arc::new(config);
        warning
    }

    /// 从当前存储重载配置快照。
    pub fn reload(&self) -> Option<String> {
        let (config, warning) = read(&self.store).as_ref()?.load();
        *write(&self.config) = Arc::new(config);
        warning
    }

    /// 解析原始请求报文并按五级降级提取候选字段。
    pub fn parse_message(&self, raw: &str) -> Result<ParseOutcome, String> {
        let parsed = parse_raw_http(raw)?;
        Ok(smart_parse(&parsed, &self.config()))
    }

    /// 计算指定会话与报文候选字段的四态差异。
    pub fn diff_message(
        &self,
        session_id: &str,
        raw: &str,
    ) -> Result<(String, Vec<FieldDiff>), String> {
        let parsed = parse_raw_http(raw)?;
        let config = self.config();
        let session = config
            .sessions
            .iter()
            .find(|session| session.id == session_id)
            .ok_or_else(|| "未找到会话".to_string())?;
        let candidates = extract::extract_all(&parsed);
        Ok((
            session.name.clone(),
            super::update::diff(session, &candidates),
        ))
    }

    /// 手动把指定会话应用到 request_data（不经过总开关/通道/作用域/激活判定）。
    pub fn apply_to_request(
        &self,
        session_id: &str,
        request_data: &Value,
    ) -> Result<AppliedRequest, String> {
        let config = self.config();
        let session = config
            .sessions
            .iter()
            .find(|session| session.id == session_id)
            .ok_or_else(|| "未找到会话".to_string())?;
        let mut headers = request_headers(request_data.get("headers"));
        let mut body = request_body(request_data)?;
        let applied = replace::apply_session(session, &mut headers, &mut body);
        let mut updated = request_data.clone();
        updated["headers"] =
            serde_json::to_value(&headers).map_err(|error| format!("序列化请求头失败: {error}"))?;
        if updated.get("body_base64").is_some() {
            updated["body_base64"] = Value::String(STANDARD.encode(&body));
        } else if updated.get("body").is_some() || !body.is_empty() {
            updated["body"] = Value::String(String::from_utf8_lossy(&body).into_owned());
        }
        Ok(AppliedRequest {
            session_name: session.name.clone(),
            applied,
            request: updated,
        })
    }

    /// 导出当前生效配置中的全部会话为参考格式 YAML。
    pub fn export_yaml(&self) -> Result<String, String> {
        import_export::export_yaml(&self.config())
    }

    /// 导出指定子页签（字段定义/会话方案/自定义默认字段）为独立格式 YAML。
    pub fn export_tab_yaml(&self, tab: SessionTab) -> Result<String, String> {
        tab_import_export::export_tab(&self.config(), tab)
    }
}

fn request_headers(value: Option<&Value>) -> HashMap<String, String> {
    let Some(value) = value else {
        return HashMap::new();
    };
    if let Ok(map) = serde_json::from_value::<HashMap<String, String>>(value.clone()) {
        return map;
    }
    if let Some(text) = value.as_str() {
        if let Ok(map) = serde_json::from_str::<HashMap<String, String>>(text) {
            return map;
        }
    }
    HashMap::new()
}

fn request_body(request_data: &Value) -> Result<Vec<u8>, String> {
    match request_data.get("body_base64").and_then(Value::as_str) {
        Some(encoded) => STANDARD
            .decode(encoded)
            .map_err(|error| format!("请求正文 Base64 解码失败: {error}")),
        None => Ok(request_data
            .get("body")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .as_bytes()
            .to_vec()),
    }
}

fn scope_allows(scope: &SessionScope, target: &ScopeConfig, url: &str) -> bool {
    match scope.mode {
        SessionScopeMode::None => true,
        SessionScopeMode::TargetScope => crate::scope::is_in_scope(target, url).unwrap_or(false),
        SessionScopeMode::Custom => scope
            .custom_prefixes
            .iter()
            .any(|prefix| prefix_matches(url, prefix)),
    }
}

fn prefix_matches(url: &str, prefix: &str) -> bool {
    let prefix = prefix.trim().trim_end_matches('/');
    if prefix.is_empty() {
        return false;
    }
    let Some(rest) = url.strip_prefix(prefix) else {
        return false;
    };
    rest.is_empty() || rest.starts_with('/') || rest.starts_with('?') || rest.starts_with('#')
}

fn read<T>(lock: &RwLock<T>) -> std::sync::RwLockReadGuard<'_, T> {
    lock.read().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn write<T>(lock: &RwLock<T>) -> std::sync::RwLockWriteGuard<'_, T> {
    lock.write()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

#[cfg(test)]
#[path = "service_tests.rs"]
mod tests;

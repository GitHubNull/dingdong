//! 自动化测试：代理响应落库后对 Scope 内请求自动建目标并运行（对标 repeaterManger AutoTestEngine）。
//! 门控链：总开关 → 启用会话存在 → Scope（自定义条目 OR 目标域开关）→ 去重（运行时集合）。

use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, RwLock};

use super::api_rule::ApiRule;
use super::dedup::DedupConfig;
use super::scope::AuthzScopeEntry;
use super::{AuthzService, AuthzStartParams};

/// 请求部件快照（自动测试建目标用）。
pub(crate) struct RequestParts {
    pub method: String,
    pub url: String,
    pub headers: String,
    pub body: Vec<u8>,
    pub content_type: Option<String>,
}

/// 自动测试共享态：代理捕获线程只做同步快检，命中后 spawn 异步执行。
pub(crate) struct AutoShared {
    /// 总开关缓存（authz_config.auto_test_enabled 的内存镜像）
    pub enabled: AtomicBool,
    /// 叠加目标域开关缓存
    pub use_target_scope: AtomicBool,
    /// Scope 条目快照
    pub entries: RwLock<Vec<AuthzScopeEntry>>,
    /// 去重配置快照
    pub dedup_configs: RwLock<Vec<DedupConfig>>,
    /// API 规则快照（去重策略 API 用）
    pub api_rules: RwLock<Vec<ApiRule>>,
    /// 运行时去重集（已处理 API 键）
    pub processed: RwLock<HashSet<String>>,
}

impl AutoShared {
    pub fn new() -> Self {
        Self {
            enabled: AtomicBool::new(false),
            use_target_scope: AtomicBool::new(false),
            entries: RwLock::new(Vec::new()),
            dedup_configs: RwLock::new(Vec::new()),
            api_rules: RwLock::new(Vec::new()),
            processed: RwLock::new(HashSet::new()),
        }
    }

    pub fn is_enabled(&self) -> bool {
        self.enabled.load(Ordering::Relaxed)
    }

    pub fn processed_count(&self) -> usize {
        self.processed
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .len()
    }

    pub fn clear_processed(&self) {
        self.processed
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clear();
    }

    /// 运行时增量去重：键已存在返回 true（应跳过）。
    pub fn check_and_add(&self, key: &str) -> bool {
        !self
            .processed
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .insert(key.to_string())
    }
}

/// 代理捕获钩子入口：响应成功落库后调用。
/// 快检（开关/会话/Scope/去重）同步完成，命中后 spawn 异步执行，不阻塞代理链路。
#[allow(clippy::too_many_arguments)]
pub fn on_proxied_response(
    service: &Arc<AuthzService>,
    request_id: i64,
    url: &str,
    note: Option<&str>,
    status_code: i64,
    response_headers: &std::collections::HashMap<String, String>,
    response_body: &[u8],
) {
    let auto = &service.auto;
    if !auto.is_enabled() {
        return;
    }
    // Mock 命中的请求（合成响应）不参与自动测试：重放会打到真实上游，基线失真
    if note.is_some_and(|note| note.starts_with("[Mock]")) {
        return;
    }
    if !has_enabled_sessions(service) {
        return;
    }
    if !url_in_scope(service, url) {
        return;
    }
    let dedup_configs = auto
        .dedup_configs
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .clone();
    let api_rules = auto
        .api_rules
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .clone();
    let service = Arc::clone(service);
    let url = url.to_string();
    let response_headers_text = headers_to_text(response_headers);
    let response_body = response_body.to_vec();
    tokio::spawn(async move {
        if let Err(error) = run_auto(
            &service,
            request_id,
            &url,
            status_code,
            &response_headers_text,
            &response_body,
            &dedup_configs,
            &api_rules,
        )
        .await
        {
            tracing::debug!(%error, request_id, "自动越权测试跳过");
        }
    });
}

/// 是否存在启用会话（自动测试前置条件，对标参考 hasEnabledSessions）。
fn has_enabled_sessions(service: &AuthzService) -> bool {
    service
        .session_config()
        .sessions
        .iter()
        .any(|session| session.enabled)
}

/// Scope 判定：目标域开关（叠加叮咚 scope）OR 任一启用自定义条目。
fn url_in_scope(service: &AuthzService, url: &str) -> bool {
    let auto = &service.auto;
    if auto.use_target_scope.load(Ordering::Relaxed)
        && crate::scope::is_in_scope(&service.scope_snapshot(), url).unwrap_or(false)
    {
        return true;
    }
    let entries = auto
        .entries
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    super::scope::any_entry_matches(&entries, url)
}

/// 异步执行：去重 → 取请求详情建目标（基线=捕获响应）→ 启动 auto 运行。
#[allow(clippy::too_many_arguments)]
async fn run_auto(
    service: &Arc<AuthzService>,
    request_id: i64,
    url: &str,
    status_code: i64,
    response_headers: &str,
    response_body: &[u8],
    dedup_configs: &[DedupConfig],
    api_rules: &[ApiRule],
) -> Result<(), String> {
    let request = service
        .request_detail(request_id)
        .await?
        .ok_or_else(|| "请求已不存在".to_string())?;
    let dedup_input = super::dedup::DedupInput {
        url,
        headers: &request.headers,
        body: &request.body,
        content_type: request.content_type.as_deref(),
    };
    let (key, _) = super::dedup::compute_key(dedup_configs, &dedup_input, api_rules);
    if service.auto.check_and_add(&key) {
        return Ok(());
    }
    let session_ids: Vec<String> = service
        .session_config()
        .sessions
        .iter()
        .filter(|session| session.enabled)
        .map(|session| session.id.clone())
        .collect();
    if session_ids.is_empty() {
        return Ok(());
    }
    use base64::Engine;
    let target_id = service
        .save_target(super::AuthzTargetInput {
            id: 0,
            name: String::new(),
            method: request.method.clone(),
            url: request.url.clone(),
            headers: request.headers.clone(),
            body_base64: base64::engine::general_purpose::STANDARD.encode(&request.body),
            content_type: request.content_type.clone(),
            baseline_status: Some(status_code),
            baseline_headers: Some(response_headers.to_string()),
            baseline_body_base64: Some(
                base64::engine::general_purpose::STANDARD.encode(response_body),
            ),
        })
        .await?;
    service.emit_targets_changed();
    service
        .start_run(AuthzStartParams {
            target_id,
            mode: "auto".to_string(),
            session_ids,
            baseline_session_id: None,
            include_anonymous: false,
            payload: None,
            threshold: None,
            rule_id: None,
        })
        .await?;
    Ok(())
}

fn headers_to_text(headers: &std::collections::HashMap<String, String>) -> String {
    let mut lines: Vec<String> = headers
        .iter()
        .map(|(name, value)| format!("{name}: {value}"))
        .collect();
    lines.sort();
    lines.join("\n")
}

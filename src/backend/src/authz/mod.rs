//! 权限测试（Authz）：对标 repeaterManger 越权测试子系统。
//! 多角色横向对比 / 垂直越权检测 / ID 参数批量替换三种模式，
//! 执行复用 replay 内核，配置与结果持久化到 SQLite。

pub(crate) mod api_extract;
pub(crate) mod api_rule;
mod apply;
pub(crate) mod auto;
pub(crate) mod batch;
mod combo;
pub(crate) mod config;
pub(crate) mod curl;
pub(crate) mod dedup;
mod dto;
mod engine;
mod engine_support;
mod judgment;
mod judgment_conditions;
pub(crate) mod model;
mod noise_filter;
pub(crate) mod payload;
pub(crate) mod report;
mod report_html;
mod report_markdown;
pub(crate) mod rule_model;
pub(crate) mod scope;
mod service_ext;
mod similarity;
pub(crate) mod yaml_io;
pub(crate) mod yaml_service;

#[cfg(test)]
#[path = "apply_tests.rs"]
mod apply_tests;
#[cfg(test)]
#[path = "auto_tests.rs"]
mod auto_tests;
#[cfg(test)]
#[path = "dedup_tests.rs"]
mod dedup_tests;
#[cfg(test)]
#[path = "judgment_conditions_tests.rs"]
mod judgment_conditions_tests;
#[cfg(test)]
#[path = "judgment_tests.rs"]
mod judgment_tests;
#[cfg(test)]
#[path = "payload_tests.rs"]
mod payload_tests;
#[cfg(test)]
#[path = "report_tests.rs"]
mod report_tests;
#[cfg(test)]
#[path = "similarity_tests.rs"]
mod similarity_tests;

pub(crate) use apply::apply_for_authz;
pub use config::{AuthzConfig, AuthzTestInfo};
pub use dto::AuthzTargetDto;
pub(crate) use dto::{
    AuthzResultDetailDto, AuthzResultListItemDto, AuthzResultRowDto, AuthzRunDto,
    AuthzTargetDetailDto,
};
pub(crate) use engine::start_run_task;
pub use rule_model::JudgmentRule;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, RwLock};

use serde::Deserialize;

use crate::db::Db;
use crate::events::EventSink;
use crate::replay::ReplayService;
use crate::scope::ScopeStore;
use crate::session::SessionService;

/// 权限测试服务：CRUD + 运行编排 + 取消令牌表 + 自动化测试共享态。
pub struct AuthzService {
    db: Db,
    replay: Arc<ReplayService>,
    session: Arc<SessionService>,
    scope: Arc<ScopeStore>,
    emit: EventSink,
    /// 用户级配置目录（全局 YAML：api-extraction-rules/authz-rules/authz-dedup）
    user_config_dir: PathBuf,
    cancel_flags: Arc<RwLock<HashMap<i64, Arc<AtomicBool>>>>,
    /// 自动化测试共享态（启用标志缓存 + 运行时去重集 + 配置快照缓存）
    pub(crate) auto: Arc<auto::AutoShared>,
}

/// 目标输入（IPC upsert）。
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzTargetInput {
    #[serde(default)]
    pub id: i64,
    #[serde(default)]
    pub name: String,
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub headers: String,
    #[serde(default)]
    pub body_base64: String,
    #[serde(default)]
    pub content_type: Option<String>,
    #[serde(default)]
    pub baseline_status: Option<i64>,
    #[serde(default)]
    pub baseline_headers: Option<String>,
    #[serde(default)]
    pub baseline_body_base64: Option<String>,
}

/// ID 载荷规范。
#[derive(Debug, Clone, Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IdPayloadSpec {
    pub location: String,
    pub key: String,
    #[serde(default)]
    pub values: Vec<String>,
}

/// 启动运行参数。
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzStartParams {
    pub target_id: i64,
    pub mode: String,
    #[serde(default)]
    pub session_ids: Vec<String>,
    #[serde(default)]
    pub baseline_session_id: Option<String>,
    #[serde(default)]
    pub include_anonymous: bool,
    #[serde(default)]
    pub payload: Option<IdPayloadSpec>,
    #[serde(default)]
    pub threshold: Option<f64>,
    #[serde(default)]
    pub rule_id: Option<i64>,
}

impl AuthzService {
    pub fn new(
        db: Db,
        replay: Arc<ReplayService>,
        session: Arc<SessionService>,
        scope: Arc<ScopeStore>,
        emit: EventSink,
        user_config_dir: PathBuf,
    ) -> Self {
        Self {
            db,
            replay,
            session,
            scope,
            emit,
            user_config_dir,
            cancel_flags: Arc::new(RwLock::new(HashMap::new())),
            auto: Arc::new(auto::AutoShared::new()),
        }
    }

    pub async fn list_targets(&self) -> Result<Vec<dto::AuthzTargetDto>, String> {
        let targets = self.db.authz_list_targets().await?;
        Ok(targets.iter().map(dto::AuthzTargetDto::from).collect())
    }

    /// 保存目标：同时计算 API 标识与去重键（跟随当前规则/配置快照）。
    pub async fn save_target(&self, input: AuthzTargetInput) -> Result<i64, String> {
        if input.url.trim().is_empty() {
            return Err("目标 URL 不能为空".to_string());
        }
        use base64::engine::general_purpose::STANDARD;
        use base64::Engine;
        let body = if input.body_base64.is_empty() {
            Vec::new()
        } else {
            STANDARD
                .decode(&input.body_base64)
                .map_err(|error| format!("目标请求 body_base64 无效: {error}"))?
        };
        let baseline_body = match &input.baseline_body_base64 {
            Some(encoded) => Some(
                STANDARD
                    .decode(encoded)
                    .map_err(|error| format!("基准响应 body_base64 无效: {error}"))?,
            ),
            None => None,
        };
        let api_rules = self.all_api_rules().await?;
        let dedup_configs = self.all_dedup_configs().await?;
        let extract_input = api_extract::ExtractInput::from_url_parts(
            &input.url,
            &input.headers,
            &body,
            input.content_type.as_deref(),
        );
        let api = api_extract::extract_api(&extract_input, &api_rules);
        let (dedup_key, _) = dedup::compute_key(
            &dedup_configs,
            &dedup::DedupInput {
                url: &input.url,
                headers: &input.headers,
                body: &body,
                content_type: input.content_type.as_deref(),
            },
            &api_rules,
        );
        let target = model::AuthzTarget {
            id: input.id,
            project_id: 1,
            name: input.name,
            method: input.method,
            url: input.url,
            headers: input.headers,
            body,
            content_type: input.content_type,
            baseline_status: input.baseline_status,
            baseline_headers: input.baseline_headers,
            baseline_body,
            api,
            dedup_key,
            ..Default::default()
        };
        self.db.authz_save_target(target).await
    }

    pub async fn delete_target(&self, id: i64) -> Result<(), String> {
        self.db.authz_delete_target(id).await
    }

    /// 目标详情：含原始请求报文与基线响应（编辑器加载用）。
    pub async fn get_target(&self, id: i64) -> Result<Option<dto::AuthzTargetDetailDto>, String> {
        use base64::engine::general_purpose::STANDARD;
        use base64::Engine;
        let Some(target) = self.db.authz_get_target(id).await? else {
            return Ok(None);
        };
        Ok(Some(dto::AuthzTargetDetailDto {
            target: dto::AuthzTargetDto::from(&target),
            headers: target.headers.clone(),
            body_base64: STANDARD.encode(&target.body),
            baseline_headers: target.baseline_headers.clone(),
            baseline_body_base64: target.baseline_body.as_ref().map(|b| STANDARD.encode(b)),
        }))
    }

    /// 跨运行扁平结果列表（越权记录表）。
    pub async fn list_all_results(
        &self,
        target_id: Option<i64>,
        limit: i64,
    ) -> Result<Vec<dto::AuthzResultListItemDto>, String> {
        let rows = self.db.authz_list_all_results(target_id, limit).await?;
        Ok(rows.iter().map(dto::AuthzResultListItemDto::from).collect())
    }

    /// 清空全部运行与结果（越权记录表「清空」）。
    pub async fn clear_runs(&self) -> Result<(), String> {
        self.db.authz_clear_runs().await
    }

    pub async fn list_rules(&self) -> Result<Vec<JudgmentRule>, String> {
        self.db.authz_list_rules().await
    }

    /// 保存规则组；persistent 变更后同步用户级全局 YAML。
    pub async fn save_rule(&self, rule: JudgmentRule) -> Result<i64, String> {
        if rule.name.trim().is_empty() {
            return Err("规则名称不能为空".to_string());
        }
        let id = self.db.authz_save_rule(rule).await?;
        self.sync_persistent_rules_to_yaml().await?;
        Ok(id)
    }

    pub async fn delete_rule(&self, id: i64) -> Result<(), String> {
        self.db.authz_delete_rule(id).await?;
        self.sync_persistent_rules_to_yaml().await?;
        Ok(())
    }

    pub async fn get_config(&self) -> Result<AuthzConfig, String> {
        self.db.authz_get_config().await
    }

    /// 整份保存配置（阈值 + 重放参数 + 自动化开关），校验后落库并刷新自动测试缓存。
    pub async fn save_config(&self, config: AuthzConfig) -> Result<(), String> {
        config.validate()?;
        self.db.authz_save_config(config.clone()).await?;
        self.refresh_auto_cache().await;
        Ok(())
    }

    pub async fn list_runs(&self, limit: i64) -> Result<Vec<dto::AuthzRunDto>, String> {
        let runs = self.db.authz_list_runs(limit).await?;
        Ok(runs.iter().map(dto::AuthzRunDto::from).collect())
    }

    pub async fn list_results(&self, run_id: i64) -> Result<Vec<dto::AuthzResultRowDto>, String> {
        let results = self.db.authz_list_results(run_id).await?;
        Ok(results.iter().map(dto::AuthzResultRowDto::from).collect())
    }

    pub async fn get_result_detail(
        &self,
        id: i64,
    ) -> Result<Option<dto::AuthzResultDetailDto>, String> {
        use base64::engine::general_purpose::STANDARD;
        use base64::Engine;
        let Some(result) = self.db.authz_get_result_detail(id).await? else {
            return Ok(None);
        };
        let (method, url) = self
            .db
            .authz_result_target_info(id)
            .await?
            .unwrap_or_default();
        Ok(Some(dto::AuthzResultDetailDto {
            row: dto::AuthzResultRowDto::from(&result),
            method,
            url,
            request_headers: result.request_headers.clone(),
            request_body_base64: STANDARD.encode(&result.request_body),
            response_headers: result.response_headers.clone(),
            response_body_base64: STANDARD.encode(&result.response_body),
            body_truncated: result.body_truncated,
            created_at: result.created_at.clone(),
        }))
    }

    pub async fn delete_run(&self, id: i64) -> Result<(), String> {
        self.db.authz_delete_run(id).await
    }

    /// 启动一次运行：写 run 记录后 spawn 后台任务。
    pub async fn start_run(&self, params: AuthzStartParams) -> Result<i64, String> {
        let run_id = start_run_task(self.clone_inner(), params).await?;
        Ok(run_id)
    }

    /// 取消运行：置位取消令牌，执行循环在下一组合前响应并收尾
    /// （运行状态更新与 authz:finished 事件由引擎负责，携带真实计数）。
    pub async fn cancel_run(&self, run_id: i64) -> Result<(), String> {
        let flag = self
            .cancel_flags
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .get(&run_id)
            .cloned();
        match flag {
            Some(flag) => {
                flag.store(true, Ordering::Relaxed);
                Ok(())
            }
            None => Err("运行不存在或已结束".to_string()),
        }
    }

    pub(crate) fn clone_inner(&self) -> AuthzInner {
        AuthzInner {
            db: self.db.clone(),
            replay: Arc::clone(&self.replay),
            session: Arc::clone(&self.session),
            emit: self.emit.clone(),
            cancel_flags: Arc::clone(&self.cancel_flags),
        }
    }
}

/// 引擎可克隆的内部句柄（与 AuthzService 共享底层资源）。
#[derive(Clone)]
pub(crate) struct AuthzInner {
    pub db: Db,
    pub replay: Arc<ReplayService>,
    pub session: Arc<SessionService>,
    pub emit: EventSink,
    pub cancel_flags: Arc<RwLock<HashMap<i64, Arc<AtomicBool>>>>,
}

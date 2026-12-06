//! AuthzService 扩展：Scope / 去重 / API 规则 / 测试信息 CRUD 与全局 YAML 同步、
//! 自动化测试缓存、工程切换合并。与 mod.rs 主 impl 分离以满足行数门禁。

use std::sync::atomic::Ordering;
use std::sync::Arc;

use super::api_rule::{merge_rules, ApiRule};
use super::config::AuthzTestInfo;
use super::dedup::DedupConfig;
use super::scope::AuthzScopeEntry;
use super::{api_extract, AuthzService};

/// 全局 YAML 文件名（用户级 config/ 下，与参考全局文件同名语义）。
pub(crate) const GLOBAL_API_RULES_FILE: &str = "api-extraction-rules.yaml";
pub(crate) const GLOBAL_DEDUP_FILE: &str = "authz-dedup.yaml";
pub(crate) const GLOBAL_RULES_FILE: &str = "authz-rules.yaml";

impl AuthzService {
    pub(crate) fn session_config(&self) -> Arc<crate::session::SessionConfig> {
        self.session.config()
    }

    pub(crate) fn scope_snapshot(&self) -> crate::scope::ScopeConfig {
        self.scope.snapshot()
    }

    pub(crate) fn emit_targets_changed(&self) {
        (self.emit)(crate::events::AUTHZ_TARGETS_CHANGED, serde_json::json!({}));
    }

    /// 请求详情（method/url/headers 文本/body 字节/content_type）。
    pub(crate) async fn request_detail(
        &self,
        id: i64,
    ) -> Result<Option<super::auto::RequestParts>, String> {
        let Some(detail) = self.db.get_request(id).await? else {
            return Ok(None);
        };
        let request = detail.request;
        let body = decode_body(&request.body);
        let mut lines: Vec<String> = request
            .headers
            .iter()
            .map(|(name, value)| format!("{name}: {value}"))
            .collect();
        lines.sort();
        Ok(Some(super::auto::RequestParts {
            method: request.method,
            url: request.url,
            headers: lines.join("\n"),
            body,
            content_type: Some(request.content_type).filter(|value| !value.is_empty()),
        }))
    }

    // ---------- 合并视图 ----------

    /// 全部 API 规则（工程 DB + 全局 YAML，按 source|method|expression 去重）。
    pub(crate) async fn all_api_rules(&self) -> Result<Vec<ApiRule>, String> {
        let project = self.db.authz_list_api_rules().await?;
        Ok(merge_rules(project, self.load_global_api_rules()))
    }

    /// 全部去重配置（工程 DB + 全局 YAML）。
    pub(crate) async fn all_dedup_configs(&self) -> Result<Vec<DedupConfig>, String> {
        let mut all = self.db.authz_list_dedup_configs().await?;
        all.extend(self.load_global_dedup());
        Ok(all)
    }

    // ---------- Scope ----------

    pub async fn list_scope_entries(&self) -> Result<Vec<AuthzScopeEntry>, String> {
        self.db.authz_list_scope_entries().await
    }

    pub async fn save_scope_entry(&self, entry: AuthzScopeEntry) -> Result<i64, String> {
        if entry.url_pattern.trim().is_empty() {
            return Err("URL 模式不能为空".to_string());
        }
        let id = self.db.authz_save_scope_entry(entry).await?;
        self.refresh_auto_cache().await;
        Ok(id)
    }

    pub async fn delete_scope_entry(&self, id: i64) -> Result<(), String> {
        self.db.authz_delete_scope_entry(id).await?;
        self.refresh_auto_cache().await;
        Ok(())
    }

    // ---------- 去重配置 ----------

    pub async fn list_dedup_configs(&self) -> Result<Vec<DedupConfig>, String> {
        self.all_dedup_configs().await
    }

    /// 保存去重配置：global 写用户级 YAML（id<0 为 YAML 内索引）；project 写工程 DB。
    pub async fn save_dedup_config(&self, config: DedupConfig) -> Result<i64, String> {
        config.validate()?;
        if config.storage == "global" {
            let mut globals = self.load_global_dedup();
            if config.id < 0 {
                let index = (-config.id - 1) as usize;
                if index < globals.len() {
                    globals[index] = DedupConfig { id: 0, ..config };
                }
            } else {
                globals.push(DedupConfig { id: 0, ..config });
            }
            self.save_global_dedup(&globals)?;
        } else {
            self.db.authz_save_dedup_config(config).await?;
        }
        self.refresh_auto_cache().await;
        Ok(0)
    }

    pub async fn delete_dedup_config(&self, id: i64) -> Result<(), String> {
        if id < 0 {
            let mut globals = self.load_global_dedup();
            let index = (-id - 1) as usize;
            if index < globals.len() {
                globals.remove(index);
            }
            self.save_global_dedup(&globals)?;
        } else {
            self.db.authz_delete_dedup_config(id).await?;
        }
        self.refresh_auto_cache().await;
        Ok(())
    }

    // ---------- API 提取规则 ----------

    pub async fn list_api_rules(&self) -> Result<Vec<ApiRule>, String> {
        self.all_api_rules().await
    }

    /// 保存 API 规则：global 写用户级 YAML；否则写工程 DB。
    pub async fn save_api_rule(&self, rule: ApiRule) -> Result<i64, String> {
        rule.validate()?;
        if rule.global {
            let mut globals = self.load_global_api_rules();
            if rule.id < 0 {
                let index = (-rule.id - 1) as usize;
                if index < globals.len() {
                    globals[index] = ApiRule { id: 0, ..rule };
                }
            } else if rule.id > 0 {
                // 工程规则转为全局：删工程行、追加 YAML
                self.db.authz_delete_api_rule(rule.id).await?;
                globals.push(ApiRule { id: 0, ..rule });
            } else {
                globals.push(ApiRule { id: 0, ..rule });
            }
            self.save_global_api_rules(&globals)?;
        } else if rule.id < 0 {
            // 全局规则转为工程：从 YAML 移除、写工程 DB
            let mut globals = self.load_global_api_rules();
            let index = (-rule.id - 1) as usize;
            if index < globals.len() {
                globals.remove(index);
            }
            self.save_global_api_rules(&globals)?;
            self.db
                .authz_save_api_rule(ApiRule { id: 0, ..rule })
                .await?;
        } else {
            self.db.authz_save_api_rule(rule).await?;
        }
        self.refresh_auto_cache().await;
        Ok(0)
    }

    pub async fn delete_api_rule(&self, id: i64) -> Result<(), String> {
        if id < 0 {
            let mut globals = self.load_global_api_rules();
            let index = (-id - 1) as usize;
            if index < globals.len() {
                globals.remove(index);
            }
            self.save_global_api_rules(&globals)?;
        } else {
            self.db.authz_delete_api_rule(id).await?;
        }
        self.refresh_auto_cache().await;
        Ok(())
    }

    /// 规则测试：对给定样本执行单条规则提取。
    pub fn test_api_rule(
        &self,
        rule: &ApiRule,
        path: &str,
        query: &str,
        headers: &str,
        body: &str,
        content_type: &str,
    ) -> Result<String, String> {
        let input = api_extract::ExtractInput {
            path: path.to_string(),
            query: query.to_string(),
            headers: headers.lines().map(str::to_string).collect(),
            body: body.as_bytes(),
            content_type: if content_type.is_empty() {
                None
            } else {
                Some(content_type)
            },
        };
        Ok(api_extract::apply_rule(rule, &input).unwrap_or_default())
    }

    /// 重新提取：用当前规则重算全部目标的 API 标识。
    pub async fn reextract_targets(&self) -> Result<i64, String> {
        let rules = self.all_api_rules().await?;
        let targets = self.db.authz_list_targets().await?;
        let mut updated = 0i64;
        for target in &targets {
            let input = api_extract::ExtractInput::from_url_parts(
                &target.url,
                &target.headers,
                &target.body,
                target.content_type.as_deref(),
            );
            let api = api_extract::extract_api(&input, &rules);
            if api != target.api {
                self.db.authz_update_target_api(target.id, api).await?;
                updated += 1;
            }
        }
        Ok(updated)
    }

    // ---------- 测试信息 ----------

    pub async fn get_test_info(&self) -> Result<AuthzTestInfo, String> {
        self.db.authz_get_test_info().await
    }

    pub async fn save_test_info(&self, info: AuthzTestInfo) -> Result<(), String> {
        self.db.authz_save_test_info(info).await
    }

    pub async fn clear_test_info(&self) -> Result<(), String> {
        self.db.authz_delete_test_info().await
    }

    // ---------- 自动化测试 ----------

    /// 刷新自动测试缓存（配置/Scope/去重/API 规则变更与工程切换后调用）。
    pub async fn refresh_auto_cache(&self) {
        if let Ok(config) = self.db.authz_get_config().await {
            self.auto
                .enabled
                .store(config.auto_test_enabled, Ordering::Relaxed);
            self.auto
                .use_target_scope
                .store(config.use_target_scope, Ordering::Relaxed);
        }
        if let Ok(entries) = self.db.authz_list_scope_entries().await {
            *self
                .auto
                .entries
                .write()
                .unwrap_or_else(|poisoned| poisoned.into_inner()) = entries;
        }
        if let Ok(configs) = self.all_dedup_configs().await {
            *self
                .auto
                .dedup_configs
                .write()
                .unwrap_or_else(|poisoned| poisoned.into_inner()) = configs;
        }
        if let Ok(rules) = self.all_api_rules().await {
            *self
                .auto
                .api_rules
                .write()
                .unwrap_or_else(|poisoned| poisoned.into_inner()) = rules;
        }
    }

    /// 自动测试状态（Scope 页状态行）。
    pub fn auto_state(&self) -> (bool, usize) {
        (self.auto.is_enabled(), self.auto.processed_count())
    }

    // ---------- 报告/批量的 DB 直通 ----------

    pub(crate) async fn db_targets(&self) -> Result<Vec<super::model::AuthzTarget>, String> {
        self.db.authz_list_targets().await
    }

    pub(crate) async fn db_get_target(
        &self,
        id: i64,
    ) -> Result<Option<super::model::AuthzTarget>, String> {
        self.db.authz_get_target(id).await
    }

    pub(crate) async fn db_runs(&self, limit: i64) -> Result<Vec<super::model::AuthzRun>, String> {
        self.db.authz_list_runs(limit).await
    }

    pub(crate) async fn db_results(
        &self,
        run_id: i64,
    ) -> Result<Vec<super::model::AuthzResult>, String> {
        self.db.authz_list_results(run_id).await
    }

    /// 清除运行时去重记录。
    pub fn clear_dedup_keys(&self) {
        self.auto.clear_processed();
    }

    /// 工程切换：把全局 YAML（规则组/去重/API 规则）合并进工程 DB 并刷新缓存。
    pub async fn on_project_switched(&self) {
        self.merge_global_rules_into_project().await;
        self.refresh_auto_cache().await;
    }
}

fn decode_body(encoded: &str) -> Vec<u8> {
    use base64::Engine;
    base64::engine::general_purpose::STANDARD
        .decode(encoded)
        .unwrap_or_default()
}

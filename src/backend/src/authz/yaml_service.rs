//! YAML 导入导出的服务层逻辑：合并/替换语义对标 repeaterManger。
//! 规则组：合并按条件全等去重；去重配置：合并不去重直接追加；API 规则：合并按
//! source|method|expression 去重追加为工程规则，替换清空两层后全部导入为全局。

use serde::Serialize;

use super::api_rule::ApiRule;
use super::dedup::DedupConfig;
use super::service_ext::{GLOBAL_API_RULES_FILE, GLOBAL_DEDUP_FILE, GLOBAL_RULES_FILE};
use super::{yaml_io, AuthzService};
use crate::utils::config_io::write_yaml_atomic;

/// 导入结果。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzImportResult {
    pub imported: i64,
    pub skipped: i64,
}

/// 导入模式：merge=合并，replace=替换。
fn parse_mode(mode: &str) -> Result<bool, String> {
    match mode {
        "merge" => Ok(false),
        "replace" => Ok(true),
        other => Err(format!("未知导入模式: {other}")),
    }
}

impl AuthzService {
    /// 导出全部判决规则组（工程 DB 中 persistent 与非 persistent 均导出，global 键=persistent）。
    pub async fn export_rules_yaml(&self) -> Result<String, String> {
        let rules = self.db.authz_list_rules().await?;
        yaml_io::export_rules(&rules)
    }

    /// 导入判决规则组 YAML。替换模式先清空工程规则；合并模式按条件全等去重。
    pub async fn import_rules_yaml(
        &self,
        yaml: &str,
        mode: &str,
    ) -> Result<AuthzImportResult, String> {
        let replace = parse_mode(mode)?;
        let parsed = yaml_io::parse_rules(yaml)?;
        if replace {
            let existing = self.db.authz_list_rules().await?;
            for rule in existing {
                self.db.authz_delete_rule(rule.id).await?;
            }
        }
        let existing_keys: std::collections::HashSet<String> = if replace {
            std::collections::HashSet::new()
        } else {
            self.db
                .authz_list_rules()
                .await?
                .iter()
                .map(yaml_io::rule_conditions_key)
                .collect()
        };
        let mut imported = 0i64;
        let mut skipped = 0i64;
        for rule in parsed {
            if !replace && existing_keys.contains(&yaml_io::rule_conditions_key(&rule)) {
                skipped += 1;
                continue;
            }
            self.db.authz_save_rule(rule).await?;
            imported += 1;
        }
        self.sync_persistent_rules_to_yaml().await?;
        self.refresh_auto_cache().await;
        Ok(AuthzImportResult { imported, skipped })
    }

    /// 把工程库中 persistent 的规则组重写进用户级全局 YAML。
    pub(crate) async fn sync_persistent_rules_to_yaml(&self) -> Result<(), String> {
        let rules = self.db.authz_list_rules().await?;
        let persistent: Vec<_> = rules.into_iter().filter(|rule| rule.persistent).collect();
        self.save_global_rules(&persistent)
    }

    /// 导出去重配置（工程 + 全局）。
    pub async fn export_dedup_yaml(&self) -> Result<String, String> {
        let configs = self.all_dedup_configs().await?;
        yaml_io::export_dedup(&configs)
    }

    /// 导入去重配置 YAML：合并不去重直接追加；替换清空工程表与全局 YAML 后导入。
    pub async fn import_dedup_yaml(
        &self,
        yaml: &str,
        mode: &str,
    ) -> Result<AuthzImportResult, String> {
        let replace = parse_mode(mode)?;
        let parsed = yaml_io::parse_dedup(yaml)?;
        if replace {
            self.db.authz_clear_dedup_configs().await?;
            self.save_global_dedup(&[])?;
        }
        let mut imported = 0i64;
        for config in parsed {
            let config = super::dedup::DedupConfig { id: 0, ..config };
            if config.storage == "global" {
                let mut globals = self.load_global_dedup();
                globals.push(config);
                self.save_global_dedup(&globals)?;
            } else {
                self.db.authz_save_dedup_config(config).await?;
            }
            imported += 1;
        }
        self.refresh_auto_cache().await;
        Ok(AuthzImportResult {
            imported,
            skipped: 0,
        })
    }

    /// 导出 API 规则（工程 + 全局合并视图）。
    pub async fn export_api_rules_yaml(&self) -> Result<String, String> {
        let rules = self.all_api_rules().await?;
        yaml_io::export_api_rules(&rules)
    }

    /// 导出 Scope 条目（工程 DB 全量）。
    pub async fn export_scope_yaml(&self) -> Result<String, String> {
        let entries = self.db.authz_list_scope_entries().await?;
        yaml_io::export_scope(&entries)
    }

    /// 导入 Scope 条目 YAML：合并按 url_pattern 去重跳过；替换清空后导入。
    pub async fn import_scope_yaml(
        &self,
        yaml: &str,
        mode: &str,
    ) -> Result<AuthzImportResult, String> {
        let replace = parse_mode(mode)?;
        let parsed = yaml_io::parse_scope(yaml)?;
        if replace {
            for entry in self.db.authz_list_scope_entries().await? {
                self.db.authz_delete_scope_entry(entry.id).await?;
            }
        }
        let existing: std::collections::HashSet<String> = if replace {
            std::collections::HashSet::new()
        } else {
            self.db
                .authz_list_scope_entries()
                .await?
                .iter()
                .map(|entry| entry.url_pattern.clone())
                .collect()
        };
        let mut imported = 0i64;
        let mut skipped = 0i64;
        for entry in parsed {
            if !replace && existing.contains(&entry.url_pattern) {
                skipped += 1;
                continue;
            }
            self.db.authz_save_scope_entry(entry).await?;
            imported += 1;
        }
        self.refresh_auto_cache().await;
        Ok(AuthzImportResult { imported, skipped })
    }

    /// 导入 API 规则 YAML：合并按去重键追加为工程规则；替换清空两层后全部导入为全局。
    pub async fn import_api_rules_yaml(
        &self,
        yaml: &str,
        mode: &str,
    ) -> Result<AuthzImportResult, String> {
        let replace = parse_mode(mode)?;
        let parsed = yaml_io::parse_api_rules(yaml)?;
        let mut imported = 0i64;
        let mut skipped = 0i64;
        if replace {
            self.db.authz_clear_api_rules().await?;
            let mut globals = Vec::new();
            for rule in parsed {
                globals.push(super::api_rule::ApiRule {
                    global: true,
                    ..rule
                });
                imported += 1;
            }
            self.save_global_api_rules(&globals)?;
        } else {
            let existing_keys: std::collections::HashSet<String> = self
                .all_api_rules()
                .await?
                .iter()
                .map(|rule| rule.dedup_key())
                .collect();
            for rule in parsed {
                if existing_keys.contains(&rule.dedup_key()) {
                    skipped += 1;
                    continue;
                }
                self.db.authz_save_api_rule(rule).await?;
                imported += 1;
            }
        }
        self.refresh_auto_cache().await;
        Ok(AuthzImportResult { imported, skipped })
    }
}

/// 全局 YAML 读写与合并（用户级 config/ 下的三个文件）。
impl AuthzService {
    // ---------- 全局 YAML 读写 ----------

    pub(crate) fn load_global_api_rules(&self) -> Vec<ApiRule> {
        let path = self.user_config_dir.join(GLOBAL_API_RULES_FILE);
        let yaml = match std::fs::read_to_string(&path) {
            Ok(content) => content,
            Err(_) => return Vec::new(),
        };
        let mut rules = yaml_io::parse_api_rules(&yaml).unwrap_or_default();
        for (index, rule) in rules.iter_mut().enumerate() {
            rule.id = -(index as i64) - 1;
            rule.global = true;
        }
        rules
    }

    pub(crate) fn save_global_api_rules(&self, rules: &[ApiRule]) -> Result<(), String> {
        let yaml = yaml_io::export_api_rules(rules)?;
        write_yaml_atomic(&self.user_config_dir.join(GLOBAL_API_RULES_FILE), &yaml)
    }

    pub(crate) fn load_global_dedup(&self) -> Vec<DedupConfig> {
        let path = self.user_config_dir.join(GLOBAL_DEDUP_FILE);
        let yaml = match std::fs::read_to_string(&path) {
            Ok(content) => content,
            Err(_) => return Vec::new(),
        };
        let mut configs = yaml_io::parse_dedup(&yaml).unwrap_or_default();
        for (index, config) in configs.iter_mut().enumerate() {
            config.id = -(index as i64) - 1;
            config.storage = "global".to_string();
        }
        configs
    }

    pub(crate) fn save_global_dedup(&self, configs: &[DedupConfig]) -> Result<(), String> {
        let yaml = yaml_io::export_dedup(configs)?;
        write_yaml_atomic(&self.user_config_dir.join(GLOBAL_DEDUP_FILE), &yaml)
    }

    /// 全局规则组 YAML（启动/工程打开时合并进工程 DB）。
    pub(crate) fn load_global_rules(&self) -> Vec<super::rule_model::JudgmentRule> {
        let path = self.user_config_dir.join(GLOBAL_RULES_FILE);
        let yaml = match std::fs::read_to_string(&path) {
            Ok(content) => content,
            Err(_) => return Vec::new(),
        };
        yaml_io::parse_rules(&yaml).unwrap_or_default()
    }

    pub(crate) fn save_global_rules(
        &self,
        rules: &[super::rule_model::JudgmentRule],
    ) -> Result<(), String> {
        let yaml = yaml_io::export_rules(rules)?;
        write_yaml_atomic(&self.user_config_dir.join(GLOBAL_RULES_FILE), &yaml)
    }

    /// 全局规则组按条件全等去重合并进工程 DB（对标参考启动加载语义）。
    pub(crate) async fn merge_global_rules_into_project(&self) {
        let globals = self.load_global_rules();
        if globals.is_empty() {
            return;
        }
        let Ok(existing) = self.db.authz_list_rules().await else {
            return;
        };
        let existing_keys: std::collections::HashSet<String> =
            existing.iter().map(yaml_io::rule_conditions_key).collect();
        for mut rule in globals {
            if existing_keys.contains(&yaml_io::rule_conditions_key(&rule)) {
                continue;
            }
            rule.id = 0;
            rule.persistent = true;
            if let Err(error) = self.db.authz_save_rule(rule).await {
                tracing::warn!(%error, "合并全局判决规则失败");
            }
        }
    }
}

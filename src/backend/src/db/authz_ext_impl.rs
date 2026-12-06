//! 权限测试扩展 Db 方法：配置 / Scope / 去重 / API 规则 / 测试信息。

use crate::authz::api_rule::ApiRule;
use crate::authz::config::{AuthzConfig, AuthzTestInfo};
use crate::authz::dedup::DedupConfig;
use crate::authz::scope::AuthzScopeEntry;
use crate::db::writer;

use super::queries;
use super::Db;

impl Db {
    pub async fn authz_save_config(&self, config: AuthzConfig) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzSaveConfig {
            config: Box::new(config),
            reply,
        })
        .await
    }

    pub async fn authz_save_scope_entry(&self, entry: AuthzScopeEntry) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::AuthzSaveScopeEntry {
            entry: Box::new(entry),
            reply,
        })
        .await
    }

    pub async fn authz_delete_scope_entry(&self, id: i64) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzDeleteScopeEntry { id, reply })
            .await
    }

    pub async fn authz_save_dedup_config(&self, config: DedupConfig) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::AuthzSaveDedupConfig {
            config: Box::new(config),
            reply,
        })
        .await
    }

    pub async fn authz_delete_dedup_config(&self, id: i64) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzDeleteDedupConfig { id, reply })
            .await
    }

    pub async fn authz_clear_dedup_configs(&self) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzClearDedupConfigs { reply })
            .await
    }

    pub async fn authz_save_api_rule(&self, rule: ApiRule) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::AuthzSaveApiRule {
            rule: Box::new(rule),
            reply,
        })
        .await
    }

    pub async fn authz_delete_api_rule(&self, id: i64) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzDeleteApiRule { id, reply })
            .await
    }

    pub async fn authz_clear_api_rules(&self) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzClearApiRules { reply })
            .await
    }

    pub async fn authz_update_target_api(&self, id: i64, api: String) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzUpdateTargetApi { id, api, reply })
            .await
    }

    pub async fn authz_save_test_info(&self, info: AuthzTestInfo) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzSaveTestInfo {
            info: Box::new(info),
            reply,
        })
        .await
    }

    pub async fn authz_delete_test_info(&self) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzDeleteTestInfo { reply })
            .await
    }

    pub async fn authz_list_scope_entries(&self) -> Result<Vec<AuthzScopeEntry>, String> {
        self.read(queries::authz_list_scope_entries).await
    }

    pub async fn authz_list_dedup_configs(&self) -> Result<Vec<DedupConfig>, String> {
        self.read(queries::authz_list_dedup_configs).await
    }

    pub async fn authz_list_api_rules(&self) -> Result<Vec<ApiRule>, String> {
        self.read(queries::authz_list_api_rules).await
    }

    pub async fn authz_get_test_info(&self) -> Result<AuthzTestInfo, String> {
        self.read(queries::authz_get_test_info).await
    }
}

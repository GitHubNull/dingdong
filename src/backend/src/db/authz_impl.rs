//! 权限测试（authz）的 Db 方法：与 mod.rs 主 impl 分离，防止文件超出行数门禁。

use crate::db::writer;

use super::queries;
use super::Db;

impl Db {
    pub async fn authz_save_target(
        &self,
        data: crate::authz::model::AuthzTarget,
    ) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::AuthzSaveTarget {
            data: Box::new(data),
            reply,
        })
        .await
    }

    pub async fn authz_delete_target(&self, id: i64) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzDeleteTarget { id, reply })
            .await
    }

    pub async fn authz_save_rule(
        &self,
        rule: crate::authz::rule_model::JudgmentRule,
    ) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::AuthzSaveRule {
            rule: Box::new(rule),
            reply,
        })
        .await
    }

    pub async fn authz_delete_rule(&self, id: i64) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzDeleteRule { id, reply })
            .await
    }

    pub async fn authz_create_run(
        &self,
        run: crate::authz::model::AuthzRun,
    ) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::AuthzCreateRun {
            run: Box::new(run),
            reply,
        })
        .await
    }

    pub async fn authz_update_run(
        &self,
        id: i64,
        status: crate::authz::model::RunStatus,
        completed: i64,
        escalated: i64,
        finished_at: Option<String>,
    ) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzUpdateRun {
            id,
            status: status.as_str().to_string(),
            completed,
            escalated,
            finished_at,
            reply,
        })
        .await
    }

    pub async fn authz_delete_run(&self, id: i64) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzDeleteRun { id, reply })
            .await
    }

    pub async fn authz_clear_runs(&self) -> Result<(), String> {
        self.send_job(|reply| writer::WriteJob::AuthzClearRuns { reply })
            .await
    }

    pub async fn authz_insert_result(
        &self,
        result: crate::authz::model::AuthzResult,
    ) -> Result<i64, String> {
        self.send_job(|reply| writer::WriteJob::AuthzInsertResult {
            result: Box::new(result),
            reply,
        })
        .await
    }

    pub async fn authz_list_targets(
        &self,
    ) -> Result<Vec<crate::authz::model::AuthzTarget>, String> {
        self.read(queries::authz_list_targets).await
    }

    pub async fn authz_get_target(
        &self,
        id: i64,
    ) -> Result<Option<crate::authz::model::AuthzTarget>, String> {
        self.read(move |connection| queries::authz_get_target(connection, id))
            .await
    }

    pub async fn authz_list_rules(
        &self,
    ) -> Result<Vec<crate::authz::rule_model::JudgmentRule>, String> {
        self.read(queries::authz_list_rules).await
    }

    pub async fn authz_get_config(&self) -> Result<crate::authz::config::AuthzConfig, String> {
        self.read(queries::authz_get_config).await
    }

    pub async fn authz_list_runs(
        &self,
        limit: i64,
    ) -> Result<Vec<crate::authz::model::AuthzRun>, String> {
        self.read(move |connection| queries::authz_list_runs(connection, limit))
            .await
    }

    pub async fn authz_list_results(
        &self,
        run_id: i64,
    ) -> Result<Vec<crate::authz::model::AuthzResult>, String> {
        self.read(move |connection| queries::authz_list_results(connection, run_id))
            .await
    }

    pub async fn authz_list_all_results(
        &self,
        target_id: Option<i64>,
        limit: i64,
    ) -> Result<Vec<crate::authz::model::AuthzResultListRow>, String> {
        self.read(move |connection| queries::authz_list_all_results(connection, target_id, limit))
            .await
    }

    pub async fn authz_result_target_info(
        &self,
        result_id: i64,
    ) -> Result<Option<(String, String)>, String> {
        self.read(move |connection| queries::authz_result_target_info(connection, result_id))
            .await
    }

    pub async fn authz_get_result_detail(
        &self,
        id: i64,
    ) -> Result<Option<crate::authz::model::AuthzResult>, String> {
        self.read(move |connection| queries::authz_get_result_detail(connection, id))
            .await
    }
}

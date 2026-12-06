//! authz 表结构与 CRUD 测试：与 tests.rs 分离，防止文件超出行数门禁。

use super::*;
use rusqlite::Connection;

#[test]
fn schema_v1_upgrades_to_v2_with_authz_tables() {
    let connection = Connection::open_in_memory().unwrap();
    connection.pragma_update(None, "user_version", 1).unwrap();
    schema::initialize(&connection).unwrap();
    let version: i32 = connection
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .unwrap();
    assert_eq!(version, schema::SCHEMA_VERSION);
    for table in [
        "authz_targets",
        "authz_rules",
        "authz_rule_conditions",
        "authz_config",
        "authz_runs",
        "authz_results",
        "authz_scope_entries",
        "authz_dedup_configs",
        "api_extraction_rules",
        "authz_test_info",
    ] {
        let exists: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
                [table],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(exists, 1, "{table} 应随 v2 创建");
    }
    let threshold: f64 = connection
        .query_row(
            "SELECT threshold FROM authz_config WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(threshold, 0.7);
    // 内置默认相似度规则组播种一次且只播种一次
    let rule_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM authz_rules", [], |row| row.get(0))
        .unwrap();
    assert_eq!(rule_count, 1);
    schema::initialize(&connection).unwrap();
    let rule_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM authz_rules", [], |row| row.get(0))
        .unwrap();
    assert_eq!(rule_count, 1, "重复初始化不得重复播种");
}

#[test]
fn schema_rejects_newer_version() {
    let connection = Connection::open_in_memory().unwrap();
    connection
        .pragma_update(None, "user_version", schema::SCHEMA_VERSION + 1)
        .unwrap();
    assert!(schema::initialize(&connection).is_err());
}

#[test]
fn schema_seeds_default_project_and_authz_config() {
    let connection = Connection::open_in_memory().unwrap();
    schema::initialize(&connection).unwrap();
    let project: i64 = connection
        .query_row("SELECT COUNT(*) FROM projects WHERE id = 1", [], |row| {
            row.get(0)
        })
        .unwrap();
    assert_eq!(project, 1);
}

#[tokio::test]
async fn authz_crud_roundtrip() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();

    let target_id = db
        .authz_save_target(crate::authz::model::AuthzTarget {
            id: 0,
            project_id: 1,
            name: "目标A".to_string(),
            method: "GET".to_string(),
            url: "https://example.com/api".to_string(),
            headers: "{}".to_string(),
            body: Vec::new(),
            content_type: None,
            baseline_status: Some(200),
            baseline_headers: Some("Content-Type: application/json".to_string()),
            baseline_body: Some(br#"{"data":1}"#.to_vec()),
            api: "/api".to_string(),
            dedup_key: "/api".to_string(),
            created_at: String::new(),
            updated_at: String::new(),
        })
        .await
        .unwrap();
    let targets = db.authz_list_targets().await.unwrap();
    assert_eq!(targets.len(), 1);
    assert_eq!(targets[0].id, target_id);
    assert_eq!(targets[0].baseline_status, Some(200));
    assert_eq!(targets[0].api, "/api");

    let rule_id = db
        .authz_save_rule(crate::authz::rule_model::JudgmentRule {
            id: 0,
            name: "规则组".to_string(),
            enabled: true,
            active: true,
            persistent: true,
            success_color: Some("#ff0000".to_string()),
            success_note: "命中".to_string(),
            failure_color: None,
            failure_note: String::new(),
            remark: String::new(),
            conditions: vec![crate::authz::rule_model::RuleCondition {
                target: crate::authz::rule_model::RuleTarget::Similarity,
                method: crate::authz::rule_model::RuleMethod::GreaterThan,
                expression: "0.9".to_string(),
                ..Default::default()
            }],
            created_at: String::new(),
        })
        .await
        .unwrap();
    let second_rule_id = db
        .authz_save_rule(crate::authz::rule_model::JudgmentRule {
            id: 0,
            name: "规则组B".to_string(),
            active: true,
            ..Default::default()
        })
        .await
        .unwrap();
    let rules = db.authz_list_rules().await.unwrap();
    // 内置种子规则组 + 新增两组
    assert_eq!(rules.len(), 3);
    // active 全局唯一：第二组置 active 后第一组应被清除
    let first = rules.iter().find(|rule| rule.id == rule_id).unwrap();
    let second = rules.iter().find(|rule| rule.id == second_rule_id).unwrap();
    assert!(!first.active);
    assert!(second.active);
    assert!(first.persistent);
    assert_eq!(first.conditions.len(), 1);
    assert_eq!(
        first.conditions[0].target,
        crate::authz::rule_model::RuleTarget::Similarity
    );

    db.authz_save_config(crate::authz::config::AuthzConfig {
        threshold: 0.85,
        request_timeout_secs: 45,
        max_concurrent: 4,
        retry_count: 2,
        ..Default::default()
    })
    .await
    .unwrap();
    let config = db.authz_get_config().await.unwrap();
    assert_eq!(config.threshold, 0.85);
    assert_eq!(config.request_timeout_secs, 45);
    assert_eq!(config.max_concurrent, 4);
    assert_eq!(config.retry_count, 2);
    assert!(!config.auto_test_enabled);

    let run_id = db
        .authz_create_run(crate::authz::model::AuthzRun {
            id: 0,
            project_id: 1,
            target_id,
            mode: crate::authz::model::RunMode::Horizontal,
            status: crate::authz::model::RunStatus::Running,
            params: "{}".to_string(),
            total_count: 2,
            completed_count: 0,
            escalated_count: 0,
            started_at: Some("2026-12-05T10:00:00.000Z".to_string()),
            finished_at: None,
            created_at: String::new(),
        })
        .await
        .unwrap();
    db.authz_insert_result(crate::authz::model::AuthzResult {
        id: 0,
        run_id,
        seq: 1,
        session_id: Some("s1".to_string()),
        session_name: "低权".to_string(),
        is_anonymous: false,
        is_baseline: false,
        payload_value: None,
        status_code: 200,
        response_len: 11,
        duration_ms: 42,
        judgment: crate::authz::model::JudgmentResult::Escalated,
        similarity: Some(0.92),
        matched_rule: Some("规则组B".to_string()),
        note: "相似度超过90%".to_string(),
        color: Some("#ff0000".to_string()),
        error: None,
        request_headers: "Host: example.com".to_string(),
        request_body: Vec::new(),
        response_headers: "Content-Type: application/json".to_string(),
        response_body: br#"{"data":1}"#.to_vec(),
        body_truncated: false,
        created_at: String::new(),
    })
    .await
    .unwrap();
    db.authz_update_run(
        run_id,
        crate::authz::model::RunStatus::Finished,
        2,
        1,
        Some("2026-12-05T10:01:00.000Z".to_string()),
    )
    .await
    .unwrap();

    let runs = db.authz_list_runs(10).await.unwrap();
    assert_eq!(runs.len(), 1);
    assert_eq!(runs[0].status, crate::authz::model::RunStatus::Finished);
    assert_eq!(runs[0].escalated_count, 1);

    let results = db.authz_list_results(run_id).await.unwrap();
    assert_eq!(results.len(), 1);
    // 列表不读 body
    assert!(results[0].response_body.is_empty());
    let detail_id = results[0].id;
    let detail = db
        .authz_get_result_detail(detail_id)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(detail.response_body, br#"{"data":1}"#.to_vec());
    assert_eq!(
        detail.judgment,
        crate::authz::model::JudgmentResult::Escalated
    );

    db.authz_delete_run(run_id).await.unwrap();
    assert!(db.authz_list_runs(10).await.unwrap().is_empty());
    db.authz_delete_rule(rule_id).await.unwrap();
    db.authz_delete_rule(second_rule_id).await.unwrap();
    // 仅剩内置种子规则组
    assert_eq!(db.authz_list_rules().await.unwrap().len(), 1);
    db.authz_delete_target(target_id).await.unwrap();
    assert!(db.authz_list_targets().await.unwrap().is_empty());
}

#[tokio::test]
async fn authz_ext_crud_roundtrip() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();

    // Scope 条目
    let entry_id = db
        .authz_save_scope_entry(crate::authz::scope::AuthzScopeEntry {
            id: 0,
            name: "靶站".to_string(),
            url_pattern: "*example.com/api/*".to_string(),
            enabled: true,
            description: "测试".to_string(),
            created_at: String::new(),
        })
        .await
        .unwrap();
    let entries = db.authz_list_scope_entries().await.unwrap();
    assert_eq!(entries.len(), 1);
    assert!(entries[0].matches("https://a.example.com/api/x"));
    assert!(!entries[0].matches("https://a.example.com/web/x"));
    db.authz_delete_scope_entry(entry_id).await.unwrap();
    assert!(db.authz_list_scope_entries().await.unwrap().is_empty());

    // 去重配置
    let dedup_id = db
        .authz_save_dedup_config(crate::authz::dedup::DedupConfig {
            id: 0,
            strategy: "URL_PARAM".to_string(),
            expression: "id".to_string(),
            keep_policy: "LAST".to_string(),
            priority: 5,
            enabled: true,
            storage: "project".to_string(),
            created_at: String::new(),
        })
        .await
        .unwrap();
    let configs = db.authz_list_dedup_configs().await.unwrap();
    assert_eq!(configs.len(), 1);
    assert_eq!(configs[0].keep_policy, "LAST");
    db.authz_delete_dedup_config(dedup_id).await.unwrap();
    assert!(db.authz_list_dedup_configs().await.unwrap().is_empty());

    // API 提取规则
    let rule_id = db
        .authz_save_api_rule(crate::authz::api_rule::ApiRule {
            id: 0,
            name: "路径".to_string(),
            source: "URL_PATH".to_string(),
            method: "REGEX".to_string(),
            expression: r"^/api/(.*)$".to_string(),
            enabled: true,
            priority: 1,
            remark: String::new(),
            global: false,
            created_at: String::new(),
        })
        .await
        .unwrap();
    let rules = db.authz_list_api_rules().await.unwrap();
    assert_eq!(rules.len(), 1);
    assert_eq!(rules[0].expression, r"^/api/(.*)$");
    db.authz_delete_api_rule(rule_id).await.unwrap();
    assert!(db.authz_list_api_rules().await.unwrap().is_empty());

    // 测试信息
    db.authz_save_test_info(crate::authz::config::AuthzTestInfo {
        target_name: "靶站".to_string(),
        tester: "tester".to_string(),
        screenshots: vec!["/tmp/a.png".to_string()],
        ..Default::default()
    })
    .await
    .unwrap();
    let info = db.authz_get_test_info().await.unwrap();
    assert_eq!(info.target_name, "靶站");
    assert_eq!(info.screenshots, vec!["/tmp/a.png".to_string()]);
    assert!(info.use_default_title);
    db.authz_delete_test_info().await.unwrap();
    let info = db.authz_get_test_info().await.unwrap();
    assert!(info.target_name.is_empty());
}

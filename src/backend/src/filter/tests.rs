use std::collections::HashMap;
use std::sync::Arc;

use tempfile::TempDir;

use crate::db::{Db, RequestInsert, ResponseInsert};
use crate::filter_script::GoScriptRunner;
use crate::scope::{ScopeConfig, ScopeEvaluator, ScopeRule, ScopeStore};

use super::{FilterRequestConfig, FilterService, MatchFilterConfig};

struct Fixture {
    _temp: TempDir,
    db: Db,
    service: FilterService,
}

fn fixture(scope_config: ScopeConfig) -> Fixture {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("dingdong.db")).unwrap();
    let scope = Arc::new(ScopeStore::load(temp.path().join("scope.yaml")));
    scope.replace(scope_config).unwrap();
    let service = FilterService::new(
        db.clone(),
        scope,
        Arc::new(ScopeEvaluator::new()),
        Arc::new(GoScriptRunner::new(temp.path().join("go-cache"))),
    );
    Fixture {
        _temp: temp,
        db,
        service,
    }
}

fn simple_scope() -> ScopeConfig {
    ScopeConfig {
        includes: vec![ScopeRule {
            prefix: "https://example.com/".to_string(),
            ..ScopeRule::default()
        }],
        ..ScopeConfig::default()
    }
}

async fn insert(db: &Db, url: &str, body: &[u8]) -> i64 {
    db.insert_request(RequestInsert {
        project_id: 1,
        method: "POST".to_string(),
        url: url.to_string(),
        host: "example.com".to_string(),
        path: "/api".to_string(),
        query: None,
        headers: HashMap::new(),
        body: body.to_vec(),
        content_type: Some("text/plain".to_string()),
        timestamp: "2026-10-31T12:00:00.000Z".to_string(),
        port: 443,
        listen_port: Some(8888),
        ip_address: None,
        is_tls: true,
        has_params: false,
        has_body_params: false,
        is_modified: false,
        file_extension: None,
        user_agent: None,
        referrer: None,
        start_time: None,
        end_time: None,
        page_title: None,
        note: None,
        color: None,
        source: "proxy".to_string(),
        logger_captured: false,
    })
    .await
    .unwrap()
    .0
}

async fn respond(db: &Db, request_id: i64, status_code: i64) {
    db.insert_response(ResponseInsert {
        request_id,
        status_code,
        status: "OK".to_string(),
        headers: HashMap::new(),
        body: Vec::new(),
        content_type: Some("text/plain".to_string()),
        size: 0,
        duration: 1,
        timestamp: "2026-10-31T12:00:01.000Z".to_string(),
        promote_logger: false,
    })
    .await
    .unwrap();
}

fn search_body() -> FilterRequestConfig {
    let mut config = FilterRequestConfig::default();
    config.search.term = "needle".to_string();
    config.search.fields.url = false;
    config.search.fields.request_body = true;
    config
}

#[tokio::test]
async fn empty_and_no_remote_conditions_return_candidates_without_db_reads() {
    let fixture = fixture(ScopeConfig::default());
    let empty = fixture
        .service
        .filter("empty".to_string(), vec![], FilterRequestConfig::default())
        .await
        .unwrap();
    assert_eq!(empty.stats.total, 0);
    assert!(empty.matched_ids.is_empty());

    let result = fixture
        .service
        .filter(
            "all".to_string(),
            vec![3, 2, 3],
            FilterRequestConfig::default(),
        )
        .await
        .unwrap();
    assert_eq!(result.matched_ids, vec![3, 2]);
    assert_eq!(result.stats.total, 2);
    assert_eq!(result.stats.matched, 2);
}

#[tokio::test]
async fn combines_search_and_scope_using_one_revision() {
    let fixture = fixture(simple_scope());
    let matching = insert(&fixture.db, "https://example.com/api", b"needle").await;
    insert(&fixture.db, "https://outside.test/api", b"needle").await;
    insert(&fixture.db, "https://example.com/other", b"other").await;
    let mut config = search_body();
    config.in_scope_only = true;
    let result = fixture
        .service
        .filter("combined".to_string(), vec![1, 2, 3], config)
        .await
        .unwrap();
    assert_eq!(result.matched_ids, vec![matching]);
    assert!(result.failed_ids.is_empty());
    assert_eq!(result.scope_revision, 1);
    assert_eq!(result.stats.total, 3);
    assert_eq!(result.stats.matched, 1);
}

#[tokio::test]
async fn scope_errors_are_failures_not_matches() {
    let fixture = fixture(simple_scope());
    let invalid = insert(&fixture.db, "not-a-url", b"body").await;
    let outside = insert(&fixture.db, "https://outside.test/", b"body").await;
    let config = FilterRequestConfig {
        in_scope_only: true,
        ..FilterRequestConfig::default()
    };
    let result = fixture
        .service
        .filter("scope-error".to_string(), vec![invalid, outside], config)
        .await
        .unwrap();
    assert!(result.matched_ids.is_empty());
    assert_eq!(result.failed_ids, vec![invalid]);
    assert_eq!(result.warnings.len(), 1);
    assert!(result.warnings[0].contains("scope evaluation failed"));
}

#[tokio::test]
async fn global_script_errors_fail_all_script_candidates() {
    let fixture = fixture(ScopeConfig::default());
    let id = insert(&fixture.db, "https://example.com/", b"body").await;
    let mut config = FilterRequestConfig::default();
    config.script.enabled = true;
    config.script.source = String::new();
    let result = fixture
        .service
        .filter("script-error".to_string(), vec![id], config)
        .await
        .unwrap();
    assert!(result.matched_ids.is_empty());
    assert_eq!(result.failed_ids, vec![id]);
    assert!(result.warnings[0].contains("failed closed"));
    assert_eq!(result.stats.failed, 1);
}

#[tokio::test]
async fn go_script_is_anded_with_rust_search() {
    let fixture = fixture(ScopeConfig::default());
    let first = insert(&fixture.db, "https://example.com/1", b"needle").await;
    let second = insert(&fixture.db, "https://example.com/2", b"needle").await;
    respond(&fixture.db, first, 201).await;
    respond(&fixture.db, second, 200).await;
    let mut config = search_body();
    config.script.enabled = true;
    config.script.source =
        "func matches(item *HistoryItem) bool { return item.StatusCode == 201 }".to_string();
    let result = fixture
        .service
        .filter("script-and".to_string(), vec![first, second], config)
        .await
        .unwrap();
    assert_eq!(result.matched_ids, vec![first]);
    assert!(result.failed_ids.is_empty());
}

#[tokio::test]
async fn match_config_filters_records_by_body_keyword() {
    let fixture = fixture(ScopeConfig::default());
    let first = insert(&fixture.db, "https://example.com/1", b"needle").await;
    let second = insert(&fixture.db, "https://example.com/2", b"other").await;
    let config = FilterRequestConfig {
        match_config: MatchFilterConfig {
            enabled: true,
            mode: "simple".to_string(),
            simple: "*, *, *, body, keyword/i, NEEDLE".to_string(),
            yaml: String::new(),
        },
        ..Default::default()
    };
    let result = fixture
        .service
        .filter("match-body".to_string(), vec![first, second], config)
        .await
        .unwrap();
    assert_eq!(result.matched_ids, vec![first]);
    assert!(result.failed_ids.is_empty());
}

#[tokio::test]
async fn invalid_match_config_and_script_conflict_return_errors() {
    let fixture = fixture(ScopeConfig::default());
    let id = insert(&fixture.db, "https://example.com/", b"body").await;
    let invalid = FilterRequestConfig {
        match_config: MatchFilterConfig {
            enabled: true,
            mode: "simple".to_string(),
            simple: "*, *, *, body, regex, [".to_string(),
            yaml: String::new(),
        },
        ..Default::default()
    };
    let error = fixture
        .service
        .filter("match-invalid".to_string(), vec![id], invalid)
        .await
        .unwrap_err();
    assert!(error.contains("line 1"));
    assert!(error.contains("invalid regular expression"));

    let mut conflict = FilterRequestConfig::default();
    conflict.script.enabled = true;
    conflict.match_config.enabled = true;
    conflict.match_config.simple = "/api".to_string();
    let error = fixture
        .service
        .filter("match-conflict".to_string(), vec![id], conflict)
        .await
        .unwrap_err();
    assert!(error.contains("cannot be enabled at the same time"));
}

#[tokio::test]
async fn duplicate_operations_are_rejected_and_cancel_releases_the_id() {
    let fixture = fixture(ScopeConfig::default());
    let id = insert(&fixture.db, "https://example.com/", b"body").await;
    let mut config = FilterRequestConfig::default();
    config.script.enabled = true;
    config.script.source = r#"
        import "time"
        func matches(item *HistoryItem) bool { time.Sleep(20 * time.Second); return true }
    "#
    .to_string();
    let running = fixture
        .service
        .filter("shared".to_string(), vec![id], config);
    tokio::pin!(running);
    tokio::select! {
        result = &mut running => panic!("operation finished before cancellation: {result:?}"),
        _ = tokio::time::sleep(std::time::Duration::from_millis(50)) => {}
    }
    let duplicate = fixture
        .service
        .filter(
            "shared".to_string(),
            vec![id],
            FilterRequestConfig::default(),
        )
        .await
        .unwrap_err();
    assert!(duplicate.contains("already running"));
    fixture.service.cancel("shared");
    assert!(running.await.unwrap_err().contains("cancelled"));

    let reused = fixture
        .service
        .filter(
            "shared".to_string(),
            vec![id],
            FilterRequestConfig::default(),
        )
        .await
        .unwrap();
    assert_eq!(reused.matched_ids, vec![id]);
}

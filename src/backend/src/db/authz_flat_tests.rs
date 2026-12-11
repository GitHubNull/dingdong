//! 权限测试跨运行扁平结果与清空测试：与 authz_tests.rs 分离以满足行数门禁。

use super::*;

#[tokio::test]
async fn authz_list_all_results_and_clear_runs() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();

    let make_target = |url: &str| crate::authz::model::AuthzTarget {
        id: 0,
        project_id: 1,
        name: String::new(),
        method: "GET".to_string(),
        url: url.to_string(),
        headers: "{}".to_string(),
        body: Vec::new(),
        content_type: None,
        baseline_status: None,
        baseline_headers: None,
        baseline_body: None,
        api: "/api".to_string(),
        dedup_key: "/api".to_string(),
        created_at: String::new(),
        updated_at: String::new(),
    };
    let target_a = db
        .authz_save_target(make_target("https://a.com/x"))
        .await
        .unwrap();
    let target_b = db
        .authz_save_target(make_target("https://b.com/y"))
        .await
        .unwrap();

    let make_run = |target_id: i64| crate::authz::model::AuthzRun {
        id: 0,
        project_id: 1,
        target_id,
        mode: crate::authz::model::RunMode::Horizontal,
        status: crate::authz::model::RunStatus::Finished,
        params: "{}".to_string(),
        total_count: 1,
        completed_count: 1,
        escalated_count: 0,
        started_at: None,
        finished_at: None,
        created_at: String::new(),
    };
    let run_a = db.authz_create_run(make_run(target_a)).await.unwrap();
    let run_b = db.authz_create_run(make_run(target_b)).await.unwrap();

    let make_result = |run_id: i64, judgment: crate::authz::model::JudgmentResult| {
        crate::authz::model::AuthzResult {
            id: 0,
            run_id,
            seq: 1,
            judgment,
            session_name: "角色".to_string(),
            duration_ms: 10,
            ..Default::default()
        }
    };
    db.authz_insert_result(make_result(
        run_a,
        crate::authz::model::JudgmentResult::Escalated,
    ))
    .await
    .unwrap();
    db.authz_insert_result(make_result(
        run_b,
        crate::authz::model::JudgmentResult::NotEscalated,
    ))
    .await
    .unwrap();

    // 跨 run 扁平：倒序、含目标摘要、不读 body
    let all = db.authz_list_all_results(None, 100).await.unwrap();
    assert_eq!(all.len(), 2);
    assert_eq!(all[0].target_id, target_b);
    assert_eq!(all[0].url, "https://b.com/y");
    assert_eq!(all[0].method, "GET");
    assert!(all[0].result.response_body.is_empty());
    assert_eq!(all[1].target_id, target_a);

    // 按目标过滤 + limit
    let filtered = db
        .authz_list_all_results(Some(target_a), 100)
        .await
        .unwrap();
    assert_eq!(filtered.len(), 1);
    assert_eq!(filtered[0].result.run_id, run_a);
    let limited = db.authz_list_all_results(None, 1).await.unwrap();
    assert_eq!(limited.len(), 1);

    // 清空：运行与结果全删，目标保留
    db.authz_clear_runs().await.unwrap();
    assert!(db
        .authz_list_all_results(None, 100)
        .await
        .unwrap()
        .is_empty());
    assert!(db.authz_list_runs(10).await.unwrap().is_empty());
    assert_eq!(db.authz_list_targets().await.unwrap().len(), 2);
}

#[tokio::test]
async fn authz_result_created_at_has_millis() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let target_id = db
        .authz_save_target(crate::authz::model::AuthzTarget {
            id: 0,
            project_id: 1,
            name: String::new(),
            method: "GET".to_string(),
            url: "https://a.com/x".to_string(),
            headers: "{}".to_string(),
            body: Vec::new(),
            content_type: None,
            baseline_status: None,
            baseline_headers: None,
            baseline_body: None,
            api: "/x".to_string(),
            dedup_key: "/x".to_string(),
            created_at: String::new(),
            updated_at: String::new(),
        })
        .await
        .unwrap();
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
            started_at: None,
            finished_at: None,
            created_at: String::new(),
        })
        .await
        .unwrap();

    let auto_id = db
        .authz_insert_result(crate::authz::model::AuthzResult {
            id: 0,
            run_id,
            seq: 1,
            created_at: String::new(),
            ..Default::default()
        })
        .await
        .unwrap();
    let explicit_id = db
        .authz_insert_result(crate::authz::model::AuthzResult {
            id: 0,
            run_id,
            seq: 2,
            created_at: "2026-12-11T13:07:10.123Z".to_string(),
            ..Default::default()
        })
        .await
        .unwrap();

    let results = db.authz_list_results(run_id).await.unwrap();
    let auto = results.iter().find(|r| r.id == auto_id).unwrap();
    let explicit = results.iter().find(|r| r.id == explicit_id).unwrap();
    let millis_re = regex::Regex::new(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$").unwrap();
    assert!(
        millis_re.is_match(&auto.created_at),
        "created_at={}",
        auto.created_at
    );
    assert_eq!(explicit.created_at, "2026-12-11T13:07:10.123Z");
}

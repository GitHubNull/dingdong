//! 报告渲染测试：HTML/Markdown 关键章节与内容。

use super::config::AuthzTestInfo;
use super::model::{AuthzResult, AuthzRun, AuthzTarget, JudgmentResult, RunMode, RunStatus};
use super::report::{EndpointSection, ReportData};

fn sample_data() -> ReportData {
    let target = AuthzTarget {
        id: 1,
        project_id: 1,
        name: String::new(),
        method: "GET".to_string(),
        url: "http://shop.test/api/users/1".to_string(),
        headers: "Host: shop.test".to_string(),
        body: Vec::new(),
        content_type: None,
        baseline_status: Some(200),
        baseline_headers: Some("Content-Type: application/json".to_string()),
        baseline_body: Some(br#"{"role":"admin"}"#.to_vec()),
        api: "/api/users/1".to_string(),
        dedup_key: "/api/users/1".to_string(),
        created_at: String::new(),
        updated_at: String::new(),
    };
    let run = AuthzRun {
        id: 7,
        project_id: 1,
        target_id: 1,
        mode: RunMode::Horizontal,
        status: RunStatus::Finished,
        params: "{}".to_string(),
        total_count: 1,
        completed_count: 1,
        escalated_count: 1,
        started_at: Some("2026-12-06T00:00:00.000Z".to_string()),
        finished_at: None,
        created_at: String::new(),
    };
    let row = AuthzResult {
        id: 1,
        run_id: 7,
        seq: 1,
        session_id: Some("s1".to_string()),
        session_name: "低权用户".to_string(),
        is_anonymous: false,
        is_baseline: false,
        payload_value: None,
        status_code: 200,
        response_len: 16,
        duration_ms: 12,
        judgment: JudgmentResult::Escalated,
        similarity: Some(0.97),
        matched_rule: Some("默认相似度规则组".to_string()),
        note: "相似度超过90%，疑似越权".to_string(),
        color: Some("#ff0000".to_string()),
        error: None,
        request_headers: "Host: shop.test\nAuthorization: Bearer user".to_string(),
        request_body: Vec::new(),
        response_headers: "Content-Type: application/json".to_string(),
        response_body: br#"{"role":"admin"}"#.to_vec(),
        body_truncated: false,
        created_at: String::new(),
    };
    ReportData {
        title: "越权测试报告".to_string(),
        subtitle: "第一轮".to_string(),
        generated_at: "2026-12-06 10:00:00".to_string(),
        test_info: AuthzTestInfo {
            target_name: "测试靶站".to_string(),
            tester: "tester".to_string(),
            ..Default::default()
        },
        screenshots: Vec::new(),
        total_tests: 1,
        escalated: 1,
        safe: 0,
        error: 0,
        pending: 0,
        endpoints: vec![EndpointSection {
            target,
            run,
            baseline: None,
            rows: vec![row],
            escalated: 1,
            safe: 0,
            error: 0,
        }],
    }
}

#[test]
fn html_report_contains_key_sections() {
    let html = super::report_html::render(&sample_data());
    for fragment in [
        "越权测试报告",
        "第一轮",
        "测试信息",
        "测试靶站",
        "摘要",
        "会话分布",
        "低权用户",
        "越权接口列表",
        "安全接口列表",
        "报文详情",
        "api_01",
        "http://shop.test/api/users/1",
        "⚠ 越权",
        "默认相似度规则组",
        "97.0%",
        "复现命令 — cURL",
        "curl -X",
        "Bearer user",
        "TC-UA-01",
        "TC-HP-03",
        "敏感",
    ] {
        assert!(html.contains(fragment), "HTML 报告缺少: {fragment}");
    }
    // HTML 转义：URL 中的特殊字符不得原样注入
    assert!(!html.contains("<script>"));
}

#[test]
fn markdown_report_contains_key_sections() {
    let md = super::report_markdown::render(&sample_data());
    for fragment in [
        "# 越权测试报告",
        "## 测试信息",
        "| 测试目标 | 测试靶站 |",
        "## 摘要",
        "## 会话分布",
        "## 越权接口列表",
        "## 安全接口列表",
        "## 报文详情",
        "### api_01 `GET` http://shop.test/api/users/1（运行 #7",
        "⚠ 越权",
        "```bash",
        "curl -X",
        "TC-VP-02",
    ] {
        assert!(md.contains(fragment), "Markdown 报告缺少: {fragment}");
    }
}

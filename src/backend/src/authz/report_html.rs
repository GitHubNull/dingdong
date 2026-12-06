//! HTML 报告渲染：自包含单文件（内联样式，无外部依赖）。

use super::model::JudgmentResult;
use super::report::{render_body, EndpointSection, ReportData};

fn esc(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn badge(result: JudgmentResult) -> &'static str {
    match result {
        JudgmentResult::Escalated => "badge-red",
        JudgmentResult::NotEscalated => "badge-green",
        JudgmentResult::Error => "badge-gray",
        JudgmentResult::Pending => "badge-yellow",
    }
}

const STYLE: &str = r#"
body{font-family:-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;margin:0;background:#f5f6f8;color:#1f2329}
.wrap{max-width:1080px;margin:0 auto;padding:24px}
h1{font-size:24px;margin:0 0 4px}h2{font-size:18px;margin:28px 0 12px;border-bottom:2px solid #d8b45a;padding-bottom:6px}
h3{font-size:15px;margin:20px 0 8px}h4{font-size:13px;margin:14px 0 6px;color:#555}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin-bottom:12px}
table{border-collapse:collapse;width:100%;font-size:13px}
th,td{border:1px solid #e5e7eb;padding:6px 10px;text-align:left}
th{background:#fafafa}
.badge-red{background:#ff0000;color:#fff;border-radius:4px;padding:1px 8px;font-size:12px}
.badge-green{background:#008200;color:#fff;border-radius:4px;padding:1px 8px;font-size:12px}
.badge-gray{background:#6b7280;color:#fff;border-radius:4px;padding:1px 8px;font-size:12px}
.badge-yellow{background:#d97706;color:#fff;border-radius:4px;padding:1px 8px;font-size:12px}
pre{background:#0f172a;color:#e2e8f0;padding:12px;border-radius:6px;overflow:auto;font-size:12px;white-space:pre-wrap;word-break:break-all}
details{margin:6px 0}summary{cursor:pointer;color:#b45309}
.meta{color:#6b7280;font-size:13px}
.shots img{max-width:260px;border:1px solid #e5e7eb;border-radius:6px;margin:4px}
.warn{background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;padding:10px 14px;border-radius:8px;font-size:13px}
"#;

/// 渲染自包含 HTML 报告。
pub fn render(data: &ReportData) -> String {
    let mut out = String::with_capacity(64 * 1024);
    out.push_str("<!DOCTYPE html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\">");
    out.push_str(&format!(
        "<title>{}</title><style>{STYLE}</style></head><body><div class=\"wrap\">",
        esc(&data.title)
    ));
    out.push_str(&format!("<h1>{}</h1>", esc(&data.title)));
    if !data.subtitle.is_empty() {
        out.push_str(&format!("<p class=\"meta\">{}</p>", esc(&data.subtitle)));
    }
    out.push_str(&format!(
        "<p class=\"meta\">生成时间：{}</p>",
        esc(&data.generated_at)
    ));
    out.push_str("<p class=\"warn\">⚠ 本报告包含完整请求/响应数据（可能含 Bearer Token、Session Cookie 等敏感信息），请妥善保管。</p>");

    render_test_info(&mut out, data);
    render_summary(&mut out, data);
    render_session_breakdown(&mut out, data);
    render_endpoint_list(&mut out, data, JudgmentResult::Escalated, "越权接口列表");
    render_endpoint_list(&mut out, data, JudgmentResult::NotEscalated, "安全接口列表");
    render_details(&mut out, data);
    render_cases(&mut out);
    out.push_str("</div></body></html>");
    out
}

fn render_test_info(out: &mut String, data: &ReportData) {
    let info = &data.test_info;
    let has = !info.target_name.is_empty()
        || !info.target_entry.is_empty()
        || !info.time_range.is_empty()
        || !info.tester.is_empty();
    if !has && data.screenshots.is_empty() {
        return;
    }
    out.push_str("<h2>测试信息</h2><div class=\"card\"><table>");
    let rows = [
        ("测试目标", info.target_name.as_str()),
        ("测试入口", info.target_entry.as_str()),
        ("测试时间段", info.time_range.as_str()),
        ("测试人员", info.tester.as_str()),
    ];
    for (label, value) in rows {
        if !value.is_empty() {
            out.push_str(&format!("<tr><th>{label}</th><td>{}</td></tr>", esc(value)));
        }
    }
    out.push_str("</table>");
    if !data.screenshots.is_empty() {
        out.push_str("<div class=\"shots\">");
        for (name, url) in &data.screenshots {
            out.push_str(&format!(
                "<img src=\"{url}\" alt=\"{}\" title=\"{}\">",
                esc(name),
                esc(name)
            ));
        }
        out.push_str("</div>");
    }
    out.push_str("</div>");
}

fn render_summary(out: &mut String, data: &ReportData) {
    out.push_str("<h2>摘要</h2><div class=\"card\"><table>");
    out.push_str("<tr><th>测试总数</th><th>越权</th><th>安全</th><th>错误</th><th>待判定</th><th>端点数</th></tr>");
    out.push_str(&format!(
        "<tr><td>{}</td><td>{}</td><td>{}</td><td>{}</td><td>{}</td><td>{}</td></tr>",
        data.total_tests,
        data.escalated,
        data.safe,
        data.error,
        data.pending,
        data.endpoints.len()
    ));
    out.push_str("</table></div>");
}

fn render_session_breakdown(out: &mut String, data: &ReportData) {
    let mut breakdown: std::collections::BTreeMap<String, [i64; 4]> =
        std::collections::BTreeMap::new();
    for endpoint in &data.endpoints {
        for row in &endpoint.rows {
            if row.is_baseline {
                continue;
            }
            let entry = breakdown.entry(row.session_name.clone()).or_default();
            match row.judgment {
                JudgmentResult::Escalated => entry[0] += 1,
                JudgmentResult::NotEscalated => entry[1] += 1,
                JudgmentResult::Error => entry[2] += 1,
                JudgmentResult::Pending => entry[3] += 1,
            }
        }
    }
    if breakdown.is_empty() {
        return;
    }
    out.push_str("<h2>会话分布</h2><div class=\"card\"><table><tr><th>会话</th><th>越权</th><th>安全</th><th>错误</th><th>待判定</th></tr>");
    for (name, counts) in breakdown {
        out.push_str(&format!(
            "<tr><td>{}</td><td>{}</td><td>{}</td><td>{}</td><td>{}</td></tr>",
            esc(&name),
            counts[0],
            counts[1],
            counts[2],
            counts[3]
        ));
    }
    out.push_str("</table></div>");
}

fn render_endpoint_list(
    out: &mut String,
    data: &ReportData,
    judgment: JudgmentResult,
    title: &str,
) {
    out.push_str(&format!("<h2>{title}</h2><div class=\"card\"><table><tr><th>方法</th><th>URL</th><th>会话</th><th>相似度</th></tr>"));
    let mut any = false;
    for endpoint in &data.endpoints {
        for row in &endpoint.rows {
            if row.judgment != judgment || row.is_baseline {
                continue;
            }
            any = true;
            let similarity = row
                .similarity
                .map(|value| format!("{:.1}%", value * 100.0))
                .unwrap_or_else(|| "-".to_string());
            out.push_str(&format!(
                "<tr><td>{}</td><td>{}</td><td>{}</td><td>{similarity}</td></tr>",
                esc(&endpoint.target.method),
                esc(&endpoint.target.url),
                esc(&row.session_name)
            ));
        }
    }
    if !any {
        out.push_str("<tr><td colspan=\"4\" class=\"meta\">（无）</td></tr>");
    }
    out.push_str("</table></div>");
}

fn render_details(out: &mut String, data: &ReportData) {
    out.push_str("<h2>报文详情</h2>");
    for (index, endpoint) in data.endpoints.iter().enumerate() {
        out.push_str(&format!(
            "<div class=\"card\"><h3>api_{:02} {} {} <span class=\"meta\">运行 #{} · {}</span></h3>",
            index + 1,
            esc(&endpoint.target.method),
            esc(&endpoint.target.url),
            endpoint.run.id,
            esc(endpoint.run.started_at.as_deref().unwrap_or("")),
        ));
        render_baseline(out, endpoint);
        for row in &endpoint.rows {
            if row.is_baseline {
                continue;
            }
            render_row(out, endpoint, row);
        }
        out.push_str("</div>");
    }
}

fn render_baseline(out: &mut String, endpoint: &EndpointSection) {
    out.push_str("<h4>原始基准 HTTP 数据 — 参考对照标准</h4>");
    let request = format!(
        "{} {}\n{}",
        endpoint.target.method, endpoint.target.url, endpoint.target.headers
    );
    out.push_str(&format!(
        "<details><summary>请求</summary><pre>{}</pre></details>",
        esc(&request)
    ));
    // 基准响应：优先目标持久化快照，其次基准会话行快照
    let baseline_response = match (
        endpoint.target.baseline_status,
        endpoint.target.baseline_headers.as_deref(),
        endpoint.target.baseline_body.as_deref(),
    ) {
        (Some(status), Some(headers), Some(body)) => Some(format!(
            "HTTP {status}\n{headers}\n\n{}",
            render_body(body, false)
        )),
        _ => endpoint.baseline.as_ref().map(|row| {
            format!(
                "HTTP {}\n{}\n\n{}",
                row.status_code,
                row.response_headers,
                render_body(&row.response_body, row.body_truncated)
            )
        }),
    };
    if let Some(response) = baseline_response {
        out.push_str(&format!(
            "<details><summary>响应</summary><pre>{}</pre></details>",
            esc(&response)
        ));
    }
}

fn render_row(out: &mut String, endpoint: &EndpointSection, row: &super::model::AuthzResult) {
    let similarity = row
        .similarity
        .map(|value| format!("{:.1}%", value * 100.0))
        .unwrap_or_else(|| "-".to_string());
    out.push_str(&format!(
        "<h4>{} <span class=\"{}\">{}</span> <span class=\"meta\">状态 {} · 相似度 {} · {}ms</span></h4>",
        esc(&row.session_name),
        badge(row.judgment),
        EndpointSection::judgment_label(row),
        row.status_code,
        similarity,
        row.duration_ms
    ));
    if let Some(rule) = &row.matched_rule {
        out.push_str(&format!("<p class=\"meta\">命中规则：{}</p>", esc(rule)));
    }
    if !row.note.is_empty() {
        out.push_str(&format!("<p class=\"meta\">{}</p>", esc(&row.note)));
    }
    let request = format!(
        "{}\n\n{}",
        row.request_headers,
        render_body(&row.request_body, false)
    );
    out.push_str(&format!(
        "<details><summary>请求</summary><pre>{}</pre></details>",
        esc(&request)
    ));
    let response = format!(
        "{}\n\n{}",
        row.response_headers,
        render_body(&row.response_body, row.body_truncated)
    );
    out.push_str(&format!(
        "<details><summary>响应</summary><pre>{}</pre></details>",
        esc(&response)
    ));
    out.push_str(&format!(
        "<details><summary>复现命令 — cURL</summary><pre>{}</pre></details>",
        esc(&endpoint.row_curl(row))
    ));
}

/// 越权测试用例参考（TC-UA/TC-VP/TC-HP 三大类 9 条，对标参考 test_cases）。
fn render_cases(out: &mut String) {
    out.push_str("<h2>越权测试用例参考</h2><div class=\"card\"><table>");
    out.push_str("<tr><th>编号</th><th>用例</th><th>说明</th></tr>");
    let cases = [
        (
            "TC-UA-01",
            "未授权访问-直接访问",
            "不携带任何凭据直接请求受保护接口",
        ),
        ("TC-UA-02", "未授权访问-空凭据", "认证字段置空/移除后请求"),
        (
            "TC-UA-03",
            "未授权访问-失效凭据",
            "使用过期或已注销的凭据请求",
        ),
        (
            "TC-VP-01",
            "垂直越权-普通调管理",
            "低权限角色调用管理员接口",
        ),
        (
            "TC-VP-02",
            "垂直越权-提升操作",
            "低权限角色执行写/删等高敏操作",
        ),
        (
            "TC-VP-03",
            "垂直越权-角色参数篡改",
            "篡改 role/level 等参数尝试提权",
        ),
        (
            "TC-HP-01",
            "水平越权-同级数据访问",
            "同级用户 A 以自身凭据访问用户 B 的数据",
        ),
        (
            "TC-HP-02",
            "水平越权-ID 遍历",
            "批量替换资源 ID 探测越权读取",
        ),
        (
            "TC-HP-03",
            "水平越权-隐藏参数",
            "利用隐藏参数（user_id 等）访问他人资源",
        ),
    ];
    for (id, name, desc) in cases {
        out.push_str(&format!(
            "<tr><td>{id}</td><td>{}</td><td>{}</td></tr>",
            esc(name),
            esc(desc)
        ));
    }
    out.push_str("</table></div>");
}

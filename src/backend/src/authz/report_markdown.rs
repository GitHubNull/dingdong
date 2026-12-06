//! Markdown 报告渲染。

use super::model::JudgmentResult;
use super::report::{render_body, EndpointSection, ReportData};

/// 渲染 Markdown 报告。
pub fn render(data: &ReportData) -> String {
    let mut out = String::with_capacity(32 * 1024);
    out.push_str(&format!("# {}\n\n", data.title));
    if !data.subtitle.is_empty() {
        out.push_str(&format!("## {}\n\n", data.subtitle));
    }
    out.push_str(&format!("生成时间：{}\n\n", data.generated_at));
    out.push_str("> ⚠ 本报告包含完整请求/响应数据（可能含敏感凭据），请妥善保管。\n\n");

    render_test_info(&mut out, data);
    out.push_str(&format!(
        "## 摘要\n\n| 测试总数 | 越权 | 安全 | 错误 | 待判定 | 端点数 |\n|---|---|---|---|---|---|\n| {} | {} | {} | {} | {} | {} |\n\n",
        data.total_tests, data.escalated, data.safe, data.error, data.pending, data.endpoints.len()
    ));
    render_session_breakdown(&mut out, data);
    render_endpoint_list(&mut out, data, JudgmentResult::Escalated, "越权接口列表");
    render_endpoint_list(&mut out, data, JudgmentResult::NotEscalated, "安全接口列表");
    render_details(&mut out, data);
    render_cases(&mut out);
    out
}

fn render_test_info(out: &mut String, data: &ReportData) {
    let info = &data.test_info;
    let rows = [
        ("测试目标", info.target_name.as_str()),
        ("测试入口", info.target_entry.as_str()),
        ("测试时间段", info.time_range.as_str()),
        ("测试人员", info.tester.as_str()),
    ];
    let filled: Vec<_> = rows.iter().filter(|(_, value)| !value.is_empty()).collect();
    if filled.is_empty() {
        return;
    }
    out.push_str("## 测试信息\n\n| 项目 | 内容 |\n|---|---|\n");
    for (label, value) in filled {
        out.push_str(&format!("| {label} | {} |\n", value.replace('|', "\\|")));
    }
    if !data.screenshots.is_empty() {
        out.push_str("\n测试截图：\n\n");
        for (name, url) in &data.screenshots {
            out.push_str(&format!("![{name}]({url})\n\n"));
        }
    }
    out.push('\n');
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
    out.push_str("## 会话分布\n\n| 会话 | 越权 | 安全 | 错误 | 待判定 |\n|---|---|---|---|---|\n");
    for (name, counts) in breakdown {
        out.push_str(&format!(
            "| {} | {} | {} | {} | {} |\n",
            name, counts[0], counts[1], counts[2], counts[3]
        ));
    }
    out.push('\n');
}

fn render_endpoint_list(
    out: &mut String,
    data: &ReportData,
    judgment: JudgmentResult,
    title: &str,
) {
    out.push_str(&format!("## {title}\n\n"));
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
                "- `{}` {} — {}（相似度 {similarity}）\n",
                endpoint.target.method, endpoint.target.url, row.session_name
            ));
        }
    }
    if !any {
        out.push_str("（无）\n");
    }
    out.push('\n');
}

fn render_details(out: &mut String, data: &ReportData) {
    out.push_str("## 报文详情\n\n");
    for (index, endpoint) in data.endpoints.iter().enumerate() {
        out.push_str(&format!(
            "### api_{:02} `{}` {}（运行 #{} · {}）\n\n",
            index + 1,
            endpoint.target.method,
            endpoint.target.url,
            endpoint.run.id,
            endpoint.run.started_at.as_deref().unwrap_or(""),
        ));
        out.push_str("#### 原始基准 HTTP 数据 — 参考对照标准\n\n");
        out.push_str(&format!(
            "##### 请求\n\n```http\n{} {}\n{}\n```\n\n",
            endpoint.target.method, endpoint.target.url, endpoint.target.headers
        ));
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
            out.push_str(&format!("##### 响应\n\n```http\n{response}\n```\n\n"));
        }
        for row in &endpoint.rows {
            if row.is_baseline {
                continue;
            }
            render_row(out, endpoint, row);
        }
    }
}

fn render_row(out: &mut String, endpoint: &EndpointSection, row: &super::model::AuthzResult) {
    let similarity = row
        .similarity
        .map(|value| format!("{:.1}%", value * 100.0))
        .unwrap_or_else(|| "-".to_string());
    out.push_str(&format!(
        "#### {} HTTP 数据 {}\n\n",
        row.session_name,
        EndpointSection::judgment_label(row)
    ));
    if let Some(rule) = &row.matched_rule {
        out.push_str(&format!("- 命中规则：{rule}\n"));
    }
    out.push_str(&format!(
        "- 状态码：{}，相似度：{}，耗时：{}ms\n",
        row.status_code, similarity, row.duration_ms
    ));
    if !row.note.is_empty() {
        out.push_str(&format!("- 备注：{}\n", row.note));
    }
    out.push_str(&format!(
        "\n##### 请求\n\n```http\n{}\n\n{}\n```\n\n",
        row.request_headers,
        render_body(&row.request_body, false)
    ));
    out.push_str(&format!(
        "##### 响应\n\n```http\n{}\n\n{}\n```\n\n",
        row.response_headers,
        render_body(&row.response_body, row.body_truncated)
    ));
    out.push_str(&format!(
        "##### 复现命令 — cURL\n\n```bash\n{}\n```\n\n",
        endpoint.row_curl(row)
    ));
}

fn render_cases(out: &mut String) {
    out.push_str("## 越权测试用例参考\n\n| 编号 | 用例 | 说明 |\n|---|---|---|\n");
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
        out.push_str(&format!("| {id} | {name} | {desc} |\n"));
    }
    out.push('\n');
}

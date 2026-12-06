//! 报告数据收集与导出调度（对标 repeaterManger report 子系统）。
//! 支持 HTML（自包含单文件）与 Markdown；范围 = 每个目标最近一次已完成运行 或 指定运行。

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::Serialize;

use super::config::AuthzTestInfo;
use super::model::{AuthzResult, AuthzRun, AuthzTarget, JudgmentResult};
use super::{curl, AuthzService};

/// 报告范围：latest = 每个目标最近一次运行；run = 指定运行。
#[derive(Debug, Clone, Copy)]
pub enum ReportScope {
    LatestPerTarget,
    SingleRun(i64),
}

/// 报告数据（HTML/MD 渲染共用）。
pub struct ReportData {
    pub title: String,
    pub subtitle: String,
    pub generated_at: String,
    pub test_info: AuthzTestInfo,
    /// 截图（文件名, data-url）
    pub screenshots: Vec<(String, String)>,
    pub total_tests: i64,
    pub escalated: i64,
    pub safe: i64,
    pub error: i64,
    pub pending: i64,
    pub endpoints: Vec<EndpointSection>,
}

pub struct EndpointSection {
    pub target: AuthzTarget,
    pub run: AuthzRun,
    pub baseline: Option<AuthzResult>,
    pub rows: Vec<AuthzResult>,
    pub escalated: i64,
    pub safe: i64,
    pub error: i64,
}

impl EndpointSection {
    /// 判决显示名（对标参考 toDisplayName）。
    pub fn judgment_label(result: &AuthzResult) -> &'static str {
        match result.judgment {
            JudgmentResult::Escalated => "⚠ 越权",
            JudgmentResult::NotEscalated => "✔ 安全",
            JudgmentResult::Error => "✗ 错误",
            JudgmentResult::Pending => "待判定",
        }
    }

    /// 会话行的 cURL 复现命令。
    pub fn row_curl(&self, row: &AuthzResult) -> String {
        curl::build_curl(
            &self.target.method,
            &self.target.url,
            &row.request_headers,
            &row.request_body,
        )
    }
}

/// 正文渲染：可打印 UTF-8 文本直接展示，否则 base64；超长截断。
pub fn render_body(body: &[u8], truncated: bool) -> String {
    const LIMIT: usize = 64 * 1024;
    let (slice, cut) = if body.len() > LIMIT {
        (&body[..LIMIT], true)
    } else {
        (body, truncated)
    };
    let mut text = match std::str::from_utf8(slice) {
        Ok(text) => text.to_string(),
        Err(_) => format!("[二进制内容 base64]\n{}", STANDARD.encode(slice)),
    };
    if cut {
        text.push_str("\n... [已截断]");
    }
    text
}

/// 收集报告数据。
pub async fn collect(service: &AuthzService, scope: ReportScope) -> Result<ReportData, String> {
    let test_info = service.get_test_info().await?;
    let mut endpoints = Vec::new();
    let mut total = 0i64;
    let (mut escalated, mut safe, mut error, mut pending) = (0, 0, 0, 0);
    let runs: Vec<(AuthzTarget, AuthzRun)> = match scope {
        ReportScope::SingleRun(run_id) => {
            let run = service
                .db_runs(10000)
                .await?
                .into_iter()
                .find(|run| run.id == run_id)
                .ok_or_else(|| "运行不存在".to_string())?;
            let target = service
                .db_get_target(run.target_id)
                .await?
                .ok_or_else(|| "运行所属目标不存在".to_string())?;
            vec![(target, run)]
        }
        ReportScope::LatestPerTarget => {
            let targets = service.db_targets().await?;
            let runs = service.db_runs(10000).await?;
            let mut picked = Vec::new();
            for target in targets {
                // list_runs 按 id DESC，首个匹配即该目标最近一次
                if let Some(run) = runs.iter().find(|run| run.target_id == target.id) {
                    picked.push((target, run.clone()));
                }
            }
            picked
        }
    };
    for (target, run) in runs {
        let results = service.db_results(run.id).await?;
        let section = EndpointSection {
            baseline: results.iter().find(|row| row.is_baseline).cloned(),
            escalated: results
                .iter()
                .filter(|row| row.judgment == JudgmentResult::Escalated)
                .count() as i64,
            safe: results
                .iter()
                .filter(|row| row.judgment == JudgmentResult::NotEscalated)
                .count() as i64,
            error: results
                .iter()
                .filter(|row| row.judgment == JudgmentResult::Error)
                .count() as i64,
            rows: results,
            target,
            run,
        };
        total += section.rows.len() as i64;
        escalated += section.escalated;
        safe += section.safe;
        error += section.error;
        pending += section
            .rows
            .iter()
            .filter(|row| row.judgment == JudgmentResult::Pending)
            .count() as i64;
        endpoints.push(section);
    }
    Ok(ReportData {
        title: test_info.effective_title().to_string(),
        subtitle: test_info.report_subtitle.clone(),
        generated_at: chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        screenshots: embed_screenshots(&test_info.screenshots),
        test_info,
        total_tests: total,
        escalated,
        safe,
        error,
        pending,
        endpoints,
    })
}

/// 读取截图文件并转 data-url；缺失文件跳过。
fn embed_screenshots(paths: &[String]) -> Vec<(String, String)> {
    let mut output = Vec::new();
    for path in paths {
        let file = std::path::PathBuf::from(path);
        let Ok(bytes) = std::fs::read(&file) else {
            continue;
        };
        let mime = match file
            .extension()
            .and_then(|ext| ext.to_str())
            .map(str::to_ascii_lowercase)
            .as_deref()
        {
            Some("png") => "image/png",
            Some("gif") => "image/gif",
            Some("bmp") => "image/bmp",
            _ => "image/jpeg",
        };
        let name = file
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("screenshot")
            .to_string();
        output.push((
            name,
            format!("data:{mime};base64,{}", STANDARD.encode(bytes)),
        ));
    }
    output
}

/// 报告导出输出。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzReportOutput {
    pub content: String,
    pub suggested_name: String,
    pub endpoints: i64,
    pub tests: i64,
    pub escalated: i64,
}

impl AuthzService {
    /// 生成报告内容（format: "html" | "md"；run_id None = 每个目标最近一次运行）。
    pub async fn export_report(
        &self,
        format: &str,
        run_id: Option<i64>,
    ) -> Result<AuthzReportOutput, String> {
        let scope = match run_id {
            Some(id) => ReportScope::SingleRun(id),
            None => ReportScope::LatestPerTarget,
        };
        let data = collect(self, scope).await?;
        if data.endpoints.is_empty() {
            return Err("没有可导出的测试结果".to_string());
        }
        let (content, extension) = match format {
            "html" => (super::report_html::render(&data), "html"),
            "md" => (super::report_markdown::render(&data), "md"),
            other => return Err(format!("不支持的报告格式: {other}")),
        };
        let timestamp = chrono::Local::now().format("%Y%m%d_%H%M%S");
        Ok(AuthzReportOutput {
            content,
            suggested_name: format!("privilege_test_report_{timestamp}.{extension}"),
            endpoints: data.endpoints.len() as i64,
            tests: data.total_tests,
            escalated: data.escalated,
        })
    }
}

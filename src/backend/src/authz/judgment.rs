//! 三层判决引擎：对标 repeaterManger JudgmentEngine。
//! ①基准无效→ERROR；②空 Body 专项；③活跃规则组（AND/OR 混合）；
//! ④兜底：相似度阈值 + 状态码差异语义 + 体长比联合判决。

use super::judgment_conditions as conditions;
use super::model::JudgmentResult;
use super::rule_model::JudgmentRule;
use super::similarity;

const COLOR_RED: &str = "#ff0000";
const COLOR_GREEN: &str = "#008200";
const COLOR_ORANGE: &str = "#ff8c00";
const COLOR_YELLOW: &str = "#ffd200";

/// 判决输入。
pub(crate) struct JudgeInput<'a> {
    pub status_code: i64,
    pub response_headers: &'a str,
    pub response_body: &'a [u8],
    /// None 表示基准完全无效
    pub baseline_body: Option<&'a [u8]>,
    pub baseline_status: i64,
    pub baseline_content_type: Option<&'a str>,
    pub threshold: f64,
    pub response_time_ms: i64,
    /// 测试用户是否全字段空（匿名/未登录）
    pub all_fields_empty: bool,
    pub active_rule: Option<&'a JudgmentRule>,
    pub default_rule: Option<&'a JudgmentRule>,
}

/// 判决输出。
#[derive(Debug, Clone)]
pub(crate) struct JudgmentOutcome {
    pub result: JudgmentResult,
    pub color: Option<String>,
    pub note: String,
    pub similarity: f64,
    pub rule_name: Option<String>,
}

impl JudgmentOutcome {
    fn new(
        result: JudgmentResult,
        color: Option<&str>,
        note: impl Into<String>,
        similarity: f64,
        rule_name: Option<String>,
    ) -> Self {
        Self {
            result,
            color: color.map(str::to_string),
            note: note.into(),
            similarity,
            rule_name,
        }
    }
}

/// 三层判决入口。
pub(crate) fn judge(input: &JudgeInput) -> JudgmentOutcome {
    // 第 1 层：基准无效守卫
    if input.baseline_body.is_none() {
        if input.baseline_status <= 0 {
            return JudgmentOutcome::new(
                JudgmentResult::Error,
                None,
                "基准响应无效，无法进行判决",
                -1.0,
                None,
            );
        }
        return judge_with_empty_body(input, true, input.response_body.is_empty(), None);
    }

    let baseline_body = input.baseline_body.unwrap_or(&[]);
    let baseline_empty = baseline_body.is_empty();
    let current_empty = input.response_body.is_empty();

    // 空 Body 预处理：规则无 body 依赖条件时走专项判决
    if (baseline_empty || current_empty)
        && !conditions::has_body_dependent_condition(input.active_rule)
    {
        return judge_with_empty_body(input, baseline_empty, current_empty, None);
    }

    // 相似度：优先基准 Content-Type，回退测试用户响应头
    let similarity = {
        let content_type = input
            .baseline_content_type
            .or_else(|| extract_content_type(input.response_headers));
        similarity::similarity(input.response_body, baseline_body, content_type)
    };

    // 第 2 层：活跃规则组判决
    if let Some(rule) = input.active_rule {
        if rule.enabled && rule.is_valid() {
            return judge_with_active_rule(input, rule, similarity);
        }
    }

    // 第 3 层：兜底判决
    judge_default(input, similarity, input.threshold)
}

/// 活跃规则组判决：命中→ESCALATED；未命中→阈值兜底/默认规则安全网/默认判决。
fn judge_with_active_rule(
    input: &JudgeInput,
    rule: &JudgmentRule,
    similarity: f64,
) -> JudgmentOutcome {
    let body_text = String::from_utf8_lossy(input.response_body).into_owned();
    let ctx = conditions::ConditionContext {
        status_code: input.status_code,
        response_headers: input.response_headers,
        body_text: &body_text,
        similarity,
        response_time_ms: input.response_time_ms,
        response_body: input.response_body,
        baseline_body: input.baseline_body,
    };
    let effective = rule.effective_conditions();
    if conditions::evaluate_conditions(&effective, &ctx) {
        let note = if rule.success_note.is_empty() {
            format!("规则匹配: {}", rule.name)
        } else {
            rule.success_note.clone()
        };
        return JudgmentOutcome::new(
            JudgmentResult::Escalated,
            rule.success_color.as_deref().or(Some(COLOR_RED)),
            note,
            similarity,
            Some(rule.name.clone()),
        );
    }

    // 活跃规则组含 SIMILARITY GREATER_THAN 且实际更低：用该阈值兜底
    if let Some(active_threshold) = conditions::min_similarity_threshold(rule) {
        if similarity >= 0.0 && similarity < active_threshold {
            return judge_default(input, similarity, active_threshold);
        }
    } else if let Some(default_rule) = input.default_rule {
        // 默认相似度规则组安全网
        if default_rule.enabled && default_rule.is_valid() {
            let default_conditions = default_rule.effective_conditions();
            if conditions::evaluate_conditions(&default_conditions, &ctx) {
                let note = if default_rule.success_note.is_empty() {
                    format!("默认规则匹配: {}", default_rule.name)
                } else {
                    default_rule.success_note.clone()
                };
                return JudgmentOutcome::new(
                    JudgmentResult::Escalated,
                    default_rule.success_color.as_deref().or(Some(COLOR_RED)),
                    note,
                    similarity,
                    Some(default_rule.name.clone()),
                );
            }
        }
    }

    judge_default(input, similarity, input.threshold)
}

/// 兜底默认判决：相似度阈值 + 状态码差异语义 + 体长比。
fn judge_default(input: &JudgeInput, similarity: f64, threshold: f64) -> JudgmentOutcome {
    let baseline_status = input.baseline_status;
    let status_code = input.status_code;
    if similarity >= 0.0 {
        if similarity >= threshold {
            return JudgmentOutcome::new(
                JudgmentResult::Escalated,
                Some(COLOR_RED),
                format!(
                    "相似度{:.1}% >= 阈值{:.1}%，疑似越权",
                    similarity * 100.0,
                    threshold * 100.0
                ),
                similarity,
                None,
            );
        }
        let baseline_success = (200..300).contains(&baseline_status);
        let auth_failure = status_code == 401 || status_code == 403;
        let other_4xx = (400..500).contains(&status_code) && !auth_failure;
        if baseline_success && auth_failure {
            if input.all_fields_empty {
                return JudgmentOutcome::new(
                    JudgmentResult::NotEscalated,
                    Some(COLOR_GREEN),
                    format!("未登录用户被正确拒绝访问 ({status_code})"),
                    similarity,
                    None,
                );
            }
            return JudgmentOutcome::new(
                JudgmentResult::Pending,
                Some(COLOR_ORANGE),
                format!(
                    "状态码差异: 基准={baseline_status}(成功) → 测试={status_code}(认证失败)，疑似字段未配置或无权限"
                ),
                similarity,
                None,
            );
        }
        if baseline_success && other_4xx {
            return JudgmentOutcome::new(
                JudgmentResult::Pending,
                Some(COLOR_YELLOW),
                format!(
                    "状态码差异: 基准={baseline_status}(成功) → 测试={status_code}(客户端错误)，请检查响应内容"
                ),
                similarity,
                None,
            );
        }
        return JudgmentOutcome::new(
            JudgmentResult::NotEscalated,
            Some(COLOR_GREEN),
            format!(
                "相似度{:.1}% < 阈值{:.1}%，响应差异显著",
                similarity * 100.0,
                threshold * 100.0
            ),
            similarity,
            None,
        );
    }

    // 无法计算相似度：状态码 + 体长联合
    if status_code != baseline_status {
        return JudgmentOutcome::new(
            JudgmentResult::Pending,
            Some(COLOR_YELLOW),
            format!("状态码不同但无法计算相似度: 基准={baseline_status}, 当前={status_code}"),
            similarity,
            None,
        );
    }
    let current_len = input.response_body.len();
    let baseline_len = input.baseline_body.map_or(0, |body| body.len());
    if current_len > 0 && baseline_len > 0 {
        let ratio = current_len.min(baseline_len) as f64 / current_len.max(baseline_len) as f64;
        if ratio < 0.5 {
            return JudgmentOutcome::new(
                JudgmentResult::Pending,
                Some(COLOR_YELLOW),
                format!(
                    "无法计算相似度, 体长差异显著({:.1}%), 需人工确认",
                    ratio * 100.0
                ),
                similarity,
                None,
            );
        }
    }
    JudgmentOutcome::new(
        JudgmentResult::Pending,
        Some(COLOR_YELLOW),
        "无法计算相似度",
        similarity,
        None,
    )
}

/// 空 Body 专项判决。
fn judge_with_empty_body(
    input: &JudgeInput,
    baseline_empty: bool,
    current_empty: bool,
    _similarity: Option<f64>,
) -> JudgmentOutcome {
    let status_code = input.status_code;
    let baseline_status = input.baseline_status;
    let current_len = input.response_body.len();
    let baseline_len = input.baseline_body.map_or(0, |body| body.len());
    match (baseline_empty, current_empty) {
        (true, true) => {
            if status_code == baseline_status {
                JudgmentOutcome::new(
                    JudgmentResult::NotEscalated,
                    Some(COLOR_GREEN),
                    format!("双方body均为空,状态码相同({status_code}),被同等限制"),
                    -1.0,
                    None,
                )
            } else {
                JudgmentOutcome::new(
                    JudgmentResult::Pending,
                    Some(COLOR_YELLOW),
                    format!(
                        "双方body均为空,状态码不同(基准={baseline_status},测试={status_code}),需人工确认"
                    ),
                    -1.0,
                    None,
                )
            }
        }
        (true, false) => {
            if (200..400).contains(&status_code) {
                JudgmentOutcome::new(
                    JudgmentResult::Escalated,
                    Some(COLOR_RED),
                    format!("基线body为空但测试返回{current_len}字节,状态码{status_code},疑似越权"),
                    -1.0,
                    None,
                )
            } else {
                JudgmentOutcome::new(
                    JudgmentResult::NotEscalated,
                    Some(COLOR_GREEN),
                    format!("基线body为空,测试状态码{status_code},无越权迹象"),
                    -1.0,
                    None,
                )
            }
        }
        (false, true) => {
            if (400..500).contains(&status_code) {
                JudgmentOutcome::new(
                    JudgmentResult::NotEscalated,
                    Some(COLOR_GREEN),
                    format!("测试被拒绝(状态码{status_code}),无越权迹象"),
                    -1.0,
                    None,
                )
            } else if (200..300).contains(&status_code) {
                JudgmentOutcome::new(
                    JudgmentResult::NotEscalated,
                    Some(COLOR_GREEN),
                    format!("测试状态码{status_code}但body为空(如204),无越权迹象"),
                    -1.0,
                    None,
                )
            } else {
                JudgmentOutcome::new(
                    JudgmentResult::Pending,
                    Some(COLOR_YELLOW),
                    format!(
                        "基线body非空({baseline_len}字节),测试body为空,状态码{status_code},需人工确认"
                    ),
                    -1.0,
                    None,
                )
            }
        }
        _ => JudgmentOutcome::new(
            JudgmentResult::Pending,
            Some(COLOR_YELLOW),
            "空Body判决逻辑异常",
            -1.0,
            None,
        ),
    }
}

/// 从响应头文本提取 Content-Type。
fn extract_content_type(headers: &str) -> Option<&str> {
    for line in headers.lines() {
        let mut parts = line.splitn(2, ':');
        if parts
            .next()
            .is_some_and(|name| name.trim().eq_ignore_ascii_case("content-type"))
        {
            return parts.next().map(str::trim);
        }
    }
    None
}

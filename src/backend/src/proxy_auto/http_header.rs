use http::header::{HeaderName, HeaderValue};
use http::HeaderMap;

use super::compiled::CompiledHttpRule;
use super::config::MatchReplaceType;

enum HeaderOutcome {
    Keep,
    Remove,
    Replace(HeaderName, HeaderValue),
}

/// 逐条对「名称: 值」行应用规则：正则替换行内容、字面量按头名匹配；
/// 空匹配 = 新增头（替换内容须为「名称: 值」），空替换 = 删除头。
pub(crate) fn apply_header_rule(rule: &CompiledHttpRule, headers: &mut HeaderMap) -> bool {
    let expression = rule.rule.match_expression.as_str();
    if expression.is_empty() {
        return add_header(headers, rule.rule.replace_expression.trim());
    }
    let pairs: Vec<(HeaderName, HeaderValue)> = headers
        .iter()
        .map(|(name, value)| (name.clone(), value.clone()))
        .collect();
    let mut outcomes: Vec<HeaderOutcome> = Vec::with_capacity(pairs.len());
    let mut changed = false;
    for (name, value) in &pairs {
        let outcome = header_outcome(rule, name, value);
        if !matches!(outcome, HeaderOutcome::Keep) {
            changed = true;
        }
        outcomes.push(outcome);
    }
    if !changed {
        return false;
    }
    headers.clear();
    for ((name, value), outcome) in pairs.into_iter().zip(outcomes) {
        match outcome {
            HeaderOutcome::Keep | HeaderOutcome::Replace(_, _) => {
                let (name, value) = match outcome {
                    HeaderOutcome::Replace(new_name, new_value) => (new_name, new_value),
                    _ => (name, value),
                };
                headers.append(name, value);
            }
            HeaderOutcome::Remove => {}
        }
    }
    true
}

fn header_outcome(
    rule: &CompiledHttpRule,
    name: &HeaderName,
    value: &HeaderValue,
) -> HeaderOutcome {
    let expression = rule.rule.match_expression.as_str();
    match rule.rule.match_type {
        MatchReplaceType::Literal => {
            if expression.contains(':') {
                // Burp 预置 UA 规则按整行书写（"User-Agent: 值"）：与重建行精确比对。
                let value_str = value.to_str().unwrap_or_default();
                let canonical = canonical_header_name(name.as_str());
                let line = format!("{canonical}: {value_str}");
                let lower = format!("{name}: {value_str}");
                if expression != line && expression != lower {
                    return HeaderOutcome::Keep;
                }
                if rule.rule.replace_expression.is_empty() {
                    return HeaderOutcome::Remove;
                }
                return match parse_header_line(&rule.rule.replace_expression) {
                    Some((new_name, new_value)) => HeaderOutcome::Replace(new_name, new_value),
                    None => HeaderOutcome::Keep,
                };
            }
            if !name.as_str().eq_ignore_ascii_case(expression) {
                return HeaderOutcome::Keep;
            }
            if rule.rule.replace_expression.is_empty() {
                return HeaderOutcome::Remove;
            }
            match parse_header_line(&rule.rule.replace_expression) {
                Some((new_name, new_value)) => HeaderOutcome::Replace(new_name, new_value),
                None => HeaderOutcome::Keep,
            }
        }
        MatchReplaceType::Regex => {
            let Some(regex) = &rule.regex else {
                return HeaderOutcome::Keep;
            };
            // hyper 把头名规范为小写，而 Burp 预置规则按原始大小写书写：
            // 先按 canonical 大小写（User-Agent）匹配，再回退小写行。
            let value_str = value.to_str().unwrap_or_default();
            let canonical = canonical_header_name(name.as_str());
            let line = format!("{canonical}: {value_str}");
            let replaced = regex
                .replacen(&line, 1, rule.rule.replace_expression.as_str())
                .into_owned();
            let replaced = if replaced == line && canonical != name.as_str() {
                let lower = format!("{name}: {value_str}");
                let attempt = regex
                    .replacen(&lower, 1, rule.rule.replace_expression.as_str())
                    .into_owned();
                if attempt == lower {
                    return HeaderOutcome::Keep;
                }
                attempt
            } else if replaced == line {
                return HeaderOutcome::Keep;
            } else {
                replaced
            };
            if replaced.trim().is_empty() {
                return HeaderOutcome::Remove;
            }
            match parse_header_line(&replaced) {
                Some((new_name, new_value)) => HeaderOutcome::Replace(new_name, new_value),
                None => HeaderOutcome::Keep,
            }
        }
    }
}

/// user-agent → User-Agent（hyper 内部小写存储，试算与预置规则需要原始大小写行）。
fn canonical_header_name(name: &str) -> String {
    name.split('-')
        .map(|segment| {
            let mut chars = segment.chars();
            match chars.next() {
                Some(first) => first.to_ascii_uppercase().to_string() + chars.as_str(),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join("-")
}

/// 解析「名称: 值」；无冒号视为无法解析（保持原头不动）。
fn parse_header_line(line: &str) -> Option<(HeaderName, HeaderValue)> {
    let (name, value) = line.trim().split_once(':')?;
    let name = name.trim();
    if name.is_empty() {
        return None;
    }
    match (
        HeaderName::from_bytes(name.as_bytes()),
        HeaderValue::from_str(value.trim()),
    ) {
        (Ok(name), Ok(value)) => Some((name, value)),
        _ => None,
    }
}

fn add_header(headers: &mut HeaderMap, line: &str) -> bool {
    let Some((name, value)) = line.split_once(':') else {
        return false;
    };
    let (Ok(name), Ok(value)) = (
        HeaderName::from_bytes(name.trim().as_bytes()),
        HeaderValue::from_str(value.trim()),
    ) else {
        return false;
    };
    headers.append(name, value);
    true
}

#[cfg(test)]
#[path = "http_header_tests.rs"]
mod tests;

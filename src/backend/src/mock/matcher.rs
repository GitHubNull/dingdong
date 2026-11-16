//! Mock 规则匹配：五种 URL 匹配方式，方法可留空（忽略大小写），按优先级首条命中。

use regex::Regex;

use super::model::{MockConfig, MockMatchType, MockRule};

pub struct CompiledRule {
    pub rule: MockRule,
    pub regex: Option<Regex>,
}

/// 编译启用规则并按（priority, 原顺序）排序；正则按 helloMocker 语义做全匹配。
pub fn compile_rules(config: &MockConfig) -> Result<Vec<CompiledRule>, String> {
    let mut compiled: Vec<(usize, CompiledRule)> = Vec::new();
    for (index, rule) in config.rules.iter().enumerate() {
        if !rule.enabled {
            continue;
        }
        let regex = if rule.match_type == MockMatchType::Regex {
            Some(compile_pattern(&rule.pattern)?)
        } else {
            None
        };
        compiled.push((
            index,
            CompiledRule {
                rule: rule.clone(),
                regex,
            },
        ));
    }
    compiled.sort_by_key(|(index, rule)| (rule.rule.priority, *index));
    Ok(compiled.into_iter().map(|(_, rule)| rule).collect())
}

pub fn compile_pattern(pattern: &str) -> Result<Regex, String> {
    Regex::new(&format!(r"\A(?:{pattern})\z")).map_err(|error| error.to_string())
}

pub fn matches(rule: &CompiledRule, method: &str, url: &str) -> bool {
    if !rule.rule.enabled {
        return false;
    }
    if !rule.rule.method.is_empty() && !rule.rule.method.eq_ignore_ascii_case(method) {
        return false;
    }
    let pattern = rule.rule.pattern.as_str();
    match rule.rule.match_type {
        MockMatchType::Equals => url == pattern,
        MockMatchType::Contains => url.contains(pattern),
        MockMatchType::Regex => rule.regex.as_ref().is_some_and(|regex| regex.is_match(url)),
        MockMatchType::StartsWith => url.starts_with(pattern),
        MockMatchType::EndsWith => url.ends_with(pattern),
    }
}

pub fn find_match<'a>(
    rules: &'a [CompiledRule],
    method: &str,
    url: &str,
) -> Option<&'a CompiledRule> {
    rules.iter().find(|rule| matches(rule, method, url))
}

#[cfg(test)]
#[path = "matcher_tests.rs"]
mod tests;

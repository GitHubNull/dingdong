use super::advanced::{
    match_host, non_host_matches, parse_host_pattern, validate_advanced, Target,
};
use super::error::ScopeError;
use super::model::ScopeConfig;
use super::model::ScopeRule;

/// Matches without performing DNS. A domain URL matched against an advanced IP
/// rule returns `ScopeError::DnsRequired`; use `ScopeEvaluator` in that case.
pub fn is_in_scope(config: &ScopeConfig, url: &str) -> Result<bool, ScopeError> {
    config.validate()?;
    // WS 会话 URL 是 ws/wss 协议；Scope 只建模 http/https，
    // 按安全等级归一化后再比对（ws→http、wss→https）。
    let normalized;
    let url = if let Some(rest) = url.strip_prefix("ws://") {
        normalized = format!("http://{rest}");
        normalized.as_str()
    } else if let Some(rest) = url.strip_prefix("wss://") {
        normalized = format!("https://{rest}");
        normalized.as_str()
    } else {
        url
    };
    let target = Target::parse(url)?;

    for rule in config.excludes.iter().filter(|rule| rule.enabled) {
        if rule_matches(rule, config.advanced_control, &target)? {
            return Ok(false);
        }
    }

    for rule in config.includes.iter().filter(|rule| rule.enabled) {
        if rule_matches(rule, config.advanced_control, &target)? {
            return Ok(true);
        }
    }
    Ok(false)
}

pub(crate) fn validate_rule(rule: &ScopeRule, advanced: bool) -> Result<(), ScopeError> {
    if !rule.enabled {
        return Ok(());
    }
    if advanced {
        return validate_advanced(rule);
    }
    if rule.prefix.trim().is_empty() {
        return Err(ScopeError::InvalidConfig(
            "simple scope rule prefix cannot be empty".to_string(),
        ));
    }
    Target::parse(rule.prefix.trim()).map(|_| ())
}

pub(crate) fn rule_matches(
    rule: &ScopeRule,
    advanced: bool,
    target: &Target,
) -> Result<bool, ScopeError> {
    if advanced {
        // 前缀是规则的基础范围，高级字段只做额外收窄；前缀为空时退化为纯高级规则。
        if !rule.prefix.trim().is_empty() && !simple_rule_matches(rule, target)? {
            return Ok(false);
        }
        advanced_rule_matches(rule, target)
    } else {
        simple_rule_matches(rule, target)
    }
}

fn simple_rule_matches(rule: &ScopeRule, target: &Target) -> Result<bool, ScopeError> {
    let prefix = Target::parse(rule.prefix.trim())?;
    if target.scheme != prefix.scheme || target.port != prefix.port {
        return Ok(false);
    }
    if !host_matches(rule, &prefix.host, &target.host) {
        return Ok(false);
    }
    Ok(target.path.starts_with(&prefix.path))
}

fn host_matches(rule: &ScopeRule, expected: &str, actual: &str) -> bool {
    if actual == expected {
        return true;
    }
    rule.include_subdomains && actual.ends_with(&format!(".{expected}"))
}

fn advanced_rule_matches(rule: &ScopeRule, target: &Target) -> Result<bool, ScopeError> {
    if !non_host_matches(rule, target)? {
        return Ok(false);
    }
    let raw_host = rule.host_or_ip_range.trim();
    if raw_host.is_empty() {
        return Ok(true);
    }
    let pattern = parse_host_pattern(raw_host)?;
    match_host(&pattern, raw_host, target, None)
}

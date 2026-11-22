use regex::Regex;
use tracing::warn;

use super::config::{
    HttpMatchReplaceRule, MatchReplaceType, MiscConfig, ProxyAutoConfig, ResponseMods,
    WsMatchReplaceRule,
};
use super::tls::TlsMatcher;

/// 运行时编译快照：正则预编译，随配置保存原子重建。
#[derive(Clone)]
pub struct CompiledProxyAuto {
    pub response_mods: ResponseMods,
    pub http_rules: Vec<CompiledHttpRule>,
    pub http_only_in_scope: bool,
    pub ws_rules: Vec<CompiledWsRule>,
    pub ws_only_in_scope: bool,
    pub tls: TlsMatcher,
    pub tls_auto_add_on_failure: bool,
    pub tls_apply_to_out_of_scope: bool,
    pub misc: MiscConfig,
}

#[derive(Clone)]
pub struct CompiledHttpRule {
    pub rule: HttpMatchReplaceRule,
    pub regex: Option<Regex>,
}

#[derive(Clone)]
pub struct CompiledWsRule {
    pub rule: WsMatchReplaceRule,
    pub regex: Option<Regex>,
}

impl CompiledProxyAuto {
    pub fn compile(config: &ProxyAutoConfig) -> Self {
        Self {
            response_mods: config.response_mods,
            http_rules: compile_http_rules(&config.http_rules),
            http_only_in_scope: config.http_only_in_scope,
            ws_rules: compile_ws_rules(&config.ws_rules),
            ws_only_in_scope: config.ws_only_in_scope,
            tls: TlsMatcher::compile(&config.tls_passthrough),
            tls_auto_add_on_failure: config.tls_auto_add_on_failure,
            tls_apply_to_out_of_scope: config.tls_apply_to_out_of_scope,
            misc: config.misc,
        }
    }
}

fn compile_http_rules(rules: &[HttpMatchReplaceRule]) -> Vec<CompiledHttpRule> {
    rules
        .iter()
        .filter(|rule| rule.enabled)
        .map(|rule| {
            let regex = compile_regex(&rule.match_expression, &rule.match_type);
            CompiledHttpRule {
                rule: rule.clone(),
                regex,
            }
        })
        .collect()
}

fn compile_ws_rules(rules: &[WsMatchReplaceRule]) -> Vec<CompiledWsRule> {
    rules
        .iter()
        .filter(|rule| rule.enabled)
        .map(|rule| {
            let regex = compile_regex(&rule.match_expression, &rule.match_type);
            CompiledWsRule {
                rule: rule.clone(),
                regex,
            }
        })
        .collect()
}

fn compile_regex(expression: &str, match_type: &MatchReplaceType) -> Option<Regex> {
    if *match_type != MatchReplaceType::Regex {
        return None;
    }
    match Regex::new(expression) {
        Ok(regex) => Some(regex),
        Err(error) => {
            warn!(expression, %error, "跳过正则无效的代理自动化规则");
            None
        }
    }
}

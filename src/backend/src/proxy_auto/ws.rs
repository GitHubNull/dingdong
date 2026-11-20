use std::borrow::Cow;

use super::compiled::CompiledWsRule;
use super::config::MatchReplaceType;

/// 仅对文本帧生效（binary 帧由调用方跳过，避免破坏二进制数据）。
pub fn apply_ws_rules(
    rules: &[CompiledWsRule],
    client_to_server: bool,
    payload: &mut Vec<u8>,
    in_scope: bool,
    only_in_scope: bool,
) -> bool {
    if rules.is_empty() || (only_in_scope && !in_scope) {
        return false;
    }
    let Ok(text) = std::str::from_utf8(payload) else {
        return false;
    };
    let mut current = Cow::Borrowed(text);
    let mut changed = false;
    for rule in rules {
        if !rule.rule.direction.matches(client_to_server) {
            continue;
        }
        let replaced = replace_ws_text(rule, &current);
        if replaced != current {
            current = Cow::Owned(replaced.into_owned());
            changed = true;
        }
    }
    if changed {
        *payload = current.into_owned().into_bytes();
    }
    changed
}

fn replace_ws_text<'a>(rule: &CompiledWsRule, text: &'a str) -> Cow<'a, str> {
    match rule.rule.match_type {
        MatchReplaceType::Literal => {
            Cow::Owned(text.replace(&rule.rule.match_expression, &rule.rule.replace_expression))
        }
        MatchReplaceType::Regex => match &rule.regex {
            Some(regex) => regex.replace_all(text, rule.rule.replace_expression.as_str()),
            None => Cow::Borrowed(text),
        },
    }
}

#[cfg(test)]
#[path = "ws_tests.rs"]
mod tests;

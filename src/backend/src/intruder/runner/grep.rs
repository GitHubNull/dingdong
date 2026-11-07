//! grep match / grep payloads / auto-pause 的编译与判定（纯函数，可单测）。

use regex::{Regex, RegexBuilder};

use crate::dto::{AutoPauseConfig, AutoPauseMode, GrepConfig, GrepPayloadsConfig, MatchKind};
use crate::replay::ExecutedExchange;

/// 按 grep-match 配置编译表达式列表（启动期校验，正则无效即拒绝攻击）。
pub(crate) fn compile_matchers(cfg: &GrepConfig) -> Result<Vec<Regex>, String> {
    cfg.match_
        .iter()
        .map(|expr| build_matcher(expr, cfg.match_type, cfg.case_sensitive))
        .collect()
}

pub(crate) fn compile_auto_pause(cfg: &AutoPauseConfig) -> Result<Vec<Regex>, String> {
    if !cfg.enabled {
        return Ok(Vec::new());
    }
    cfg.expressions
        .iter()
        .map(|expr| build_matcher(expr, cfg.match_type, cfg.case_sensitive))
        .collect()
}

fn build_matcher(expr: &str, kind: MatchKind, case_sensitive: bool) -> Result<Regex, String> {
    let pattern = match kind {
        MatchKind::SimpleString => regex::escape(expr),
        MatchKind::Regex => expr.to_string(),
    };
    RegexBuilder::new(&pattern)
        .case_insensitive(!case_sensitive)
        .build()
        .map_err(|error| format!("表达式无效 {expr}: {error}"))
}

/// 参与匹配的响应文本：exclude_headers=true 时只看正文。
pub(crate) fn response_text(exchange: &ExecutedExchange, exclude_headers: bool) -> String {
    if exclude_headers {
        return String::from_utf8_lossy(&exchange.decoded_body).into_owned();
    }
    let mut text = String::with_capacity(256);
    for (name, value) in &exchange.response_headers {
        text.push_str(name);
        text.push_str(": ");
        text.push_str(value);
        text.push('\n');
    }
    text.push_str(&String::from_utf8_lossy(&exchange.decoded_body));
    text
}

pub(crate) fn run_matchers(regexes: &[Regex], text: &str) -> Vec<bool> {
    regexes.iter().map(|regex| regex.is_match(text)).collect()
}

/// Grep-Payloads：逐 payload 判定响应中是否回显了提交值。
/// match_pre_url_encoded=false 时按各 payload 集的 encoding 字符集编码后再匹配。
pub(crate) fn payload_hits(
    payloads: &[String],
    text: &str,
    cfg: &GrepPayloadsConfig,
    encode_chars: &[Option<&str>],
) -> Vec<bool> {
    let text = if cfg.case_sensitive {
        text.to_string()
    } else {
        text.to_lowercase()
    };
    payloads
        .iter()
        .enumerate()
        .map(|(index, payload)| {
            let mut value = payload.clone();
            if !cfg.match_pre_url_encoded {
                if let Some(chars) = encode_chars.get(index).copied().flatten() {
                    value = percent_encode_chars(value.as_bytes(), chars);
                }
            }
            if cfg.case_sensitive {
                text.contains(value.as_str())
            } else {
                text.contains(&value.to_lowercase())
            }
        })
        .collect()
}

/// auto-pause 判定：appears=任一表达式命中；missing=任一表达式缺失。
pub(crate) fn auto_pause_triggered(regexes: &[Regex], text: &str, mode: AutoPauseMode) -> bool {
    if regexes.is_empty() {
        return false;
    }
    match mode {
        AutoPauseMode::Appears => regexes.iter().any(|regex| regex.is_match(text)),
        AutoPauseMode::Missing => regexes.iter().any(|regex| !regex.is_match(text)),
    }
}

/// 按字符集百分号编码（payload encoding，与前端 percentEncode 对齐）。
pub(crate) fn percent_encode_chars(bytes: &[u8], chars: &str) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(bytes.len());
    for &byte in bytes {
        let ch = byte as char;
        if chars.contains(ch) {
            out.push('%');
            out.push(HEX[(byte >> 4) as usize] as char);
            out.push(HEX[(byte & 0x0F) as usize] as char);
        } else {
            out.push(ch);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::dto::{AutoPauseConfig, GrepConfig, MatchKind};

    fn grep_cfg(exprs: &[&str], kind: MatchKind, case_sensitive: bool) -> GrepConfig {
        GrepConfig {
            match_: exprs.iter().map(|expr| expr.to_string()).collect(),
            extract: Vec::new(),
            match_type: kind,
            case_sensitive,
            exclude_http_headers: false,
            max_capture_length: None,
        }
    }

    #[test]
    fn compiles_simple_string_case_insensitive_by_default() {
        let regexes = compile_matchers(&grep_cfg(&["Error"], MatchKind::SimpleString, false))
            .expect("compile");
        assert!(regexes[0].is_match("an ERROR occurred"));
        assert!(!regexes[0].is_match("all fine"));
    }

    #[test]
    fn compiles_regex_and_validates_invalid() {
        let regexes =
            compile_matchers(&grep_cfg(&["uid=\\d+"], MatchKind::Regex, true)).expect("compile");
        assert!(regexes[0].is_match("uid=42"));
        assert!(compile_matchers(&grep_cfg(&["(unclosed"], MatchKind::Regex, true)).is_err());
    }

    #[test]
    fn payload_hits_respect_case_and_encoding() {
        let cfg = GrepPayloadsConfig {
            enabled: true,
            case_sensitive: false,
            exclude_http_headers: false,
            match_pre_url_encoded: true,
        };
        let hits = payload_hits(&["AbC".to_string()], "xx abc yy", &cfg, &[]);
        assert_eq!(hits, vec![true]);

        let encoded_cfg = GrepPayloadsConfig {
            match_pre_url_encoded: false,
            ..cfg
        };
        let hits = payload_hits(
            &["a b".to_string()],
            "got a%20b here",
            &encoded_cfg,
            &[Some(" ")],
        );
        assert_eq!(hits, vec![true]);
    }

    #[test]
    fn auto_pause_modes() {
        let appears = compile_auto_pause(&AutoPauseConfig {
            enabled: true,
            mode: AutoPauseMode::Appears,
            expressions: vec!["boom".to_string()],
            match_type: MatchKind::SimpleString,
            case_sensitive: false,
        })
        .expect("compile");
        assert!(auto_pause_triggered(
            &appears,
            "it went boom",
            AutoPauseMode::Appears
        ));
        assert!(!auto_pause_triggered(
            &appears,
            "quiet",
            AutoPauseMode::Appears
        ));

        let missing = compile_auto_pause(&AutoPauseConfig {
            enabled: true,
            mode: AutoPauseMode::Missing,
            expressions: vec!["ok".to_string()],
            match_type: MatchKind::SimpleString,
            case_sensitive: false,
        })
        .expect("compile");
        assert!(auto_pause_triggered(
            &missing,
            "status fail",
            AutoPauseMode::Missing
        ));
        assert!(!auto_pause_triggered(
            &missing,
            "status ok",
            AutoPauseMode::Missing
        ));
    }

    #[test]
    fn encodes_only_configured_chars() {
        assert_eq!(percent_encode_chars(b"a b&c", " &"), "a%20b%26c");
        assert_eq!(percent_encode_chars(b"a=b", " "), "a=b");
    }
}

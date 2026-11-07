//! Payload 集展开与 processing 规则引擎（对标 Burp Intruder Payloads 页签）。

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use chrono::{DateTime, Duration, NaiveDate, TimeZone, Utc};
use serde::Deserialize;

use crate::dto::{PayloadKind, PayloadSetConfig, ProcessingRule, MAX_PAYLOAD_SET_SIZE};

fn str_vec(value: &serde_json::Value, key: &str) -> Vec<String> {
    value
        .get(key)
        .and_then(|items| serde_json::from_value::<Vec<String>>(items.clone()).ok())
        .unwrap_or_default()
}

fn usize_field(value: &serde_json::Value, key: &str, default: usize) -> usize {
    value
        .get(key)
        .and_then(serde_json::Value::as_u64)
        .map_or(default, |number| number as usize)
}

pub fn expand_set(set: &PayloadSetConfig) -> Result<Vec<String>, String> {
    let raw = expand_kind(set)?;
    let mut values: Vec<String> = raw
        .iter()
        .map(|value| apply_processing(value, &set.processing))
        .collect();
    // Payload encoding：对配置字符做百分号编码（在 processing 之后应用）。
    if let Some(chars) = &set.url_encode_chars {
        values = values
            .iter()
            .map(|value| percent_encode_chars(value.as_bytes(), chars))
            .collect();
    }
    Ok(values)
}

fn expand_kind(set: &PayloadSetConfig) -> Result<Vec<String>, String> {
    match set.kind {
        PayloadKind::SimpleList => Ok(str_vec(&set.config, "items")),
        PayloadKind::NullPayloads => {
            let count = usize_field(&set.config, "count", 1).min(MAX_PAYLOAD_SET_SIZE);
            Ok(vec![String::new(); count])
        }
        PayloadKind::Numbers => expand_numbers(&set.config),
        PayloadKind::Dates => expand_dates(&set.config),
        PayloadKind::BruteForcer => expand_brute_forcer(&set.config),
        PayloadKind::CaseModification => expand_case_modification(&set.config),
        PayloadKind::CharacterSubstitution => expand_character_substitution(&set.config),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NumbersConfig {
    from: i64,
    to: i64,
    step: i64,
    format: Option<String>,
}

fn expand_numbers(config: &serde_json::Value) -> Result<Vec<String>, String> {
    let config: NumbersConfig = serde_json::from_value(config.clone())
        .map_err(|error| format!("numbers payload 配置无效: {error}"))?;
    if config.step == 0 {
        return Err("numbers payload 的 step 不能为 0".to_string());
    }
    let ascending = config.to >= config.from;
    if (ascending && config.step < 0) || (!ascending && config.step > 0) {
        return Err("numbers payload 的 step 方向与 from/to 不一致".to_string());
    }
    let hex = config.format.as_deref() == Some("hex");
    let mut items = Vec::new();
    let mut current = config.from;
    let step = config.step;
    loop {
        if (ascending && current > config.to) || (!ascending && current < config.to) {
            break;
        }
        if items.len() >= MAX_PAYLOAD_SET_SIZE {
            return Err(format!(
                "numbers payload 超过上限 {MAX_PAYLOAD_SET_SIZE} 条"
            ));
        }
        items.push(if hex {
            format!("{:x}", current)
        } else {
            current.to_string()
        });
        current = current.saturating_add(step);
    }
    Ok(items)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DatesConfig {
    from: String,
    to: String,
    step_amount: Option<i64>,
    step_unit: Option<String>,
    format: Option<String>,
}

fn parse_date(text: &str) -> Result<DateTime<Utc>, String> {
    if let Ok(parsed) = DateTime::parse_from_rfc3339(text) {
        return Ok(parsed.with_timezone(&Utc));
    }
    NaiveDate::parse_from_str(text, "%Y-%m-%d")
        .map(|date| match date.and_hms_opt(0, 0, 0) {
            Some(naive) => Utc.from_utc_datetime(&naive),
            None => Utc::now(),
        })
        .map_err(|error| format!("无法解析日期 {text}: {error}"))
}

fn expand_dates(config: &serde_json::Value) -> Result<Vec<String>, String> {
    let config: DatesConfig = serde_json::from_value(config.clone())
        .map_err(|error| format!("dates payload 配置无效: {error}"))?;
    let from = parse_date(&config.from)?;
    let to = parse_date(&config.to)?;
    let amount = config.step_amount.unwrap_or(1);
    if amount <= 0 {
        return Err("dates payload 的 stepAmount 必须大于 0".to_string());
    }
    let step = match config.step_unit.as_deref().unwrap_or("days") {
        "minutes" => Duration::minutes(amount),
        "hours" => Duration::hours(amount),
        "days" => Duration::days(amount),
        other => return Err(format!("未知的 stepUnit: {other}")),
    };
    let format = config.format.unwrap_or_else(|| "%Y-%m-%d".to_string());
    let mut items = Vec::new();
    let mut current = from;
    loop {
        if current > to {
            break;
        }
        if items.len() >= MAX_PAYLOAD_SET_SIZE {
            return Err(format!("dates payload 超过上限 {MAX_PAYLOAD_SET_SIZE} 条"));
        }
        items.push(current.format(&format).to_string());
        current += step;
    }
    Ok(items)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct BruteForcerConfig {
    charset: String,
    min_length: usize,
    max_length: usize,
}

fn expand_brute_forcer(config: &serde_json::Value) -> Result<Vec<String>, String> {
    let config: BruteForcerConfig = serde_json::from_value(config.clone())
        .map_err(|error| format!("bruteForcer payload 配置无效: {error}"))?;
    if config.charset.is_empty() {
        return Err("bruteForcer payload 的 charset 不能为空".to_string());
    }
    if config.min_length == 0 || config.max_length < config.min_length {
        return Err("bruteForcer payload 的长度范围无效".to_string());
    }
    let chars: Vec<char> = config.charset.chars().collect();
    let mut items = Vec::new();
    for length in config.min_length..=config.max_length {
        let total = chars.len().saturating_pow(length as u32);
        if items.len() + total > MAX_PAYLOAD_SET_SIZE {
            return Err(format!(
                "bruteForcer payload 组合数超过上限 {MAX_PAYLOAD_SET_SIZE} 条（charset {} 长度 {length}）",
                chars.len()
            ));
        }
        let mut indexes = vec![0usize; length];
        loop {
            items.push(indexes.iter().map(|&i| chars[i]).collect());
            let mut position = length;
            loop {
                if position == 0 {
                    break;
                }
                position -= 1;
                indexes[position] += 1;
                if indexes[position] < chars.len() {
                    break;
                }
                indexes[position] = 0;
                if position == 0 {
                    position = usize::MAX;
                    break;
                }
            }
            if position == usize::MAX {
                break;
            }
        }
    }
    Ok(items)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CaseModificationConfig {
    items: Vec<String>,
    mode: String,
}

fn expand_case_modification(config: &serde_json::Value) -> Result<Vec<String>, String> {
    let config: CaseModificationConfig = serde_json::from_value(config.clone())
        .map_err(|error| format!("caseModification payload 配置无效: {error}"))?;
    let convert = |item: &str| -> String {
        match config.mode.as_str() {
            "lower" => item.to_lowercase(),
            "upper" => item.to_uppercase(),
            "properName" => {
                let mut chars = item.chars().collect::<Vec<_>>();
                let mut boundary = true;
                for ch in chars.iter_mut() {
                    if ch.is_alphanumeric() {
                        *ch = if boundary {
                            ch.to_uppercase().next().unwrap_or(*ch)
                        } else {
                            ch.to_lowercase().next().unwrap_or(*ch)
                        };
                        boundary = false;
                    } else {
                        boundary = true;
                    }
                }
                chars.into_iter().collect()
            }
            "alternateCase" => item
                .chars()
                .enumerate()
                .map(|(index, ch)| {
                    if index % 2 == 0 {
                        ch.to_lowercase().next().unwrap_or(ch)
                    } else {
                        ch.to_uppercase().next().unwrap_or(ch)
                    }
                })
                .collect(),
            _ => item.to_string(),
        }
    };
    Ok(config.items.iter().map(|item| convert(item)).collect())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CharacterSubstitutionConfig {
    items: Vec<String>,
    pairs: Vec<[String; 2]>,
}

fn expand_character_substitution(config: &serde_json::Value) -> Result<Vec<String>, String> {
    let config: CharacterSubstitutionConfig = serde_json::from_value(config.clone())
        .map_err(|error| format!("characterSubstitution payload 配置无效: {error}"))?;
    Ok(config
        .items
        .iter()
        .map(|item| {
            let mut value = item.clone();
            for pair in &config.pairs {
                value = value.replace(&pair[0], &pair[1]);
            }
            value
        })
        .collect())
}

pub fn apply_processing(value: &str, rules: &[ProcessingRule]) -> String {
    let mut result = value.to_string();
    for rule in rules {
        if !rule.enabled {
            continue;
        }
        let arg = |index: usize| rule.args.get(index).cloned().unwrap_or_default();
        match rule.rule_type {
            crate::dto::ProcessingRuleType::Prefix => result = format!("{}{}", arg(0), result),
            crate::dto::ProcessingRuleType::Suffix => result = format!("{}{}", result, arg(0)),
            crate::dto::ProcessingRuleType::Replace => {
                result = result.replace(&arg(0), &arg(1));
            }
            crate::dto::ProcessingRuleType::Urlencode => {
                result = percent_encode(result.as_bytes());
            }
            crate::dto::ProcessingRuleType::Base64encode => {
                result = STANDARD.encode(result.as_bytes());
            }
            crate::dto::ProcessingRuleType::Base64decode => {
                result = STANDARD
                    .decode(result.as_bytes())
                    .map_or(result, |bytes| String::from_utf8_lossy(&bytes).into_owned());
            }
        }
    }
    result
}

fn percent_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(bytes.len());
    for &byte in bytes {
        let keep = byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~');
        if keep {
            out.push(byte as char);
        } else {
            out.push('%');
            out.push(HEX[(byte >> 4) as usize] as char);
            out.push(HEX[(byte & 0xf) as usize] as char);
        }
    }
    out
}

fn percent_encode_chars(bytes: &[u8], chars: &str) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(bytes.len());
    for &byte in bytes {
        if chars.contains(byte as char) {
            out.push('%');
            out.push(HEX[(byte >> 4) as usize] as char);
            out.push(HEX[(byte & 0xf) as usize] as char);
        } else {
            out.push(byte as char);
        }
    }
    out
}

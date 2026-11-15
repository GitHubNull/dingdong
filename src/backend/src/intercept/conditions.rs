use std::collections::HashMap;

use serde_json::Value;
use url::Url;

pub fn header_value<'a>(headers: &'a HashMap<String, String>, name: &str) -> Option<&'a str> {
    headers
        .iter()
        .find(|(key, _)| key.eq_ignore_ascii_case(name))
        .map(|(_, value)| value.as_str())
}

pub fn cookie_values(headers: &HashMap<String, String>, want_value: bool) -> Vec<String> {
    let mut values = Vec::new();
    for (name, raw) in headers {
        if !name.eq_ignore_ascii_case("cookie") {
            continue;
        }
        for part in raw.split(';') {
            let (key, value) = part.split_once('=').unwrap_or((part, ""));
            let candidate = if want_value { value } else { key };
            let candidate = candidate.trim();
            if !candidate.is_empty() {
                values.push(candidate.to_string());
            }
        }
    }
    values
}

pub fn header_lines(headers: &HashMap<String, String>) -> Vec<String> {
    headers
        .iter()
        .map(|(name, value)| format!("{name}: {value}"))
        .collect()
}

pub fn body_text(body: &[u8]) -> String {
    String::from_utf8_lossy(body).to_string()
}

pub fn file_extension(url: &str) -> String {
    let path = Url::parse(url)
        .map(|url| url.path().to_string())
        .unwrap_or_else(|_| url.split(['?', '#']).next().unwrap_or("").to_string());
    path.rsplit('/')
        .next()
        .and_then(|name| name.rsplit_once('.'))
        .map(|(_, extension)| extension.to_string())
        .unwrap_or_default()
}

pub fn param_pairs(url: &str, content_type: &str, body: &[u8]) -> Vec<(String, String)> {
    let mut pairs = Vec::new();
    if let Ok(parsed) = Url::parse(url) {
        pairs.extend(
            parsed
                .query_pairs()
                .map(|(key, value)| (key.into_owned(), value.into_owned())),
        );
    }
    let lowered = content_type.to_ascii_lowercase();
    if lowered.contains("application/x-www-form-urlencoded") {
        pairs.extend(
            url::form_urlencoded::parse(body)
                .map(|(key, value)| (key.into_owned(), value.into_owned())),
        );
    } else if lowered.contains("multipart/form-data") {
        pairs.extend(multipart_pairs(content_type, body));
    } else if lowered.contains("json") {
        if let Ok(value) = serde_json::from_slice::<Value>(body) {
            flatten_json("", &value, &mut pairs);
        }
    }
    pairs
}

fn multipart_pairs(content_type: &str, body: &[u8]) -> Vec<(String, String)> {
    let boundary = content_type
        .split(';')
        .find_map(|part| part.trim().strip_prefix("boundary="))
        .map(|value| value.trim_matches('"'));
    let Some(boundary) = boundary else {
        return Vec::new();
    };
    let marker = format!("--{boundary}");
    let text = String::from_utf8_lossy(body);
    let mut pairs = Vec::new();
    for part in text.split(&marker) {
        let part = part.trim_start_matches("\r\n");
        if part.starts_with("--") {
            break;
        }
        let Some((head, value)) = part.split_once("\r\n\r\n") else {
            continue;
        };
        let Some(disposition) = head.lines().find(|line| {
            line.to_ascii_lowercase()
                .starts_with("content-disposition:")
        }) else {
            continue;
        };
        let name = disposition
            .split(';')
            .find_map(|item| item.trim().strip_prefix("name="))
            .map(|value| value.trim_matches('"'));
        let Some(name) = name.filter(|name| !name.is_empty()) else {
            continue;
        };
        let value = value.strip_suffix("\r\n").unwrap_or(value);
        pairs.push((name.to_string(), value.to_string()));
    }
    pairs
}

fn flatten_json(prefix: &str, value: &Value, output: &mut Vec<(String, String)>) {
    match value {
        Value::Object(map) => {
            for (key, value) in map {
                let name = if prefix.is_empty() {
                    key.clone()
                } else {
                    format!("{prefix}.{key}")
                };
                flatten_json(&name, value, output);
            }
        }
        Value::Array(items) => {
            for (index, value) in items.iter().enumerate() {
                flatten_json(&format!("{prefix}[{index}]"), value, output);
            }
        }
        Value::Null => output.push((prefix.to_string(), String::new())),
        Value::String(text) => output.push((prefix.to_string(), text.clone())),
        other => output.push((prefix.to_string(), other.to_string())),
    }
}

#[cfg(test)]
#[path = "conditions_tests.rs"]
mod tests;

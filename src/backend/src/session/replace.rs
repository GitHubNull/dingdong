//! 会话字段替换引擎：对齐参考 SessionReplacementHandler 的五位置语义。
//! Header 有则改无则增（忽略大小写）；JSON/XML/URL 编码/multipart 按
//! Content-Type 判定，不匹配跳过；失败静默保留原报文。

use std::collections::HashMap;

use tracing::warn;

use super::json_path;
use super::model::{SessionField, SessionLocation, UserSession};
use super::xml_path;

/// 依次应用会话字段；返回实际生效的字段数（值非空且位置适用并写入成功）。
pub fn apply_session(
    session: &UserSession,
    headers: &mut HashMap<String, String>,
    body: &mut Vec<u8>,
) -> usize {
    let mut applied = 0usize;
    for field in &session.fields {
        if field.value.is_empty() {
            continue;
        }
        let changed = match field.location {
            SessionLocation::Header => {
                set_header(headers, &field.name, &field.value);
                true
            }
            SessionLocation::BodyJson => {
                if content_type_contains(headers, &["application/json"]) {
                    replace_text_body(body, |text| {
                        json_path::set_value(text, &field.path, &field.value)
                    })
                } else {
                    false
                }
            }
            SessionLocation::BodyXml => {
                if content_type_contains(headers, &["application/xml", "text/xml"]) {
                    replace_text_body(body, |text| {
                        xml_path::set_value(text, &field.path, &field.value)
                    })
                } else {
                    false
                }
            }
            SessionLocation::BodyUrlencoded => {
                if content_type_contains(headers, &["application/x-www-form-urlencoded"]) {
                    replace_form_body(body, field)
                } else {
                    false
                }
            }
            SessionLocation::BodyForm => {
                if content_type_contains(headers, &["multipart/form-data"]) {
                    replace_multipart_body(headers, body, field)
                } else if content_type_contains(headers, &["application/x-www-form-urlencoded"]) {
                    replace_form_body(body, field)
                } else {
                    false
                }
            }
        };
        if changed {
            applied += 1;
        } else {
            tracing::debug!(
                session = %session.name,
                field = %field.name,
                location = field.location.label(),
                "会话字段未生效"
            );
        }
    }
    applied
}

fn set_header(headers: &mut HashMap<String, String>, name: &str, value: &str) {
    if let Some(existing) = headers
        .keys()
        .find(|key| key.eq_ignore_ascii_case(name))
        .cloned()
    {
        headers.insert(existing, value.to_string());
    } else {
        headers.insert(name.to_string(), value.to_string());
    }
}

fn content_type(headers: &HashMap<String, String>) -> Option<String> {
    headers
        .iter()
        .find(|(name, _)| name.eq_ignore_ascii_case("content-type"))
        .map(|(_, value)| value.clone())
}

fn content_type_contains(headers: &HashMap<String, String>, needles: &[&str]) -> bool {
    content_type(headers)
        .map(|value| {
            let lower = value.to_ascii_lowercase();
            needles.iter().any(|needle| lower.contains(needle))
        })
        .unwrap_or(false)
}

fn replace_text_body(body: &mut Vec<u8>, update: impl FnOnce(&str) -> Option<String>) -> bool {
    if body.is_empty() {
        return false;
    }
    let Ok(text) = std::str::from_utf8(body) else {
        return false;
    };
    match update(text) {
        Some(updated) if updated != text => {
            *body = updated.into_bytes();
            true
        }
        _ => false,
    }
}

fn replace_form_body(body: &mut Vec<u8>, field: &SessionField) -> bool {
    if body.is_empty() {
        return false;
    }
    let Ok(text) = std::str::from_utf8(body) else {
        return false;
    };
    let updated = replace_form_field(text, &field.path, &field.value);
    if updated != text {
        *body = updated.into_bytes();
        true
    } else {
        false
    }
}

fn replace_multipart_body(
    headers: &HashMap<String, String>,
    body: &mut Vec<u8>,
    field: &SessionField,
) -> bool {
    let Some(content_type) = content_type(headers) else {
        return false;
    };
    let Some(boundary) = extract_boundary(&content_type) else {
        warn!(
            field = %field.name,
            "multipart 替换失败: 无法从 Content-Type 提取 boundary"
        );
        return false;
    };
    if body.is_empty() {
        return false;
    }
    let updated = replace_multipart_field(body, &boundary, &field.path, &field.value);
    if updated != body[..] {
        *body = updated;
        true
    } else {
        false
    }
}

pub(crate) fn extract_boundary(content_type: &str) -> Option<String> {
    let lower = content_type.to_ascii_lowercase();
    let index = lower.find("boundary=")?;
    let remaining = &content_type[index + "boundary=".len()..];
    let boundary = if let Some(quoted) = remaining.strip_prefix('"') {
        match quoted.find('"') {
            Some(end) => &quoted[..end],
            None => quoted,
        }
    } else {
        match remaining.find(';') {
            Some(end) => &remaining[..end],
            None => remaining,
        }
    };
    let boundary = boundary.trim();
    (!boundary.is_empty()).then(|| boundary.to_string())
}

fn replace_multipart_field(
    body: &[u8],
    boundary: &str,
    field_name: &str,
    new_value: &str,
) -> Vec<u8> {
    let delimiter = format!("--{boundary}").into_bytes();
    let closing = format!("--{boundary}--").into_bytes();
    let Some(closing_idx) = find_bytes(body, &closing, 0) else {
        return body.to_vec();
    };
    let mut result: Vec<u8> = Vec::with_capacity(body.len() + new_value.len());
    let mut replaced = false;
    let mut search_start = 0usize;
    while search_start < closing_idx {
        let Some(part_start) = find_bytes(body, &delimiter, search_start) else {
            break;
        };
        if part_start > closing_idx {
            return body.to_vec();
        }
        let mut delimiter_end = part_start + delimiter.len();
        while delimiter_end < body.len()
            && (body[delimiter_end] == b'\r' || body[delimiter_end] == b'\n')
        {
            delimiter_end += 1;
        }
        if delimiter_end > closing_idx {
            return body.to_vec();
        }
        let next_delimiter = find_bytes(body, &delimiter, delimiter_end)
            .filter(|position| *position <= closing_idx)
            .unwrap_or(closing_idx);
        let part = &body[delimiter_end..next_delimiter];
        if contains_part_field_name(part, field_name) {
            let replaced_part = replace_part_value(part, new_value);
            result.extend_from_slice(&delimiter);
            result.extend_from_slice(b"\r\n");
            result.extend_from_slice(&replaced_part);
            replaced = true;
        } else {
            result.extend_from_slice(&body[part_start..next_delimiter]);
        }
        search_start = next_delimiter;
    }
    result.extend_from_slice(&body[closing_idx..]);
    if !replaced {
        if let Some(position) = find_bytes(&result, &closing, 0) {
            let mut new_part = Vec::new();
            new_part.extend_from_slice(&delimiter);
            new_part.extend_from_slice(b"\r\nContent-Disposition: form-data; name=\"");
            new_part.extend_from_slice(field_name.as_bytes());
            new_part.extend_from_slice(b"\"\r\n\r\n");
            new_part.extend_from_slice(new_value.as_bytes());
            new_part.extend_from_slice(b"\r\n");
            let mut output = Vec::with_capacity(result.len() + new_part.len());
            output.extend_from_slice(&result[..position]);
            output.extend_from_slice(&new_part);
            output.extend_from_slice(&result[position..]);
            return output;
        }
    }
    result
}

fn contains_part_field_name(part: &[u8], field_name: &str) -> bool {
    let header_end = match find_bytes(part, b"\r\n\r\n", 0) {
        Some(index) => index,
        None => match find_bytes(part, b"\n\n", 0) {
            Some(index) => index,
            None => return false,
        },
    };
    let pattern = format!("name=\"{field_name}\"");
    find_bytes(&part[..header_end], pattern.as_bytes(), 0).is_some()
}

fn replace_part_value(part: &[u8], new_value: &str) -> Vec<u8> {
    let (header_end, line_sep): (usize, &[u8]) = match find_bytes(part, b"\r\n\r\n", 0) {
        Some(index) => (index, b"\r\n"),
        None => match find_bytes(part, b"\n\n", 0) {
            Some(index) => (index, b"\n"),
            None => return part.to_vec(),
        },
    };
    let mut out = Vec::with_capacity(header_end + new_value.len() + 8);
    out.extend_from_slice(&part[..header_end]);
    out.extend_from_slice(line_sep);
    out.extend_from_slice(line_sep);
    out.extend_from_slice(new_value.as_bytes());
    out.extend_from_slice(b"\r\n");
    out
}

fn find_bytes(haystack: &[u8], needle: &[u8], from: usize) -> Option<usize> {
    if needle.is_empty() || from > haystack.len() {
        return None;
    }
    haystack[from..]
        .windows(needle.len())
        .position(|window| window == needle)
        .map(|position| position + from)
}

fn replace_form_field(body: &str, field_name: &str, new_value: &str) -> String {
    if field_name.is_empty() {
        return body.to_string();
    }
    let mut pairs: Vec<&str> = body.split('&').collect();
    while pairs.last().is_some_and(|pair| pair.is_empty()) {
        pairs.pop();
    }
    let encoded = encode_form_value(new_value);
    let mut result = String::with_capacity(body.len() + encoded.len());
    let mut found = false;
    for pair in pairs {
        if !result.is_empty() {
            result.push('&');
        }
        match pair.find('=') {
            Some(eq) if eq > 0 => {
                let name = &pair[..eq];
                if name == field_name {
                    result.push_str(name);
                    result.push('=');
                    result.push_str(&encoded);
                    found = true;
                } else {
                    result.push_str(pair);
                }
            }
            _ => result.push_str(pair),
        }
    }
    if !found {
        if !result.is_empty() {
            result.push('&');
        }
        result.push_str(field_name);
        result.push('=');
        result.push_str(&encoded);
    }
    result
}

fn encode_form_value(value: &str) -> String {
    url::form_urlencoded::byte_serialize(value.as_bytes())
        .collect::<String>()
        .replace("%20", "+")
}

#[cfg(test)]
#[path = "replace_tests.rs"]
mod tests;

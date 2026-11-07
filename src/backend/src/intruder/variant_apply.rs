//! 变体应用：按位置把 payload 值 splice 进结构化请求字段（从后往前，规避偏移漂移）。

use std::collections::HashMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::{json, Value};

use crate::dto::{IntruderBaseRequest, IntruderPosition};

/// 按变体替换位置：同一字段内按 start 从后往前 splice，规避偏移漂移。
/// 位置偏移为字段值 UTF-8 字节偏移。
pub(super) fn apply_variant(
    base: &IntruderBaseRequest,
    positions: &[IntruderPosition],
    variant: &[(usize, String)],
) -> Result<Value, String> {
    let mut method = base.method.clone();
    let mut url = base.url.clone();
    let mut headers = base.headers.clone();
    let mut body = base.body_bytes()?;

    let mut by_field: HashMap<&str, Vec<(usize, usize, &str)>> = HashMap::new();
    for (position_index, value) in variant {
        let position = positions
            .get(*position_index)
            .ok_or_else(|| "位置下标越界".to_string())?;
        by_field.entry(position.field.as_str()).or_default().push((
            position.start,
            position.end,
            value.as_str(),
        ));
    }

    for (field, mut edits) in by_field {
        edits.sort_by_key(|edit| std::cmp::Reverse(edit.0));
        match field {
            "method" => {
                for (start, end, value) in edits {
                    method = splice_str(&method, start, end, value)?;
                }
            }
            "url" => {
                for (start, end, value) in edits {
                    url = splice_str(&url, start, end, value)?;
                }
            }
            "body" => {
                for (start, end, value) in edits {
                    body = splice_bytes(&body, start, end, value.as_bytes())?;
                }
            }
            _ => {
                let name = &field["header:".len()..];
                let Some(key) = headers
                    .keys()
                    .find(|key| key.eq_ignore_ascii_case(name))
                    .cloned()
                else {
                    return Err(format!("请求头不存在: {name}"));
                };
                for (start, end, value) in edits {
                    let current = headers.get(&key).cloned().unwrap_or_default();
                    let next = splice_str(&current, start, end, value)?;
                    headers.insert(key.clone(), next);
                }
            }
        }
    }

    Ok(json!({
        "method": method,
        "url": url,
        "headers": headers,
        "body_base64": STANDARD.encode(&body),
    }))
}

/// 按 raw 位置替换干净模板中的任意字节，再解析为执行请求。
pub(super) fn apply_variant_raw(
    template: &str,
    positions: &[IntruderPosition],
    variant: &[(usize, String)],
) -> Result<Value, String> {
    let mut edits: Vec<(usize, usize, &str)> = Vec::with_capacity(variant.len());
    for (position_index, value) in variant {
        let position = positions
            .get(*position_index)
            .ok_or_else(|| "位置下标越界".to_string())?;
        if position.field != "raw" {
            return Err("raw 模板模式只接受 raw 位置".to_string());
        }
        edits.push((position.start, position.end, value.as_str()));
    }
    edits.sort_by_key(|edit| std::cmp::Reverse(edit.0));
    let mut bytes = template.as_bytes().to_vec();
    for (start, end, value) in edits {
        bytes = splice_bytes(&bytes, start, end, value.as_bytes())?;
    }
    let text = String::from_utf8(bytes).map_err(|_| "替换结果不是合法 UTF-8 文本".to_string())?;
    let parsed =
        super::raw_template::parse(&text).map_err(|error| format!("模板解析失败: {error}"))?;
    Ok(super::raw_template::to_execution_json(&parsed, false))
}

fn splice_str(
    original: &str,
    start: usize,
    end: usize,
    replacement: &str,
) -> Result<String, String> {
    let bytes = splice_bytes(original.as_bytes(), start, end, replacement.as_bytes())?;
    String::from_utf8(bytes).map_err(|_| "替换结果不是合法 UTF-8 文本".to_string())
}

fn splice_bytes(
    original: &[u8],
    start: usize,
    end: usize,
    replacement: &[u8],
) -> Result<Vec<u8>, String> {
    if start > end || end > original.len() {
        return Err(format!(
            "位置偏移超出字段长度: [{start}..{end}] > {}",
            original.len()
        ));
    }
    let mut result = Vec::with_capacity(original.len() - (end - start) + replacement.len());
    result.extend_from_slice(&original[..start]);
    result.extend_from_slice(replacement);
    result.extend_from_slice(&original[end..]);
    Ok(result)
}

//! 权限测试专用的会话应用：非空字段替换（复用会话替换引擎），
//! 空值字段按「移除语义」处理（对标 repeaterManger FieldReplacementEngine）。
//! 移除支持：Header 删行、JSON 删属性、urlencoded 删字段、XML 清空节点文本；
//! multipart 字段移除为已知简化（跳过）。

use std::collections::HashMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::Value;

use crate::replay::parse::{parse_headers, replay_body_bytes};
use crate::session::{json_path, replace, xml_path, SessionLocation, UserSession};

/// 应用结果：改写后的请求快照。
pub(crate) struct AppliedSnapshot {
    pub request: Value,
}

/// 应用会话到请求快照：先整体替换（空值自动跳过），再对空值字段做移除。
pub(crate) fn apply_for_authz(
    session: &UserSession,
    request_data: &Value,
) -> Result<AppliedSnapshot, String> {
    let mut headers = parse_headers(request_data.get("headers"));
    let mut body = replay_body_bytes(request_data)?;

    replace::apply_session(session, &mut headers, &mut body);
    for field in &session.fields {
        if !field.value.is_empty() {
            continue;
        }
        remove_field(
            field.location,
            &field.name,
            &field.path,
            &mut headers,
            &mut body,
        );
    }

    let mut updated = request_data.clone();
    match serde_json::to_value(&headers) {
        Ok(map) => {
            if request_data
                .get("headers")
                .is_some_and(|value| value.is_string())
            {
                updated["headers"] = Value::String(map.to_string());
            } else {
                updated["headers"] = map;
            }
        }
        Err(error) => return Err(format!("序列化请求头失败: {error}")),
    }
    if updated.get("body_base64").is_some() {
        updated["body_base64"] = Value::String(STANDARD.encode(&body));
    } else if updated.get("body").is_some() || !body.is_empty() {
        updated["body"] = Value::String(String::from_utf8_lossy(&body).into_owned());
    }
    Ok(AppliedSnapshot { request: updated })
}

/// 空值字段的移除语义；返回是否实际移除。
fn remove_field(
    location: SessionLocation,
    name: &str,
    path: &str,
    headers: &mut HashMap<String, String>,
    body: &mut Vec<u8>,
) -> bool {
    match location {
        SessionLocation::Header => {
            let existing = headers
                .keys()
                .find(|key| key.eq_ignore_ascii_case(name))
                .cloned();
            match existing {
                Some(key) => {
                    headers.remove(&key);
                    true
                }
                None => false,
            }
        }
        SessionLocation::BodyJson => {
            if !content_type_contains(headers, &["application/json"]) {
                return false;
            }
            mutate_text_body(body, |text| json_path::remove_value(text, path))
        }
        SessionLocation::BodyXml => {
            if !content_type_contains(headers, &["application/xml", "text/xml"]) {
                return false;
            }
            // XML 移除语义为清空节点文本（对齐参考实现）
            mutate_text_body(body, |text| xml_path::set_value(text, path, ""))
        }
        SessionLocation::BodyUrlencoded | SessionLocation::BodyForm => {
            if !content_type_contains(headers, &["application/x-www-form-urlencoded"]) {
                // multipart 移除为已知简化：跳过
                return false;
            }
            let text = String::from_utf8_lossy(body).into_owned();
            let mut pairs: Vec<(String, String)> = url::form_urlencoded::parse(text.as_bytes())
                .map(|(key, value)| (key.into_owned(), value.into_owned()))
                .collect();
            let before = pairs.len();
            pairs.retain(|(key, _)| key != name);
            if pairs.len() == before {
                return false;
            }
            let encoded = pairs
                .iter()
                .map(|(key, value)| {
                    format!(
                        "{}={}",
                        url::form_urlencoded::byte_serialize(key.as_bytes()).collect::<String>(),
                        url::form_urlencoded::byte_serialize(value.as_bytes()).collect::<String>()
                    )
                })
                .collect::<Vec<_>>()
                .join("&");
            *body = encoded.into_bytes();
            true
        }
    }
}

/// 对 body 做文本变换；变换成功时写回。
fn mutate_text_body(body: &mut Vec<u8>, mutate: impl FnOnce(&str) -> Option<String>) -> bool {
    let text = String::from_utf8_lossy(body).into_owned();
    match mutate(&text) {
        Some(updated) => {
            *body = updated.into_bytes();
            true
        }
        None => false,
    }
}

fn content_type_contains(headers: &HashMap<String, String>, needles: &[&str]) -> bool {
    headers
        .iter()
        .find(|(name, _)| name.eq_ignore_ascii_case("content-type"))
        .map(|(_, value)| {
            let lower = value.to_ascii_lowercase();
            needles.iter().any(|needle| lower.contains(needle))
        })
        .unwrap_or(false)
}

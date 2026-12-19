//! 字段级定位：整体 body / JSON 指针 / form 字段 / 请求头 四类读写。

use serde_json::{Map, Value};

use super::model::param_str;
use super::ports::{set_header, HookMessage};

/// 写入头时跳过这些由传输层维护的头（与环境变量模块同口径）。
const SKIP_WRITE_HEADERS: [&str; 3] = ["host", "content-length", "transfer-encoding"];

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum TargetLocation {
    #[default]
    Body,
    JsonPointer,
    FormField,
    Header,
    UrlQuery,
}

#[derive(Debug, Clone, Default)]
pub struct TargetSpec {
    pub location: TargetLocation,
    pub selector: String,
}

impl TargetSpec {
    pub fn from_params(params: &Map<String, Value>) -> Result<Self, String> {
        let target = params
            .get("target")
            .and_then(|value| value.as_object())
            .cloned()
            .unwrap_or_default();
        let location = match param_str(&target, "location").as_str() {
            "" | "body" => TargetLocation::Body,
            "jsonPointer" | "json" => TargetLocation::JsonPointer,
            "formField" | "form" => TargetLocation::FormField,
            "header" => TargetLocation::Header,
            "urlQuery" | "query" => TargetLocation::UrlQuery,
            other => return Err(format!("未知定位位置: {other}")),
        };
        let selector = param_str(&target, "selector");
        if location != TargetLocation::Body && selector.trim().is_empty() {
            return Err("非整体定位必须提供 selector".to_string());
        }
        Ok(Self { location, selector })
    }
}

/// 读取定位目标的字符串值。
pub fn read_target(message: &HookMessage, spec: &TargetSpec) -> Result<String, String> {
    match spec.location {
        TargetLocation::Body => String::from_utf8(message.body.clone())
            .map_err(|_| "body 不是合法 UTF-8，无法按字符串读取".to_string()),
        TargetLocation::Header => Ok(
            super::ports::lookup_header(&message.headers, &spec.selector)
                .ok_or_else(|| format!("请求头 {} 不存在", spec.selector))?,
        ),
        TargetLocation::JsonPointer => {
            let json = std::str::from_utf8(&message.body)
                .map_err(|_| "body 不是合法 UTF-8".to_string())?;
            crate::session::json_path::get_value(json, &spec.selector)
                .ok_or_else(|| format!("JSON 路径 {} 未命中", spec.selector))
        }
        TargetLocation::FormField => {
            let body = std::str::from_utf8(&message.body)
                .map_err(|_| "body 不是合法 UTF-8".to_string())?;
            form_get(body, &spec.selector)
                .ok_or_else(|| format!("表单字段 {} 不存在", spec.selector))
        }
        TargetLocation::UrlQuery => {
            let without_fragment = message.url.split('#').next().unwrap_or_default();
            let query = without_fragment
                .split_once('?')
                .map(|(_, query)| query)
                .unwrap_or_default();
            form_get(query, &spec.selector)
                .ok_or_else(|| format!("URL 查询参数 {} 不存在", spec.selector))
        }
    }
}

/// 将字符串值写回定位目标。
pub fn write_target(
    message: &mut HookMessage,
    spec: &TargetSpec,
    value: &str,
) -> Result<(), String> {
    match spec.location {
        TargetLocation::Body => {
            message.body = value.as_bytes().to_vec();
            Ok(())
        }
        TargetLocation::Header => {
            if SKIP_WRITE_HEADERS
                .iter()
                .any(|skip| skip.eq_ignore_ascii_case(&spec.selector))
            {
                return Err(format!("不允许改写传输头 {}", spec.selector));
            }
            set_header(&mut message.headers, &spec.selector, value.to_string());
            Ok(())
        }
        TargetLocation::JsonPointer => {
            let json = std::str::from_utf8(&message.body)
                .map_err(|_| "body 不是合法 UTF-8".to_string())?;
            let updated = crate::session::json_path::set_value(json, &spec.selector, value)
                .ok_or_else(|| format!("JSON 路径 {} 写入失败", spec.selector))?;
            message.body = updated.into_bytes();
            Ok(())
        }
        TargetLocation::FormField => {
            let body = std::str::from_utf8(&message.body)
                .map_err(|_| "body 不是合法 UTF-8".to_string())?;
            let updated = form_set(body, &spec.selector, value)?;
            message.body = updated.into_bytes();
            Ok(())
        }
        TargetLocation::UrlQuery => {
            let (without_fragment, fragment) = match message.url.split_once('#') {
                Some((base, frag)) => (base, Some(frag)),
                None => (message.url.as_str(), None),
            };
            let (base, query) = without_fragment
                .split_once('?')
                .unwrap_or((without_fragment, ""));
            let updated = form_set(query, &spec.selector, value)?;
            let mut url = format!("{base}?{updated}");
            if let Some(frag) = fragment {
                url.push('#');
                url.push_str(frag);
            }
            message.url = url;
            Ok(())
        }
    }
}

/// 删除定位目标（change 节点 delete/move 用）；返回是否实际删除。
pub fn delete_target(message: &mut HookMessage, spec: &TargetSpec) -> Result<bool, String> {
    match spec.location {
        TargetLocation::Body => {
            let had = !message.body.is_empty();
            message.body.clear();
            Ok(had)
        }
        TargetLocation::Header => {
            let key = message
                .headers
                .keys()
                .find(|key| key.eq_ignore_ascii_case(&spec.selector))
                .cloned();
            Ok(match key {
                Some(key) => {
                    message.headers.remove(&key);
                    true
                }
                None => false,
            })
        }
        TargetLocation::JsonPointer => {
            let json = std::str::from_utf8(&message.body)
                .map_err(|_| "body 不是合法 UTF-8".to_string())?;
            match crate::session::json_path::remove_value(json, &spec.selector) {
                Some(updated) => {
                    message.body = updated.into_bytes();
                    Ok(true)
                }
                None => Ok(false),
            }
        }
        TargetLocation::FormField => {
            let body = std::str::from_utf8(&message.body)
                .map_err(|_| "body 不是合法 UTF-8".to_string())?;
            let (updated, removed) = form_delete(body, &spec.selector);
            if removed {
                message.body = updated.into_bytes();
            }
            Ok(removed)
        }
        TargetLocation::UrlQuery => {
            let (without_fragment, fragment) = match message.url.split_once('#') {
                Some((base, frag)) => (base, Some(frag)),
                None => (message.url.as_str(), None),
            };
            let (base, query) = without_fragment
                .split_once('?')
                .unwrap_or((without_fragment, ""));
            let (updated, removed) = form_delete(query, &spec.selector);
            if !removed {
                return Ok(false);
            }
            let mut url = if updated.is_empty() && fragment.is_some() {
                base.to_string()
            } else {
                format!("{base}?{updated}")
            };
            if let Some(frag) = fragment {
                url.push('#');
                url.push_str(frag);
            }
            message.url = url;
            Ok(true)
        }
    }
}

/// urlencoded 删除字段；返回（新串，是否删除）。
fn form_delete(body: &str, name: &str) -> (String, bool) {
    let mut removed = false;
    let pairs: Vec<&str> = body
        .split('&')
        .filter(|pair| !pair.is_empty())
        .filter(|pair| {
            let (key, _) = pair.split_once('=').unwrap_or((pair, ""));
            if percent_decode(key) == name {
                removed = true;
                false
            } else {
                true
            }
        })
        .collect();
    (pairs.join("&"), removed)
}

/// urlencoded 解析读取（值已 percent-decode）。
fn form_get(body: &str, name: &str) -> Option<String> {
    for pair in body.split('&') {
        let (key, value) = pair.split_once('=').unwrap_or((pair, ""));
        if percent_decode(key) == name {
            return Some(percent_decode(value));
        }
    }
    None
}

/// urlencoded 写入（值 percent-encode；字段不存在则追加）。
fn form_set(body: &str, name: &str, value: &str) -> Result<String, String> {
    let encoded_value = percent_encode(value);
    let mut pairs: Vec<String> = Vec::new();
    let mut replaced = false;
    for pair in body.split('&').filter(|pair| !pair.is_empty()) {
        let (key, _) = pair.split_once('=').unwrap_or((pair, ""));
        if percent_decode(key) == name {
            pairs.push(format!("{}={encoded_value}", percent_encode(name)));
            replaced = true;
        } else {
            pairs.push(pair.to_string());
        }
    }
    if !replaced {
        pairs.push(format!("{}={encoded_value}", percent_encode(name)));
    }
    Ok(pairs.join("&"))
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut output = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        match bytes[index] {
            b'+' => {
                output.push(b' ');
                index += 1;
            }
            b'%' if index + 2 < bytes.len() => {
                let hex = std::str::from_utf8(&bytes[index + 1..index + 3]).unwrap_or("");
                match u8::from_str_radix(hex, 16) {
                    Ok(value) => {
                        output.push(value);
                        index += 3;
                    }
                    Err(_) => {
                        output.push(b'%');
                        index += 1;
                    }
                }
            }
            byte => {
                output.push(byte);
                index += 1;
            }
        }
    }
    String::from_utf8_lossy(&output).into_owned()
}

fn percent_encode(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    for byte in input.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                output.push(byte as char)
            }
            _ => output.push_str(&format!("%{byte:02X}")),
        }
    }
    output
}

#[cfg(test)]
#[path = "locate_tests.rs"]
mod tests;

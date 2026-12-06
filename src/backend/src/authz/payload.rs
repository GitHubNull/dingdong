//! ID 参数批量替换：按位置规范把载荷值写入请求快照。
//! 位置四种：query（URL 查询参数）/ jsonBody（JSON 请求体路径）/
//! form（urlencoded 表单字段）/ header（请求头）。已存在 key 替换、不存在追加。

use serde_json::Value;

use crate::replay::parse::parse_headers;
use crate::session::json_path;

/// ID 载荷位置。
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PayloadLocation {
    Query,
    JsonBody,
    Form,
    Header,
}

impl PayloadLocation {
    pub fn from_str(text: &str) -> Option<Self> {
        match text {
            "query" => Some(Self::Query),
            "jsonBody" => Some(Self::JsonBody),
            "form" => Some(Self::Form),
            "header" => Some(Self::Header),
            _ => None,
        }
    }
}

/// 把载荷值应用到 request_data 快照；返回是否实际改写。
pub(crate) fn apply_id_payload(
    request_data: &mut Value,
    location: PayloadLocation,
    key: &str,
    value: &str,
) -> bool {
    match location {
        PayloadLocation::Query => apply_query(request_data, key, value),
        PayloadLocation::Header => apply_header(request_data, key, value),
        PayloadLocation::JsonBody => apply_json_body(request_data, key, value),
        PayloadLocation::Form => apply_form(request_data, key, value),
    }
}

/// 查询参数：已存在替换、不存在追加。
fn apply_query(request_data: &mut Value, key: &str, value: &str) -> bool {
    let Some(url_text) = request_data.get("url").and_then(Value::as_str) else {
        return false;
    };
    let Ok(parsed) = url::Url::parse(url_text) else {
        return false;
    };
    let mut pairs: Vec<(String, String)> = parsed
        .query_pairs()
        .map(|(name, val)| (name.into_owned(), val.into_owned()))
        .collect();
    let mut replaced = false;
    for pair in &mut pairs {
        if pair.0 == key {
            pair.1 = value.to_string();
            replaced = true;
        }
    }
    if !replaced {
        pairs.push((key.to_string(), value.to_string()));
    }
    let query = pairs
        .iter()
        .map(|(name, val)| {
            format!(
                "{}={}",
                url::form_urlencoded::byte_serialize(name.as_bytes()).collect::<String>(),
                url::form_urlencoded::byte_serialize(val.as_bytes()).collect::<String>()
            )
        })
        .collect::<Vec<_>>()
        .join("&");
    let mut updated = parsed.clone();
    if query.is_empty() {
        updated.set_query(None);
    } else {
        updated.set_query(Some(&query));
    }
    request_data["url"] = Value::String(updated.to_string());
    true
}

/// 请求头：忽略大小写覆盖或新增。
fn apply_header(request_data: &mut Value, key: &str, value: &str) -> bool {
    let mut headers = parse_headers(request_data.get("headers"));
    let existing = headers
        .keys()
        .find(|name| name.eq_ignore_ascii_case(key))
        .cloned();
    match existing {
        Some(name) => {
            headers.insert(name, value.to_string());
        }
        None => {
            headers.insert(key.to_string(), value.to_string());
        }
    }
    let serialized = match serde_json::to_value(&headers) {
        Ok(map) => map,
        Err(_) => return false,
    };
    // 保持原有形态：原来是字符串则序列化为字符串
    if request_data
        .get("headers")
        .is_some_and(|headers| headers.is_string())
    {
        request_data["headers"] = Value::String(serialized.to_string());
    } else {
        request_data["headers"] = serialized;
    }
    true
}

/// JSON 请求体：复用会话 json_path 的 set 语义（路径不存在时创建）。
fn apply_json_body(request_data: &mut Value, key: &str, value: &str) -> bool {
    let Some(body_text) = body_string(request_data) else {
        return false;
    };
    let Some(updated) = json_path::set_value(&body_text, key, value) else {
        return false;
    };
    set_body_string(request_data, &updated);
    true
}

/// urlencoded 表单：已存在替换、不存在追加。
fn apply_form(request_data: &mut Value, key: &str, value: &str) -> bool {
    let Some(body_text) = body_string(request_data) else {
        return false;
    };
    let mut pairs: Vec<(String, String)> = url::form_urlencoded::parse(body_text.as_bytes())
        .map(|(name, val)| (name.into_owned(), val.into_owned()))
        .collect();
    let mut replaced = false;
    for pair in &mut pairs {
        if pair.0 == key {
            pair.1 = value.to_string();
            replaced = true;
        }
    }
    if !replaced {
        pairs.push((key.to_string(), value.to_string()));
    }
    let encoded = pairs
        .iter()
        .map(|(name, val)| {
            format!(
                "{}={}",
                url::form_urlencoded::byte_serialize(name.as_bytes()).collect::<String>(),
                url::form_urlencoded::byte_serialize(val.as_bytes()).collect::<String>()
            )
        })
        .collect::<Vec<_>>()
        .join("&");
    set_body_string(request_data, &encoded);
    true
}

/// 读取 body 文本（仅 text 形态；base64 形态不支持载荷替换）。
fn body_string(request_data: &Value) -> Option<String> {
    request_data
        .get("body")
        .and_then(Value::as_str)
        .map(str::to_string)
}

/// 写回 body 文本。
fn set_body_string(request_data: &mut Value, text: &str) {
    request_data["body"] = Value::String(text.to_string());
}

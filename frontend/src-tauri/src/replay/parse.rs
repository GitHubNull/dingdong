use std::collections::HashMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use chrono::{SecondsFormat, Utc};
use serde_json::Value;

pub fn replay_body_bytes(request_data: &Value) -> Result<Vec<u8>, String> {
    match request_data.get("body_base64").and_then(Value::as_str) {
        Some(encoded) => STANDARD
            .decode(encoded)
            .map_err(|error| format!("invalid replay body_base64: {error}")),
        None => Ok(request_data
            .get("body")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .as_bytes()
            .to_vec()),
    }
}

pub fn parse_headers(value: Option<&Value>) -> HashMap<String, String> {
    let Some(value) = value else {
        return HashMap::new();
    };
    if let Ok(map) = serde_json::from_value::<HashMap<String, String>>(value.clone()) {
        return map;
    }
    if let Some(text) = value.as_str() {
        if let Ok(map) = serde_json::from_str::<HashMap<String, String>>(text) {
            return map;
        }
    }
    HashMap::new()
}

pub fn response_headers_to_map(headers: &reqwest::header::HeaderMap) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for (name, value) in headers {
        let value = value.to_str().unwrap_or_default();
        map.entry(name.as_str().to_string())
            .and_modify(|existing: &mut String| {
                existing.push_str(", ");
                existing.push_str(value);
            })
            .or_insert_with(|| value.to_string());
    }
    map
}

pub fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

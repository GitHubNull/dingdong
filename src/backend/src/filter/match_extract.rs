use quick_xml::escape::unescape;
use quick_xml::events::Event;
use quick_xml::Reader;
use serde_json::Value;
use url::Url;

use crate::db::queries::FilterRecord;

use super::match_rule::{MatchLocation, MatchRule};

impl MatchRule {
    pub(super) fn matches(&self, record: &FilterRecord) -> bool {
        if let Some(expect_tls) = self.protocol {
            if record.is_tls != expect_tls {
                return false;
            }
        }
        if let Some(host) = &self.host {
            if effective_host(record) != *host {
                return false;
            }
        }
        if let Some(port) = self.port {
            if effective_port(record) != Some(port) {
                return false;
            }
        }
        location_values(&self.location, record)
            .iter()
            .any(|value| self.expr.matches_value(value))
    }
}

fn effective_host(record: &FilterRecord) -> String {
    if !record.host.trim().is_empty() {
        return record.host.trim().to_ascii_lowercase();
    }
    Url::parse(&record.url)
        .ok()
        .and_then(|url| url.host_str().map(str::to_ascii_lowercase))
        .unwrap_or_default()
}

fn effective_port(record: &FilterRecord) -> Option<u16> {
    if record.port > 0 && record.port <= i64::from(u16::MAX) {
        return Some(record.port as u16);
    }
    Url::parse(&record.url)
        .ok()
        .and_then(|url| url.port_or_known_default())
}

fn effective_path(record: &FilterRecord) -> String {
    if !record.path.is_empty() {
        return record.path.clone();
    }
    Url::parse(&record.url)
        .ok()
        .map(|url| url.path().to_string())
        .unwrap_or_default()
}

fn raw_query(record: &FilterRecord) -> String {
    let query = record.query.trim_start_matches('?');
    if !query.is_empty() {
        return query.to_string();
    }
    Url::parse(&record.url)
        .ok()
        .and_then(|url| url.query().map(str::to_string))
        .unwrap_or_default()
}

fn body_text(record: &FilterRecord) -> String {
    record
        .request_body
        .as_deref()
        .map(|body| String::from_utf8_lossy(body).into_owned())
        .unwrap_or_default()
}

fn location_values(location: &MatchLocation, record: &FilterRecord) -> Vec<String> {
    match location {
        MatchLocation::Any => {
            let mut values = vec![effective_path(record)];
            let query = raw_query(record);
            if !query.is_empty() {
                values.push(query);
            }
            values.extend(
                record
                    .request_headers
                    .values()
                    .filter(|value| !value.is_empty())
                    .cloned(),
            );
            let body = body_text(record);
            if !body.is_empty() {
                values.push(body);
            }
            values
        }
        MatchLocation::Path => vec![effective_path(record)],
        MatchLocation::Query => query_values(record, None),
        MatchLocation::QueryKey(key) => query_values(record, Some(key)),
        MatchLocation::Header => header_values(record, None),
        MatchLocation::HeaderName(name) => header_values(record, Some(name)),
        MatchLocation::Json => json_values(record, None),
        MatchLocation::JsonPath(path) => json_values(record, Some(path)),
        MatchLocation::Xml => xml_values(record, None),
        MatchLocation::XmlPath(path) => xml_values(record, Some(path)),
        MatchLocation::Form => form_values(record, None),
        MatchLocation::FormKey(key) => form_values(record, Some(key)),
        MatchLocation::Body => {
            let body = body_text(record);
            if body.is_empty() {
                Vec::new()
            } else {
                vec![body]
            }
        }
    }
}

fn query_values(record: &FilterRecord, key: Option<&str>) -> Vec<String> {
    let query = raw_query(record);
    if query.is_empty() {
        return Vec::new();
    }
    let pairs: Vec<(String, String)> = url::form_urlencoded::parse(query.as_bytes())
        .into_owned()
        .collect();
    match key {
        None => {
            let mut values = vec![query];
            values.extend(
                pairs
                    .into_iter()
                    .map(|(_, value)| value)
                    .filter(|value| !value.is_empty()),
            );
            values
        }
        Some(expected) => pairs
            .into_iter()
            .filter(|(name, _)| name == expected)
            .map(|(_, value)| value)
            .collect(),
    }
}

fn header_values(record: &FilterRecord, name: Option<&str>) -> Vec<String> {
    match name {
        Some(expected) => record
            .request_headers
            .iter()
            .filter(|(key, _)| key.eq_ignore_ascii_case(expected))
            .map(|(_, value)| value.clone())
            .collect(),
        None => record
            .request_headers
            .iter()
            .flat_map(|(key, value)| [key.clone(), value.clone()])
            .collect(),
    }
}

fn form_values(record: &FilterRecord, key: Option<&str>) -> Vec<String> {
    let content_type = record.request_content_type.to_ascii_lowercase();
    if !content_type.is_empty() && !content_type.contains("application/x-www-form-urlencoded") {
        return Vec::new();
    }
    let body = body_text(record);
    if body.is_empty() {
        return Vec::new();
    }
    let pairs: Vec<(String, String)> = url::form_urlencoded::parse(body.as_bytes())
        .into_owned()
        .collect();
    match key {
        None => {
            let mut values = vec![body];
            values.extend(
                pairs
                    .into_iter()
                    .map(|(_, value)| value)
                    .filter(|value| !value.is_empty()),
            );
            values
        }
        Some(expected) => pairs
            .into_iter()
            .filter(|(name, _)| name == expected)
            .map(|(_, value)| value)
            .collect(),
    }
}

fn json_values(record: &FilterRecord, path: Option<&str>) -> Vec<String> {
    let body = body_text(record);
    if body.is_empty() {
        return Vec::new();
    }
    let Ok(root) = serde_json::from_str::<Value>(&body) else {
        return if path.is_none() {
            vec![body]
        } else {
            Vec::new()
        };
    };
    match path {
        None => {
            let mut values = vec![body];
            collect_json_scalars(&root, &mut values);
            values
        }
        Some(path) => {
            let Some(value) = resolve_json_path(&root, path) else {
                return Vec::new();
            };
            let mut values = Vec::new();
            collect_json_scalars(value, &mut values);
            values
        }
    }
}

fn collect_json_scalars(value: &Value, output: &mut Vec<String>) {
    match value {
        Value::Null => output.push("null".to_string()),
        Value::Bool(boolean) => output.push(boolean.to_string()),
        Value::Number(number) => output.push(number.to_string()),
        Value::String(text) => output.push(text.clone()),
        Value::Array(items) => {
            for item in items {
                collect_json_scalars(item, output);
            }
        }
        Value::Object(map) => {
            for item in map.values() {
                collect_json_scalars(item, output);
            }
        }
    }
}

fn resolve_json_path<'a>(root: &'a Value, path: &str) -> Option<&'a Value> {
    let normalized = path.replace('[', ".").replace(']', "");
    let mut current = root;
    for segment in normalized
        .split('.')
        .map(str::trim)
        .filter(|segment| !segment.is_empty())
    {
        current = match current {
            Value::Object(map) => map.get(segment)?,
            Value::Array(items) => items.get(segment.parse::<usize>().ok()?)?,
            _ => return None,
        };
    }
    Some(current)
}

fn xml_values(record: &FilterRecord, selector: Option<&str>) -> Vec<String> {
    let body = body_text(record);
    if body.is_empty() {
        return Vec::new();
    }
    xml_text_values(&body, selector)
}

fn xml_text_values(body: &str, selector: Option<&str>) -> Vec<String> {
    let segments: Vec<&str> = selector
        .map(|value| {
            value
                .split('.')
                .map(str::trim)
                .filter(|segment| !segment.is_empty())
                .collect()
        })
        .unwrap_or_default();
    let capturing = selector.is_some();
    let mut reader = Reader::from_str(body);
    let mut stack: Vec<String> = Vec::new();
    let mut values = Vec::new();
    if !capturing {
        values.push(body.to_string());
    }
    let mut capture_depth: Option<usize> = None;
    let mut captured = String::new();
    while let Ok(event) = reader.read_event() {
        match &event {
            Event::Start(start) => {
                stack.push(local_name(start.name().as_ref()));
                if capturing && capture_depth.is_none() && path_ends_with(&stack, &segments) {
                    capture_depth = Some(stack.len());
                    captured.clear();
                }
            }
            Event::Empty(empty) => {
                let name = local_name(empty.name().as_ref());
                stack.push(name);
                if capturing && capture_depth.is_none() && path_ends_with(&stack, &segments) {
                    values.push(String::new());
                }
                stack.pop();
            }
            Event::Text(raw) => {
                let decoded = decode_xml_text(&String::from_utf8_lossy(raw));
                if capture_depth.is_some() {
                    captured.push_str(&decoded);
                } else if !capturing && !decoded.trim().is_empty() {
                    values.push(decoded.trim().to_string());
                }
            }
            Event::CData(raw) => {
                let decoded = String::from_utf8_lossy(raw).into_owned();
                if capture_depth.is_some() {
                    captured.push_str(&decoded);
                } else if !capturing && !decoded.trim().is_empty() {
                    values.push(decoded.trim().to_string());
                }
            }
            Event::End(_) => {
                if let Some(depth) = capture_depth {
                    if depth == stack.len() {
                        let trimmed = captured.trim();
                        if !trimmed.is_empty() {
                            values.push(trimmed.to_string());
                        }
                        captured.clear();
                        capture_depth = None;
                    }
                }
                stack.pop();
            }
            Event::Eof => break,
            _ => {}
        }
    }
    values
}

fn local_name(raw: &[u8]) -> String {
    let full = String::from_utf8_lossy(raw);
    full.rsplit(':').next().unwrap_or("").to_string()
}

fn path_ends_with(stack: &[String], segments: &[&str]) -> bool {
    if segments.is_empty() {
        return true;
    }
    if stack.len() < segments.len() {
        return false;
    }
    stack[stack.len() - segments.len()..]
        .iter()
        .zip(segments)
        .all(|(actual, expected)| actual.as_str() == *expected)
}

fn decode_xml_text(raw: &str) -> String {
    unescape(raw)
        .map(|value| value.into_owned())
        .unwrap_or_else(|_| raw.to_string())
}

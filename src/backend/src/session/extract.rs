//! 候选字段提取，对齐参考 FieldExtractor：Header 跳过常见请求头；JSON 最多两层且仅字符串；
//! XML 最多两层（属性 + 叶子文本）；表单与 multipart 逐对解码提取。
//! 名称命中会话关键词的候选自动预勾选。

use std::sync::OnceLock;

use quick_xml::escape::unescape;
use quick_xml::events::{BytesStart, Event};
use quick_xml::Reader;
use regex::Regex;
use serde_json::{Map, Value};

use super::model::SessionLocation;
use super::parse::ParsedRequest;
use super::replace::extract_boundary;

#[derive(Debug, Clone)]
pub struct CandidateField {
    pub name: String,
    pub value: String,
    pub location: SessionLocation,
    pub expression: String,
    pub auto_selected: bool,
}

impl CandidateField {
    pub fn new(name: &str, value: &str, location: SessionLocation, expression: &str) -> Self {
        Self {
            name: name.to_string(),
            value: value.to_string(),
            location,
            expression: expression.to_string(),
            auto_selected: is_session_keyword(name),
        }
    }
}

const COMMON_HEADERS: [&str; 18] = [
    "host",
    "content-length",
    "content-type",
    "user-agent",
    "accept",
    "accept-encoding",
    "accept-language",
    "connection",
    "cache-control",
    "pragma",
    "upgrade-insecure-requests",
    "sec-fetch-dest",
    "sec-fetch-mode",
    "sec-fetch-site",
    "sec-fetch-user",
    "sec-ch-ua",
    "sec-ch-ua-mobile",
    "sec-ch-ua-platform",
];

fn keyword_regex() -> &'static Regex {
    static KEYWORD: OnceLock<Regex> = OnceLock::new();
    KEYWORD.get_or_init(|| {
        Regex::new(
            r"(?i)(token|session|cookie|auth|jwt|xsrf|csrf|bearer|api[-_]?key|access[-_]?token|refresh[-_]?token|sid|sess)",
        )
        .expect("session keyword regex must compile")
    })
}

pub fn is_session_keyword(name: &str) -> bool {
    keyword_regex().is_match(name)
}

fn is_common_header(name: &str) -> bool {
    COMMON_HEADERS
        .iter()
        .any(|common| common.eq_ignore_ascii_case(name))
}

pub fn extract_all(parsed: &ParsedRequest) -> Vec<CandidateField> {
    let mut candidates = extract_from_headers(&parsed.headers);
    if parsed.body.is_empty() {
        return candidates;
    }
    if parsed.is_json() {
        candidates.extend(extract_from_json(&parsed.body));
    } else if parsed.is_xml() {
        candidates.extend(extract_from_xml(&parsed.body));
    } else if parsed.is_form_urlencoded() {
        candidates.extend(extract_from_form(&parsed.body));
    } else if parsed.is_multipart() {
        if let Some(boundary) = extract_boundary(parsed.content_type()) {
            candidates.extend(extract_from_multipart(&parsed.body, &boundary));
        }
    }
    candidates
}

fn extract_from_headers(headers: &[(String, String)]) -> Vec<CandidateField> {
    headers
        .iter()
        .filter(|(name, _)| !is_common_header(name))
        .map(|(name, value)| CandidateField::new(name, value, SessionLocation::Header, name))
        .collect()
}

fn extract_from_json(body: &str) -> Vec<CandidateField> {
    let Ok(value) = serde_json::from_str::<Value>(body) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    match &value {
        Value::Object(map) => collect_json_object(map, "", 0, &mut out),
        Value::Array(items) => collect_json_array(items, "", 0, &mut out),
        _ => {}
    }
    out
}

fn collect_json_object(
    map: &Map<String, Value>,
    prefix: &str,
    depth: usize,
    out: &mut Vec<CandidateField>,
) {
    if depth > 1 {
        return;
    }
    for (key, value) in map {
        let path = if prefix.is_empty() {
            key.clone()
        } else {
            format!("{prefix}.{key}")
        };
        match value {
            Value::String(text) => out.push(CandidateField::new(
                key,
                text,
                SessionLocation::BodyJson,
                &path,
            )),
            Value::Object(inner) if depth < 1 => collect_json_object(inner, &path, depth + 1, out),
            Value::Array(items) if depth < 1 => collect_json_array(items, &path, depth + 1, out),
            _ => {}
        }
    }
}

fn collect_json_array(items: &[Value], prefix: &str, depth: usize, out: &mut Vec<CandidateField>) {
    if depth > 1 {
        return;
    }
    for (index, value) in items.iter().enumerate() {
        let path = format!("{prefix}[{index}]");
        match value {
            Value::String(text) => out.push(CandidateField::new(
                &path,
                text,
                SessionLocation::BodyJson,
                &path,
            )),
            Value::Object(inner) if depth < 1 => collect_json_object(inner, &path, depth + 1, out),
            _ => {}
        }
    }
}

struct XmlNode {
    name: String,
    attrs: Vec<(String, String)>,
    children: Vec<XmlNode>,
    text: String,
}

fn extract_from_xml(body: &str) -> Vec<CandidateField> {
    let Some(root) = parse_xml_tree(body) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    let path = format!("/{}", root.name);
    collect_xml(&root, &path, 0, &mut out);
    out
}

fn collect_xml(node: &XmlNode, path: &str, depth: usize, out: &mut Vec<CandidateField>) {
    if depth > 1 {
        return;
    }
    for (attr_name, attr_value) in &node.attrs {
        if !attr_value.is_empty() {
            out.push(CandidateField::new(
                &format!("{}@{}", node.name, attr_name),
                attr_value,
                SessionLocation::BodyXml,
                &format!("{path}/@{attr_name}"),
            ));
        }
    }
    if node.children.is_empty() {
        let text = node.text.trim();
        if !text.is_empty() {
            out.push(CandidateField::new(
                &node.name,
                text,
                SessionLocation::BodyXml,
                path,
            ));
        }
    } else if depth < 1 {
        for child in &node.children {
            collect_xml(child, &format!("{path}/{}", child.name), depth + 1, out);
        }
    }
}

fn parse_xml_tree(xml: &str) -> Option<XmlNode> {
    let mut reader = Reader::from_str(xml);
    let mut stack: Vec<XmlNode> = Vec::new();
    let mut root: Option<XmlNode> = None;
    loop {
        match reader.read_event().ok()? {
            Event::Start(start) => stack.push(node_from_tag(&start)),
            Event::Empty(empty) => attach_node(&mut stack, &mut root, node_from_tag(&empty)),
            Event::Text(raw) => {
                if let Some(node) = stack.last_mut() {
                    node.text
                        .push_str(&decode_text(&String::from_utf8_lossy(raw.as_ref())));
                }
            }
            Event::CData(raw) => {
                if let Some(node) = stack.last_mut() {
                    node.text.push_str(&String::from_utf8_lossy(raw.as_ref()));
                }
            }
            Event::End(_) => {
                if let Some(node) = stack.pop() {
                    attach_node(&mut stack, &mut root, node);
                }
            }
            Event::Eof => break,
            _ => {}
        }
    }
    root
}

fn node_from_tag(tag: &BytesStart<'_>) -> XmlNode {
    let name = String::from_utf8_lossy(tag.name().as_ref()).into_owned();
    let mut attrs = Vec::new();
    for attribute in tag.attributes().flatten() {
        let key = String::from_utf8_lossy(attribute.key.as_ref()).into_owned();
        let value = match attribute.unescape_value() {
            Ok(value) => value.into_owned(),
            Err(_) => String::from_utf8_lossy(&attribute.value).into_owned(),
        };
        attrs.push((key, value));
    }
    XmlNode {
        name,
        attrs,
        children: Vec::new(),
        text: String::new(),
    }
}

fn attach_node(stack: &mut [XmlNode], root: &mut Option<XmlNode>, node: XmlNode) {
    match stack.last_mut() {
        Some(parent) => parent.children.push(node),
        None => {
            if root.is_none() {
                *root = Some(node);
            }
        }
    }
}

fn decode_text(raw: &str) -> String {
    unescape(raw)
        .map(|value| value.into_owned())
        .unwrap_or_else(|_| raw.to_string())
}

fn extract_from_form(body: &str) -> Vec<CandidateField> {
    let mut out = Vec::new();
    for pair in body.split('&') {
        let Some(eq_index) = pair.find('=') else {
            continue;
        };
        if eq_index == 0 {
            continue;
        }
        let name = url_decode(&pair[..eq_index]);
        let value = url_decode(&pair[eq_index + 1..]);
        out.push(CandidateField::new(
            &name,
            &value,
            SessionLocation::BodyUrlencoded,
            &name,
        ));
    }
    out
}

fn extract_from_multipart(body: &str, boundary: &str) -> Vec<CandidateField> {
    let delimiter = format!("--{boundary}");
    let mut out = Vec::new();
    for part in body.split(&delimiter) {
        let trimmed = part.trim();
        if trimmed.is_empty() || trimmed == "--" {
            continue;
        }
        let Some(header_end) = part.find("\r\n\r\n").or_else(|| part.find("\n\n")) else {
            continue;
        };
        let separator = if part[header_end..].starts_with("\r\n\r\n") {
            4
        } else {
            2
        };
        let Some(name) = multipart_field_name(&part[..header_end]) else {
            continue;
        };
        let content = part[header_end + separator..].trim();
        if !name.is_empty() && !content.is_empty() {
            out.push(CandidateField::new(
                &name,
                content,
                SessionLocation::BodyForm,
                &name,
            ));
        }
    }
    out
}

fn multipart_field_name(headers: &str) -> Option<String> {
    let start = headers.find("name=\"")? + "name=\"".len();
    let end = headers[start..].find('"')? + start;
    Some(headers[start..end].to_string())
}

pub(crate) fn form_value(body: &str, name: &str) -> Option<String> {
    body.split('&').find_map(|pair| {
        let eq_index = pair.find('=')?;
        if eq_index == 0 {
            return None;
        }
        (url_decode(&pair[..eq_index]) == name).then(|| url_decode(&pair[eq_index + 1..]))
    })
}

fn url_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        match bytes[index] {
            b'+' => {
                out.push(b' ');
                index += 1;
            }
            b'%' if index + 2 < bytes.len() => {
                match (hex_value(bytes[index + 1]), hex_value(bytes[index + 2])) {
                    (Some(high), Some(low)) => {
                        out.push((high << 4) | low);
                        index += 3;
                    }
                    _ => {
                        out.push(b'%');
                        index += 1;
                    }
                }
            }
            byte => {
                out.push(byte);
                index += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_value(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

#[cfg(test)]
#[path = "extract_tests.rs"]
mod tests;

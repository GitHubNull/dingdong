//! xml 解析节点：toJson / fromJson / validate。
//! 约定：属性 `@name`、重复子元素→数组、混合内容 `#text`、单根；quick-xml 解析，
//! 深度 ≤64，不解析外部实体。

use quick_xml::events::Event;
use quick_xml::Reader;
use serde_json::{Map, Value};

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch};
use super::model::{param_str, Node};
use super::nodes_parse;
use super::ports::HookMessage;

const MAX_DEPTH: usize = 64;

struct XmlElement {
    name: String,
    attributes: Vec<(String, String)>,
    children: Vec<XmlElement>,
    text: String,
}

impl XmlElement {
    fn new(name: String) -> Self {
        Self {
            name,
            attributes: Vec::new(),
            children: Vec::new(),
            text: String::new(),
        }
    }
}

fn parse_xml(text: &str) -> Result<XmlElement, String> {
    let mut reader = Reader::from_str(text);
    reader.config_mut().check_end_names = true;
    let mut stack: Vec<XmlElement> = Vec::new();
    let mut root: Option<XmlElement> = None;
    loop {
        match reader.read_event() {
            Ok(Event::Start(start)) => {
                if stack.len() >= MAX_DEPTH {
                    return Err(format!("XML 深度超过 {MAX_DEPTH}"));
                }
                let mut element =
                    XmlElement::new(String::from_utf8_lossy(start.name().as_ref()).into_owned());
                for attr in start.attributes().with_checks(false) {
                    let attr = attr.map_err(|error| format!("XML 属性解析失败: {error}"))?;
                    let key = String::from_utf8_lossy(attr.key.as_ref()).into_owned();
                    let value = attr
                        .unescape_value()
                        .map_err(|error| format!("XML 属性值解析失败: {error}"))?
                        .into_owned();
                    element.attributes.push((key, value));
                }
                stack.push(element);
            }
            Ok(Event::Empty(start)) => {
                if stack.len() >= MAX_DEPTH {
                    return Err(format!("XML 深度超过 {MAX_DEPTH}"));
                }
                let mut element =
                    XmlElement::new(String::from_utf8_lossy(start.name().as_ref()).into_owned());
                for attr in start.attributes().with_checks(false) {
                    let attr = attr.map_err(|error| format!("XML 属性解析失败: {error}"))?;
                    let key = String::from_utf8_lossy(attr.key.as_ref()).into_owned();
                    let value = attr
                        .unescape_value()
                        .map_err(|error| format!("XML 属性值解析失败: {error}"))?
                        .into_owned();
                    element.attributes.push((key, value));
                }
                close_element(&mut stack, &mut root, element)?;
            }
            Ok(Event::End(_)) => {
                let element = stack
                    .pop()
                    .ok_or_else(|| "XML 结构不平衡（多余闭合标签）".to_string())?;
                close_element(&mut stack, &mut root, element)?;
            }
            Ok(Event::Text(text)) => {
                let content = text
                    .unescape()
                    .map_err(|error| format!("XML 文本解析失败: {error}"))?;
                if let Some(top) = stack.last_mut() {
                    top.text.push_str(&content);
                }
            }
            Ok(Event::CData(data)) => {
                if let Some(top) = stack.last_mut() {
                    top.text.push_str(&String::from_utf8_lossy(&data));
                }
            }
            Ok(Event::Eof) => break,
            Err(error) => return Err(format!("XML 解析失败: {error}")),
            _ => {}
        }
    }
    if !stack.is_empty() {
        return Err("XML 结构不平衡（未闭合标签）".to_string());
    }
    root.ok_or_else(|| "XML 缺少根元素".to_string())
}

fn close_element(
    stack: &mut [XmlElement],
    root: &mut Option<XmlElement>,
    element: XmlElement,
) -> Result<(), String> {
    match stack.last_mut() {
        Some(parent) => {
            parent.children.push(element);
            Ok(())
        }
        None => {
            if root.is_some() {
                return Err("XML 多根元素".to_string());
            }
            *root = Some(element);
            Ok(())
        }
    }
}

fn element_to_value(element: &XmlElement) -> Value {
    let text = element.text.trim();
    if element.attributes.is_empty() && element.children.is_empty() {
        return Value::String(text.to_string());
    }
    let mut object = Map::new();
    for (key, value) in &element.attributes {
        object.insert(format!("@{key}"), Value::String(value.clone()));
    }
    for child in &element.children {
        let value = element_to_value(child);
        match object.entry(child.name.clone()) {
            serde_json::map::Entry::Vacant(entry) => {
                entry.insert(value);
            }
            serde_json::map::Entry::Occupied(mut entry) => {
                let slot = entry.get_mut();
                if let Value::Array(items) = slot {
                    items.push(value);
                } else {
                    let previous = std::mem::replace(slot, Value::Null);
                    *slot = Value::Array(vec![previous, value]);
                }
            }
        }
    }
    if !text.is_empty() {
        object.insert("#text".to_string(), Value::String(text.to_string()));
    }
    Value::Object(object)
}

pub fn xml_to_json(text: &str) -> Result<String, String> {
    let root = parse_xml(text)?;
    let mut wrapper = Map::new();
    wrapper.insert(root.name.clone(), element_to_value(&root));
    serde_json::to_string(&Value::Object(wrapper)).map_err(|error| format!("序列化失败: {error}"))
}

fn validate_name(name: &str) -> Result<(), String> {
    if name.is_empty()
        || !name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '-' | ':'))
    {
        return Err(format!("非法 XML 元素名: {name}"));
    }
    Ok(())
}

fn escape_text(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

fn escape_attr(text: &str) -> String {
    escape_text(text).replace('"', "&quot;")
}

fn write_element(name: &str, value: &Value, out: &mut String) -> Result<(), String> {
    validate_name(name)?;
    match value {
        Value::Object(map) => {
            out.push_str(&format!("<{name}"));
            let mut children: Vec<(&String, &Value)> = Vec::new();
            let mut text: Option<&str> = None;
            for (key, val) in map {
                if let Some(attr) = key.strip_prefix('@') {
                    validate_name(attr)?;
                    let raw = val
                        .as_str()
                        .ok_or_else(|| format!("属性 {key} 必须是字符串"))?;
                    out.push_str(&format!(" {attr}=\"{}\"", escape_attr(raw)));
                } else if key == "#text" {
                    text = Some(
                        val.as_str()
                            .ok_or_else(|| "#text 必须是字符串".to_string())?,
                    );
                } else {
                    children.push((key, val));
                }
            }
            if children.is_empty() && text.is_none() {
                out.push_str("/>");
                return Ok(());
            }
            out.push('>');
            if let Some(text) = text {
                out.push_str(&escape_text(text));
            }
            for (key, val) in children {
                match val {
                    Value::Array(items) => {
                        for item in items {
                            write_element(key, item, out)?;
                        }
                    }
                    other => write_element(key, other, out)?,
                }
            }
            out.push_str(&format!("</{name}>"));
            Ok(())
        }
        Value::String(text) => {
            out.push_str(&format!("<{name}>{}</{name}>", escape_text(text)));
            Ok(())
        }
        Value::Number(number) => {
            out.push_str(&format!("<{name}>{number}</{name}>"));
            Ok(())
        }
        Value::Bool(flag) => {
            out.push_str(&format!("<{name}>{flag}</{name}>"));
            Ok(())
        }
        Value::Null => {
            out.push_str(&format!("<{name}/>"));
            Ok(())
        }
        Value::Array(_) => Err(format!("根级数组需要元素名: {name}")),
    }
}

pub fn json_to_xml(text: &str) -> Result<String, String> {
    let value: Value =
        serde_json::from_str(text).map_err(|error| format!("body 不是合法 JSON: {error}"))?;
    let Value::Object(map) = value else {
        return Err("fromJson 需要顶层对象（单根元素）".to_string());
    };
    if map.len() != 1 {
        return Err("fromJson 需要单根元素（顶层恰好一个键）".to_string());
    }
    let (name, value) = map.into_iter().next().expect("len == 1");
    let mut out = String::new();
    write_element(&name, &value, &mut out)?;
    Ok(out)
}

pub fn xml_validate(text: &str) -> Result<(), String> {
    parse_xml(text).map(|_| ())
}

fn apply_xml(node: &Node, message: &mut HookMessage) -> Result<bool, String> {
    let text = nodes_parse::body_text(message)?;
    let action = param_str(&node.params, "action");
    let rendered = match action.as_str() {
        "toJson" => xml_to_json(&text)?,
        "fromJson" => json_to_xml(&text)?,
        "validate" => return xml_validate(&text).map(|_| false),
        other => return Err(format!("未知 xml 动作: {other}")),
    };
    message.body = rendered.into_bytes();
    Ok(true)
}

pub fn xml_main(
    node: &Node,
    message: &mut HookMessage,
    _ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let changed = apply_xml(node, message)?;
    Ok(NodeResult::main(changed))
}

pub fn xml_seq(
    node: &Node,
    batch: &mut SeqBatch,
    _ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    for item in &mut batch.items {
        apply_xml(node, &mut item.message)?;
    }
    Ok(nodes_parse::seq_result(frames_in, batch))
}

#[cfg(test)]
#[path = "parse_xml_tests.rs"]
mod tests;

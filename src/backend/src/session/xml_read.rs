//! 简化 XPath 子集读取（quick-xml）：对齐参考 PlanMatcher.extractXmlValue，
//! 返回首个命中节点的文本内容（含后代文本）或属性值；实体解码。

use std::collections::HashMap;

use quick_xml::escape::unescape;
use quick_xml::events::Event;
use quick_xml::Reader;

use super::xml_match::{find_attr_span, matches, parse_expr};

struct Frame {
    name: String,
    ordinal: usize,
    child_counts: HashMap<String, usize>,
}

pub fn get_value(xml: &str, expr: &str) -> Option<String> {
    if xml.trim().is_empty() {
        return None;
    }
    let path = parse_expr(expr)?;
    let attr = path.attr.clone();
    let mut reader = Reader::from_str(xml);
    let mut frames: Vec<Frame> = Vec::new();
    let mut root_counts: HashMap<String, usize> = HashMap::new();
    // 命中元素的帧深（该元素入栈后的 frames.len()）；-1 表示尚未命中。
    let mut capture_depth: Option<usize> = None;
    let mut text = String::new();
    let mut pos = 0usize;
    loop {
        let event = reader.read_event().ok()?;
        let next_pos = reader.buffer_position() as usize;
        match &event {
            Event::Start(start) => {
                let name = String::from_utf8_lossy(start.name().as_ref()).into_owned();
                let ordinal = next_ordinal(&mut root_counts, &mut frames, &name);
                let chain = build_chain(&frames, &name, ordinal);
                let matched = matches(&path, &chain);
                drop(chain);
                if matched && capture_depth.is_none() {
                    if let Some(attr_name) = &attr {
                        if let Some((start_off, end_off)) =
                            find_attr_span(&xml[pos..next_pos], attr_name)
                        {
                            return Some(decode(&xml[pos + start_off..pos + end_off]));
                        }
                    } else {
                        capture_depth = Some(frames.len() + 1);
                    }
                }
                frames.push(Frame {
                    name,
                    ordinal,
                    child_counts: HashMap::new(),
                });
            }
            Event::Empty(empty) => {
                let name = String::from_utf8_lossy(empty.name().as_ref()).into_owned();
                let ordinal = next_ordinal(&mut root_counts, &mut frames, &name);
                let chain = build_chain(&frames, &name, ordinal);
                let matched = matches(&path, &chain);
                drop(chain);
                if matched && capture_depth.is_none() {
                    let tag = &xml[pos..next_pos];
                    if let Some(attr_name) = &attr {
                        if let Some((start_off, end_off)) = find_attr_span(tag, attr_name) {
                            return Some(decode(&tag[start_off..end_off]));
                        }
                    } else {
                        return Some(String::new());
                    }
                }
            }
            Event::Text(raw) => {
                if capture_depth.is_some() {
                    text.push_str(&decode(&String::from_utf8_lossy(raw)));
                }
            }
            Event::CData(raw) => {
                if capture_depth.is_some() {
                    text.push_str(&decode(&String::from_utf8_lossy(raw)));
                }
            }
            Event::End(_) => {
                if capture_depth == Some(frames.len()) {
                    return Some(text);
                }
                frames.pop();
            }
            Event::Eof => break,
            _ => {}
        }
        pos = next_pos;
    }
    None
}

fn next_ordinal(root: &mut HashMap<String, usize>, frames: &mut [Frame], name: &str) -> usize {
    let counters = match frames.last_mut() {
        Some(frame) => &mut frame.child_counts,
        None => root,
    };
    let count = counters.entry(name.to_string()).or_insert(0);
    *count += 1;
    *count
}

fn build_chain<'a>(frames: &'a [Frame], name: &'a str, ordinal: usize) -> Vec<(&'a str, usize)> {
    let mut chain: Vec<(&str, usize)> = frames
        .iter()
        .map(|frame| (frame.name.as_str(), frame.ordinal))
        .collect();
    chain.push((name, ordinal));
    chain
}

fn decode(raw: &str) -> String {
    unescape(raw)
        .map(|value| value.into_owned())
        .unwrap_or_else(|_| raw.to_string())
}

#[cfg(test)]
#[path = "xml_read_tests.rs"]
mod tests;

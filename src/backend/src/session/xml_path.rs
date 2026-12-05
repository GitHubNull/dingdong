//! 简化 XPath 子集写入（quick-xml）：支持元素文本与属性设值。
//! 仅覆盖会话替换常用形态：`/a/b/c`、`//a/b`、裸点号 `a.b.c`、末段 `@attr`、`[n]`（1 起）。
//! 通过原始字节偏移做局部替换，除被改写的值外保持报文原样。

use std::collections::HashMap;

use quick_xml::events::Event;
use quick_xml::Reader;

use super::xml_match::{find_attr_span, matches, parse_expr};

struct Frame {
    name: String,
    ordinal: usize,
    child_counts: HashMap<String, usize>,
    matched: bool,
    content_start: usize,
}

struct Edit {
    start: usize,
    end: usize,
    replacement: String,
}

/// 解析失败或 XML 非法返回 None；未命中任何节点时返回原文本。
pub fn set_value(xml: &str, expr: &str, value: &str) -> Option<String> {
    if xml.trim().is_empty() {
        return None;
    }
    let path = parse_expr(expr)?;
    let mut reader = Reader::from_str(xml);
    let mut frames: Vec<Frame> = Vec::new();
    let mut root_counts: HashMap<String, usize> = HashMap::new();
    let mut edits: Vec<Edit> = Vec::new();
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
                if matched {
                    if let Some(attr) = &path.attr {
                        if let Some((start_off, end_off)) =
                            find_attr_span(&xml[pos..next_pos], attr)
                        {
                            edits.push(Edit {
                                start: pos + start_off,
                                end: pos + end_off,
                                replacement: escape_attr(value),
                            });
                        }
                    }
                }
                frames.push(Frame {
                    name,
                    ordinal,
                    child_counts: HashMap::new(),
                    matched: matched && path.attr.is_none(),
                    content_start: next_pos,
                });
            }
            Event::Empty(empty) => {
                let name = String::from_utf8_lossy(empty.name().as_ref()).into_owned();
                let ordinal = next_ordinal(&mut root_counts, &mut frames, &name);
                let chain = build_chain(&frames, &name, ordinal);
                let matched = matches(&path, &chain);
                drop(chain);
                if matched {
                    let tag = &xml[pos..next_pos];
                    if let Some(attr) = &path.attr {
                        if let Some((start_off, end_off)) = find_attr_span(tag, attr) {
                            edits.push(Edit {
                                start: pos + start_off,
                                end: pos + end_off,
                                replacement: escape_attr(value),
                            });
                        }
                    } else {
                        let expanded = expand_empty(tag, &name, value);
                        if expanded != tag {
                            edits.push(Edit {
                                start: pos,
                                end: next_pos,
                                replacement: expanded,
                            });
                        }
                    }
                }
            }
            Event::End(_) => {
                if let Some(frame) = frames.pop() {
                    if frame.matched {
                        edits.push(Edit {
                            start: frame.content_start,
                            end: pos,
                            replacement: escape_text(value),
                        });
                    }
                }
            }
            Event::Eof => break,
            _ => {}
        }
        pos = next_pos;
    }
    Some(apply_edits(xml, edits))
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

fn expand_empty(tag: &str, name: &str, value: &str) -> String {
    let trimmed = tag.trim_end();
    match trimmed.strip_suffix("/>") {
        Some(prefix) => format!("{}>{}</{}>", prefix, escape_text(value), name),
        None => tag.to_string(),
    }
}

fn escape_text(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            other => out.push(other),
        }
    }
    out
}

fn escape_attr(value: &str) -> String {
    escape_text(value)
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn apply_edits(xml: &str, mut edits: Vec<Edit>) -> String {
    edits.sort_by(|left, right| left.start.cmp(&right.start).then(right.end.cmp(&left.end)));
    let mut out = String::with_capacity(xml.len());
    let mut cursor = 0usize;
    for edit in edits {
        if edit.start < cursor {
            continue;
        }
        out.push_str(&xml[cursor..edit.start]);
        out.push_str(&edit.replacement);
        cursor = edit.end;
    }
    out.push_str(&xml[cursor..]);
    out
}

#[cfg(test)]
#[path = "xml_path_tests.rs"]
mod tests;

//! XML 树形相似度：quick-xml 流式展平 path→文本，结构/值各 0.5。
//! 对标 repeaterManger XmlSimilarityCalculator。

use std::collections::HashMap;

use quick_xml::events::Event;
use quick_xml::Reader;

use super::normalize_noise;
use super::text;

/// XML 相似度；解析失败返回 None（调用方降级 Jaccard）。
pub fn similarity(a: &str, b: &str) -> Option<f64> {
    let flat_a = flatten(a)?;
    let flat_b = flatten(b)?;
    if flat_a.is_empty() || flat_b.is_empty() {
        return None;
    }
    Some(score(&flat_a, &flat_b))
}

/// 展平 XML 为 path→文本；属性并入 `@attr` 路径。
fn flatten(input: &str) -> Option<HashMap<String, String>> {
    let mut reader = Reader::from_str(input);
    let mut path_stack: Vec<String> = Vec::new();
    let mut map: HashMap<String, String> = HashMap::new();
    let mut saw_element = false;
    loop {
        match reader.read_event() {
            Ok(Event::Start(element)) => {
                saw_element = true;
                let name = String::from_utf8_lossy(element.name().as_ref()).into_owned();
                let path = current_path(&path_stack, &name);
                for attribute in element.attributes().flatten() {
                    let key = String::from_utf8_lossy(attribute.key.as_ref()).into_owned();
                    let value = String::from_utf8_lossy(attribute.value.as_ref()).into_owned();
                    map.insert(format!("{path}/@{key}"), normalize_noise(&value));
                }
                path_stack.push(name);
            }
            Ok(Event::Text(text)) => {
                let content = String::from_utf8_lossy(text.as_ref()).trim().to_string();
                if !content.is_empty() {
                    let path = path_stack.join("/");
                    let normalized = normalize_noise(&content);
                    map.entry(path)
                        .and_modify(|existing| {
                            existing.push(' ');
                            existing.push_str(&normalized);
                        })
                        .or_insert(normalized);
                }
            }
            Ok(Event::End(_)) => {
                path_stack.pop();
            }
            Ok(Event::Eof) => break,
            Err(_) => return None,
            _ => {}
        }
    }
    if !saw_element {
        return None;
    }
    Some(map)
}

fn current_path(stack: &[String], name: &str) -> String {
    if stack.is_empty() {
        name.to_string()
    } else {
        format!("{}/{name}", stack.join("/"))
    }
}

/// 结构分 0.5 + 值分 0.5。
fn score(a: &HashMap<String, String>, b: &HashMap<String, String>) -> f64 {
    let total = a.len().max(b.len());
    if total == 0 {
        return 1.0;
    }
    let mut shared = 0usize;
    let mut value_score = 0f64;
    for (path, value_a) in a {
        if let Some(value_b) = b.get(path) {
            shared += 1;
            if value_a == value_b {
                value_score += 1.0;
            } else {
                value_score += text::jaccard(value_a, value_b);
            }
        }
    }
    let structure = shared as f64 / total as f64;
    let values = if shared == 0 {
        0.0
    } else {
        value_score / shared as f64
    };
    structure * 0.5 + values * 0.5
}

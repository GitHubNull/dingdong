//! JSON 树形相似度：展平 key-path→leaf 映射，字段顺序无关。
//! 结构分与值分各占 0.5，对标 repeaterManger JsonSimilarityCalculator。

use std::collections::HashMap;

use serde_json::Value;

use super::normalize_noise;
use super::text;

/// JSON 相似度；解析失败返回 None（调用方降级 Jaccard）。
pub fn similarity(a: &str, b: &str) -> Option<f64> {
    let value_a: Value = serde_json::from_str(a).ok()?;
    let value_b: Value = serde_json::from_str(b).ok()?;
    let flat_a = flatten(&value_a);
    let flat_b = flatten(&value_b);
    Some(score(&flat_a, &flat_b))
}

/// 展平 JSON 为 path→leaf 字符串；数组用 [i] 下标路径。
fn flatten(value: &Value) -> HashMap<String, String> {
    let mut map = HashMap::new();
    flatten_into(value, String::new(), &mut map);
    map
}

fn flatten_into(value: &Value, path: String, map: &mut HashMap<String, String>) {
    match value {
        Value::Object(entries) => {
            if entries.is_empty() {
                map.insert(path.clone(), "{}".to_string());
            }
            for (key, child) in entries {
                let child_path = if path.is_empty() {
                    key.clone()
                } else {
                    format!("{path}.{key}")
                };
                flatten_into(child, child_path, map);
            }
        }
        Value::Array(items) => {
            if items.is_empty() {
                map.insert(path.clone(), "[]".to_string());
            }
            for (index, child) in items.iter().enumerate() {
                let child_path = format!("{path}[{index}]");
                flatten_into(child, child_path, map);
            }
        }
        leaf => {
            map.insert(path, leaf_text(leaf));
        }
    }
}

/// 叶子值文本化并归一化噪声（时间戳/UUID 等）。
fn leaf_text(value: &Value) -> String {
    let raw = match value {
        Value::Null => "null".to_string(),
        Value::Bool(flag) => flag.to_string(),
        Value::Number(number) => number.to_string(),
        Value::String(text) => text.clone(),
        other => other.to_string(),
    };
    normalize_noise(&raw)
}

/// 结构分 0.5 + 值分 0.5：结构分=共有路径比例，值分=共有路径上值的相似度。
fn score(a: &HashMap<String, String>, b: &HashMap<String, String>) -> f64 {
    let total_paths = a.len().max(b.len());
    if total_paths == 0 {
        return 1.0;
    }
    let mut shared = 0usize;
    let mut value_score = 0f64;
    for (path, value_a) in a {
        if let Some(value_b) = b.get(path) {
            shared += 1;
            if value_a == value_b {
                value_score += 1.0;
            } else if value_a.len() <= 64 && value_b.len() <= 64 {
                value_score += text::levenshtein_ratio(value_a, value_b);
            } else {
                value_score += text::jaccard(value_a, value_b);
            }
        }
    }
    let structure = shared as f64 / total_paths as f64;
    let values = if shared == 0 {
        0.0
    } else {
        value_score / shared as f64
    };
    structure * 0.5 + values * 0.5
}

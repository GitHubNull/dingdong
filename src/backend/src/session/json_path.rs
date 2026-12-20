//! 简化 JSON 路径读写：对齐参考实现 JsonUtil / PlanMatcher 的语义。
//! 路径以 `.` 分段，`key[0]` 表示数组下标；写入时途经缺失的对象/数组自动创建，
//! 途经的非对象节点替换为空对象；已存在但非数组的下标节点视为失败。
//! 根节点不是对象时无法写入，原样返回紧凑序列化结果。

use serde_json::{Map, Value};

enum Part {
    Key(String),
    Index { key: String, index: usize },
}

/// 按简化路径删除节点：删除成功返回更新后的紧凑 JSON，路径不存在返回 None。
pub fn remove_value(json: &str, path: &str) -> Option<String> {
    if json.trim().is_empty() || path.trim().is_empty() {
        return None;
    }
    let mut root: Value = serde_json::from_str(json).ok()?;
    let parts = parse_path(path)?;
    if !remove_at(&mut root, &parts) {
        return None;
    }
    serde_json::to_string(&root).ok()
}

fn remove_at(current: &mut Value, parts: &[Part]) -> bool {
    let Some((last, rest)) = parts.split_last() else {
        return false;
    };
    let Value::Object(map) = current else {
        return false;
    };
    if rest.is_empty() {
        return match last {
            Part::Key(key) => map.remove(key).is_some(),
            Part::Index { key, index } => {
                let Some(Value::Array(array)) = map.get_mut(key) else {
                    return false;
                };
                if *index >= array.len() {
                    return false;
                }
                array.remove(*index);
                true
            }
        };
    }
    let entry = match &rest[0] {
        Part::Key(key) => map.get_mut(key),
        Part::Index { key, index } => {
            let Some(Value::Array(array)) = map.get_mut(key) else {
                return false;
            };
            array.get_mut(*index)
        }
    };
    match entry {
        Some(child) => remove_at(child, &parts[1..]),
        None => false,
    }
}

/// 写入成功返回更新后的紧凑 JSON；无法解析或路径非法返回 None（调用方保持原正文）。
pub fn set_value(json: &str, path: &str, value: &str) -> Option<String> {
    set_json_value(json, path, &Value::String(value.to_string()))
}

/// 类型化写入：末段写任意 JSON 值（数字/布尔/对象等），其余语义同 `set_value`。
pub fn set_json_value(json: &str, path: &str, value: &Value) -> Option<String> {
    if json.trim().is_empty() || path.trim().is_empty() {
        return None;
    }
    let mut root: Value = serde_json::from_str(json).ok()?;
    let parts = parse_path(path)?;
    match &mut root {
        Value::Object(_) => {
            if !apply(&mut root, &parts, value) {
                return None;
            }
        }
        Value::Array(_) => {}
        _ => return None,
    }
    serde_json::to_string(&root).ok()
}

fn parse_path(path: &str) -> Option<Vec<Part>> {
    let mut raw: Vec<&str> = path.trim().split('.').collect();
    while raw.last().is_some_and(|part| part.is_empty()) {
        raw.pop();
    }
    if raw.is_empty() {
        return None;
    }
    raw.into_iter().map(parse_part).collect()
}

fn parse_part(part: &str) -> Option<Part> {
    match part.find('[') {
        None => Some(Part::Key(part.to_string())),
        Some(open) => {
            if !part.ends_with(']') {
                return None;
            }
            let index = part[open + 1..part.len() - 1].parse::<usize>().ok()?;
            Some(Part::Index {
                key: part[..open].to_string(),
                index,
            })
        }
    }
}

fn apply(current: &mut Value, parts: &[Part], value: &Value) -> bool {
    let Some((last, rest)) = parts.split_last() else {
        return false;
    };
    let Value::Object(map) = current else {
        return true;
    };
    if rest.is_empty() {
        return set_final(map, last, value);
    }
    let entry = match &rest[0] {
        Part::Key(key) => {
            let entry = map.entry(key.clone()).or_insert(Value::Null);
            if !entry.is_object() {
                *entry = Value::Object(Map::new());
            }
            entry
        }
        Part::Index { key, index } => {
            if !map.contains_key(key) {
                map.insert(key.clone(), Value::Array(Vec::new()));
            }
            let Some(entry) = map.get_mut(key) else {
                return false;
            };
            let Value::Array(array) = entry else {
                return false;
            };
            while array.len() <= *index {
                array.push(Value::Object(Map::new()));
            }
            if !array[*index].is_object() {
                array[*index] = Value::Object(Map::new());
            }
            &mut array[*index]
        }
    };
    apply(entry, &parts[1..], value)
}

fn set_final(map: &mut Map<String, Value>, part: &Part, value: &Value) -> bool {
    match part {
        Part::Key(key) => {
            map.insert(key.clone(), value.clone());
            true
        }
        Part::Index { key, index } => {
            if !map.contains_key(key) {
                map.insert(key.clone(), Value::Array(Vec::new()));
            }
            let Some(Value::Array(array)) = map.get_mut(key) else {
                return false;
            };
            while array.len() <= *index {
                array.push(Value::Null);
            }
            array[*index] = value.clone();
            true
        }
    }
}

/// 按简化路径读取节点值：字符串原样返回，数字/布尔转文本，对象/数组返回紧凑 JSON。
pub fn get_value(json: &str, path: &str) -> Option<String> {
    if json.trim().is_empty() || path.trim().is_empty() {
        return None;
    }
    let root: Value = serde_json::from_str(json).ok()?;
    let parts = parse_path(path)?;
    let mut current = &root;
    for part in &parts {
        match part {
            Part::Key(key) => {
                current = current.as_object()?.get(key)?;
            }
            Part::Index { key, index } => {
                if !key.is_empty() {
                    current = current.as_object()?.get(key)?;
                }
                current = current.as_array()?.get(*index)?;
            }
        }
    }
    match current {
        Value::String(value) => Some(value.clone()),
        Value::Number(number) => Some(number.to_string()),
        Value::Bool(value) => Some(value.to_string()),
        Value::Null => None,
        _ => serde_json::to_string(current).ok(),
    }
}

#[cfg(test)]
#[path = "json_path_tests.rs"]
mod tests;

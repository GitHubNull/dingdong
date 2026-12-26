//! Derive MCP tool definitions from bridge `/capabilities` command entries.

use serde_json::{json, Map, Value};

/// One MCP tool bound to a bridge command.
#[derive(Debug, Clone)]
pub struct ToolEntry {
    pub tool_name: String,
    pub command_name: String,
    pub category: String,
    pub definition: Value,
}

/// Map a capability command name to a valid MCP tool name (`-` → `_`).
pub fn sanitize_tool_name(name: &str) -> String {
    name.trim().replace('-', "_")
}

fn infer_type(value: &Value) -> &'static str {
    match value {
        Value::Bool(_) => "boolean",
        Value::Number(number) if number.is_f64() => "number",
        Value::Number(_) => "integer",
        Value::String(_) => "string",
        Value::Array(_) => "array",
        Value::Object(_) => "object",
        Value::Null => "string",
    }
}

fn fallback_schema() -> Value {
    json!({ "type": "object", "additionalProperties": true })
}

/// Derive a permissive inputSchema from an `argsExample` JSON string.
/// Parse failures or non-object examples fall back to a wide-open object schema.
pub fn derive_input_schema(args_example: &str) -> Value {
    let trimmed = args_example.trim();
    if trimmed.is_empty() {
        return fallback_schema();
    }
    let Ok(Value::Object(example)) = serde_json::from_str::<Value>(trimmed) else {
        return fallback_schema();
    };
    let mut properties = Map::new();
    for (key, value) in &example {
        properties.insert(key.clone(), json!({ "type": infer_type(value) }));
    }
    json!({
        "type": "object",
        "properties": properties,
        "required": [],
        "additionalProperties": true,
    })
}

/// Build one tool entry from a `/capabilities` command object.
pub fn build_tool(command: &Value) -> Option<ToolEntry> {
    let object = command.as_object()?;
    let name = object.get("name")?.as_str()?.trim();
    if name.is_empty() {
        return None;
    }
    let summary = object
        .get("summary")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();
    let category = object
        .get("category")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();
    let example = object
        .get("argsExample")
        .and_then(Value::as_str)
        .unwrap_or("");
    let local_only = object
        .get("localOnly")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let mut description = String::new();
    if local_only {
        description.push_str("[仅本机回环可调] ");
    }
    description.push_str(summary);
    if !category.is_empty() {
        description.push_str(" [");
        description.push_str(category);
        description.push(']');
    }
    let example = example.trim();
    if !example.is_empty() {
        description.push_str(" 参数示例: ");
        description.push_str(example);
    }
    let tool_name = sanitize_tool_name(name);
    let mut input_schema = derive_input_schema(example);
    let required: Vec<&str> = object
        .get("argsRequired")
        .and_then(Value::as_array)
        .map(|items| items.iter().filter_map(Value::as_str).collect())
        .unwrap_or_default();
    if !required.is_empty() {
        input_schema["required"] = json!(required);
    }
    Some(ToolEntry {
        tool_name: tool_name.clone(),
        command_name: name.to_string(),
        category: category.to_string(),
        definition: json!({
            "name": tool_name,
            "description": description,
            "inputSchema": input_schema,
        }),
    })
}

/// Build the tool list from a `/capabilities` payload, applying category/name filters.
pub fn build_tools(catalog: &Value, categories: &[String], exclude: &[String]) -> Vec<ToolEntry> {
    let mut entries: Vec<ToolEntry> = catalog
        .get("commands")
        .and_then(Value::as_array)
        .map(|commands| commands.iter().filter_map(build_tool).collect())
        .unwrap_or_default();
    if !categories.is_empty() {
        entries.retain(|entry| categories.iter().any(|item| item == &entry.category));
    }
    if !exclude.is_empty() {
        entries.retain(|entry| {
            !exclude
                .iter()
                .any(|item| item == &entry.command_name || item == &entry.tool_name)
        });
    }
    entries.sort_by(|a, b| a.tool_name.cmp(&b.tool_name));
    entries
}

/// Built-in `events_tail` tool definition (desktop/mobile bridges with WS /events).
pub fn events_tail_tool() -> ToolEntry {
    let tool_name = "events_tail".to_string();
    ToolEntry {
        tool_name: tool_name.clone(),
        command_name: String::new(),
        category: "events".to_string(),
        definition: json!({
            "name": tool_name,
            "description": "连接网桥 /events WebSocket，收集指定秒数内的事件后一次性返回 [events]",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "seconds": { "type": "integer", "description": "收集窗口秒数，默认 5，范围 1-60" },
                    "filter": {
                        "type": "array",
                        "items": { "type": "string" },
                        "description": "仅保留这些事件名（如 request:captured），缺省为全部"
                    }
                },
                "required": [],
                "additionalProperties": false
            }
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn derives_schema_from_example() {
        let schema = derive_input_schema(r#"{"limit": 20, "query": "x", "ok": true}"#);
        assert_eq!(schema["properties"]["limit"]["type"], "integer");
        assert_eq!(schema["properties"]["query"]["type"], "string");
        assert_eq!(schema["properties"]["ok"]["type"], "boolean");
        assert_eq!(schema["required"], json!([]));
        assert_eq!(schema["additionalProperties"], json!(true));
    }

    #[test]
    fn falls_back_on_bad_example() {
        let schema = derive_input_schema("not json");
        assert_eq!(schema["properties"], Value::Null);
        assert_eq!(schema["additionalProperties"], json!(true));
        assert_eq!(derive_input_schema(""), schema);
    }

    #[test]
    fn builds_tool_with_local_only_marker() {
        let command = json!({
            "name": "open-dialog", "category": "system", "summary": "打开对话框",
            "argsExample": "{\"mode\":\"open\"}", "localOnly": true,
        });
        let entry = build_tool(&command).unwrap();
        assert_eq!(entry.tool_name, "open_dialog");
        assert_eq!(entry.command_name, "open-dialog");
        let description = entry.definition["description"].as_str().unwrap();
        assert!(description.starts_with("[仅本机回环可调]"));
        assert!(description.contains("[system]"));
        assert!(description.contains("参数示例:"));
    }

    #[test]
    fn filters_by_category_and_exclude() {
        let catalog = json!({"commands": [
            {"name": "a", "category": "proxy", "summary": "a", "argsExample": "{}"},
            {"name": "b", "category": "replay", "summary": "b", "argsExample": "{}"},
            {"name": "c", "category": "proxy", "summary": "c", "argsExample": "{}"},
        ]});
        let only_proxy = build_tools(&catalog, &["proxy".to_string()], &[]);
        assert_eq!(only_proxy.len(), 2);
        let without_c = build_tools(&catalog, &[], &["c".to_string()]);
        assert_eq!(without_c.len(), 2);
        assert!(without_c.iter().all(|entry| entry.command_name != "c"));
    }
}

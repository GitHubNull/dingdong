//! 环境变量 YAML 解析（导入侧）：兼容参考插件（burp-environment）的 args 格式并扩展多环境。

use serde_yaml::{Mapping, Value};

use super::model::EnvEnvironment;
use super::model::{EnvAutoUpdate, EnvVarType, EnvVariable, MAX_ENVIRONMENT_VARIABLES};

#[derive(Debug, Default)]
pub struct ImportedEnvironment {
    pub args: Vec<EnvVariable>,
    pub environments: Vec<EnvEnvironment>,
    pub active_environment_id: Option<String>,
}

pub fn parse_yaml(yaml: &str) -> Result<ImportedEnvironment, String> {
    let root: Value =
        serde_yaml::from_str(yaml).map_err(|error| format!("解析环境变量 YAML 失败: {error}"))?;
    let map = root
        .as_mapping()
        .ok_or_else(|| "导入文件不是有效的环境变量 YAML（顶层应为映射）".to_string())?;
    let args = parse_arg_list(map.get(key("args")), "args")?;
    let mut environments = Vec::new();
    if let Some(value) = map.get(key("environments")) {
        if !value.is_null() {
            let list = value
                .as_sequence()
                .ok_or_else(|| "environments 字段应为列表".to_string())?;
            for (index, item) in list.iter().enumerate() {
                let env_map = item
                    .as_mapping()
                    .ok_or_else(|| format!("environments 第 {} 项格式无效", index + 1))?;
                let id = mapping_string(env_map, "id").unwrap_or_default();
                let name = mapping_string(env_map, "name").unwrap_or_default();
                if name.trim().is_empty() {
                    return Err(format!("environments 第 {} 项缺少名称", index + 1));
                }
                let variables = parse_arg_list(
                    env_map
                        .get(key("variables"))
                        .or_else(|| env_map.get(key("args"))),
                    &format!("environments[{}].variables", index + 1),
                )?;
                environments.push(EnvEnvironment {
                    id: id.trim().to_string(),
                    name: name.trim().to_string(),
                    variables,
                });
            }
        }
    }
    let active_environment_id = mapping_string(map, "active_environment_id")
        .or_else(|| mapping_string(map, "activeEnvironmentId"))
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    Ok(ImportedEnvironment {
        args,
        environments,
        active_environment_id,
    })
}

fn key(name: &str) -> Value {
    Value::String(name.to_string())
}

fn parse_arg_list(value: Option<&Value>, label: &str) -> Result<Vec<EnvVariable>, String> {
    let Some(value) = value else {
        return Ok(Vec::new());
    };
    if value.is_null() {
        return Ok(Vec::new());
    }
    let list = value
        .as_sequence()
        .ok_or_else(|| format!("{label} 字段应为列表"))?;
    if list.len() > MAX_ENVIRONMENT_VARIABLES {
        return Err(format!(
            "{label} 变量数量超过 {MAX_ENVIRONMENT_VARIABLES} 个上限"
        ));
    }
    let mut args = Vec::with_capacity(list.len());
    for (index, item) in list.iter().enumerate() {
        args.push(parse_arg(item, index + 1, label)?);
    }
    Ok(args)
}

fn parse_arg(value: &Value, index: usize, label: &str) -> Result<EnvVariable, String> {
    let map = value
        .as_mapping()
        .ok_or_else(|| format!("{label} 第 {index} 项格式无效（应为映射）"))?;
    let name = mapping_string(map, "name").unwrap_or_default();
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err(format!("{label} 第 {index} 项缺少变量名"));
    }
    let var_type = parse_type(&mapping_string(map, "type").unwrap_or_default());
    let auto_update_type = parse_auto_update(
        &mapping_string(map, "auto_update_type")
            .or_else(|| mapping_string(map, "autoUpdateType"))
            .unwrap_or_default(),
    );
    let length = parse_length(map);
    let default_value = mapping_string(map, "default_value")
        .or_else(|| mapping_string(map, "defaultValue"))
        .unwrap_or_default();
    let current_value = mapping_string(map, "value").unwrap_or_default();
    let script = mapping_string(map, "script").unwrap_or_default();
    let description = mapping_string(map, "description").unwrap_or_default();
    let enabled = mapping_bool(map, "enabled").unwrap_or(true);
    let persistent = mapping_bool(map, "persistent").unwrap_or(true);
    Ok(EnvVariable {
        id: String::new(),
        name,
        var_type,
        auto_update_type,
        length,
        default_value,
        value: current_value,
        script,
        description,
        enabled,
        persistent,
    })
}

fn mapping_string(map: &Mapping, name: &str) -> Option<String> {
    map.get(key(name)).and_then(value_to_string)
}

fn value_to_string(value: &Value) -> Option<String> {
    match value {
        Value::String(text) => Some(text.clone()),
        Value::Number(number) => Some(number.to_string()),
        Value::Bool(flag) => Some(flag.to_string()),
        _ => None,
    }
}

fn mapping_bool(map: &Mapping, name: &str) -> Option<bool> {
    match map.get(key(name))? {
        Value::Bool(flag) => Some(*flag),
        Value::Number(number) => number.as_i64().map(|value| value != 0),
        Value::String(text) => match text.trim().to_ascii_lowercase().as_str() {
            "true" | "yes" | "1" => Some(true),
            "false" | "no" | "0" => Some(false),
            _ => None,
        },
        _ => None,
    }
}

fn parse_length(map: &Mapping) -> u32 {
    mapping_string(map, "length")
        .and_then(|text| text.trim().parse::<i64>().ok())
        .map(|value| value.clamp(0, i64::from(u32::MAX)) as u32)
        .unwrap_or(16)
}

fn parse_type(text: &str) -> EnvVarType {
    match text.trim().to_ascii_uppercase().as_str() {
        "TEXT" => EnvVarType::Text,
        "NUMBER" => EnvVarType::Number,
        _ => EnvVarType::All,
    }
}

fn parse_auto_update(text: &str) -> EnvAutoUpdate {
    let normalized: String = text
        .chars()
        .filter(|ch| *ch != '_' && *ch != '-')
        .flat_map(char::to_lowercase)
        .collect();
    match normalized.as_str() {
        "uuid" => EnvAutoUpdate::Uuid,
        "timestamp" => EnvAutoUpdate::Timestamp,
        "sha1oftimestamp" => EnvAutoUpdate::Sha1OfTimestamp,
        "randomnumber" => EnvAutoUpdate::RandomNumber,
        "randomtext" => EnvAutoUpdate::RandomText,
        "incrementnumber" => EnvAutoUpdate::IncrementNumber,
        "goscript" | "gocode" | "groovycode" | "go" => EnvAutoUpdate::GoScript,
        _ => EnvAutoUpdate::None,
    }
}

//! 会话子页签导入的合并去重实现（与导出分离以控制文件规模）。
//! 字段定义键 (fieldName, position, expression)（同名不同内容跳过）、方案键 name、
//! 默认字段键 (name, location, expression) 且内置条目跳过。方案文件顶层内嵌其引用的
//! 字段定义与默认字段（保留文件内 id 作为局部键），导入时内容一致复用现有 id、否则
//! 新建并重建 fieldIds，悬空引用丢弃。

use std::collections::{HashMap, HashSet};

use serde_yaml::Value;
use uuid::Uuid;

use super::import_export::{parse_location, text};
use super::model::{DefaultField, SessionConfig, SessionFieldDef, SessionLocation, SessionPlan};
use super::tab_import_export::{parse_tab, SessionTab, TabImportOutcome};

type DefKey = (String, SessionLocation, String);

pub fn import_tab(
    yaml: &str,
    tab: SessionTab,
    base: &SessionConfig,
) -> Result<TabImportOutcome, String> {
    let value: Value =
        serde_yaml::from_str(yaml).map_err(|error| format!("解析 YAML 失败: {error}"))?;
    check_version(&value)?;
    check_kind(&value, tab)?;
    let mut config = base.clone();
    let (imported, skipped, imported_field_defs) = match tab {
        SessionTab::FieldDefs => merge_field_defs(&value, &mut config)?,
        SessionTab::Plans => merge_plans(&value, &mut config)?,
        SessionTab::DefaultFields => merge_default_fields(&value, &mut config)?,
    };
    Ok(TabImportOutcome {
        config,
        imported,
        skipped,
        imported_field_defs,
    })
}

fn check_version(value: &Value) -> Result<(), String> {
    let version_ok = match value.get("version") {
        Some(Value::String(text)) => !text.trim().is_empty(),
        Some(Value::Number(_)) => true,
        _ => false,
    };
    if version_ok {
        Ok(())
    } else {
        Err("无效的导出文件: 缺少版本信息".to_string())
    }
}

fn check_kind(value: &Value, tab: SessionTab) -> Result<(), String> {
    let file_kind = value
        .get("kind")
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or_default();
    if file_kind.is_empty() {
        return Err("无效的导出文件: 缺少类型标记".to_string());
    }
    if file_kind != tab.key() {
        let file_label = parse_tab(file_kind)
            .map(|kind| kind.label())
            .unwrap_or(file_kind);
        return Err(format!("文件类型为{file_label}，不能导入到{}", tab.label()));
    }
    Ok(())
}

fn parse_def(item: &Value) -> Option<SessionFieldDef> {
    if !matches!(item, Value::Mapping(_)) {
        return None;
    }
    let field_name = text(item.get("fieldName")).trim().to_string();
    let expression = text(item.get("expression")).trim().to_string();
    if field_name.is_empty() || expression.is_empty() {
        return None;
    }
    Some(SessionFieldDef {
        id: text(item.get("id")).trim().to_string(),
        field_name,
        position: parse_location(item.get("position").and_then(Value::as_str)),
        expression,
        remark: text(item.get("remark")).trim().to_string(),
        enabled: item.get("enabled").and_then(Value::as_bool).unwrap_or(true),
    })
}

fn def_key_of(def: &SessionFieldDef) -> DefKey {
    (
        def.field_name.trim().to_string(),
        def.position,
        def.expression.trim().to_string(),
    )
}

fn default_key(field: &DefaultField) -> DefKey {
    (
        field.name.trim().to_string(),
        field.location,
        field.expression.trim().to_string(),
    )
}

fn string_list(value: Option<&Value>) -> Vec<String> {
    value
        .and_then(Value::as_sequence)
        .map(|items| {
            items
                .iter()
                .map(|item| text(Some(item)).trim().to_string())
                .filter(|text| !text.is_empty())
                .collect()
        })
        .unwrap_or_default()
}

fn merge_field_defs(
    value: &Value,
    config: &mut SessionConfig,
) -> Result<(usize, usize, usize), String> {
    let items = value
        .get("fieldDefs")
        .and_then(Value::as_sequence)
        .ok_or_else(|| "导出文件中没有字段定义数据".to_string())?;
    if items.is_empty() {
        return Err("导出文件中没有字段定义数据".to_string());
    }
    let mut keys: HashSet<DefKey> = config.field_defs.iter().map(def_key_of).collect();
    let mut names: HashSet<String> = config
        .field_defs
        .iter()
        .map(|def| def.field_name.trim().to_string())
        .collect();
    let mut ids: HashSet<String> = config.field_defs.iter().map(|def| def.id.clone()).collect();
    let mut added = 0usize;
    let mut skipped = 0usize;
    for item in items {
        let Some(mut def) = parse_def(item) else {
            skipped += 1;
            continue;
        };
        let key = def_key_of(&def);
        if keys.contains(&key) || names.contains(&key.0) {
            skipped += 1;
            continue;
        }
        if def.id.is_empty() || ids.contains(&def.id) {
            def.id = Uuid::new_v4().to_string();
        }
        keys.insert(key.clone());
        names.insert(key.0);
        ids.insert(def.id.clone());
        config.field_defs.push(def);
        added += 1;
    }
    Ok((added, skipped, added))
}

fn merge_plans(value: &Value, config: &mut SessionConfig) -> Result<(usize, usize, usize), String> {
    let file_defs = value
        .get("fieldDefs")
        .and_then(Value::as_sequence)
        .cloned()
        .unwrap_or_default();
    let plans = value
        .get("plans")
        .and_then(Value::as_sequence)
        .ok_or_else(|| "导出文件中没有会话方案数据".to_string())?;
    if plans.is_empty() {
        return Err("导出文件中没有会话方案数据".to_string());
    }
    let mut content_ids: HashMap<DefKey, String> = config
        .field_defs
        .iter()
        .map(|def| (def_key_of(def), def.id.clone()))
        .collect();
    let mut names: HashSet<String> = config
        .field_defs
        .iter()
        .map(|def| def.field_name.trim().to_string())
        .collect();
    let mut ids: HashSet<String> = config.field_defs.iter().map(|def| def.id.clone()).collect();
    let mut id_map: HashMap<String, String> = HashMap::new();
    let mut defs_added = 0usize;
    let mut skipped = 0usize;
    for item in &file_defs {
        let Some(mut def) = parse_def(item) else {
            skipped += 1;
            continue;
        };
        let key = def_key_of(&def);
        let file_id = def.id.clone();
        if let Some(existing_id) = content_ids.get(&key) {
            if !file_id.is_empty() {
                id_map.insert(file_id, existing_id.clone());
            }
            continue;
        }
        if names.contains(&key.0) {
            skipped += 1;
            continue;
        }
        if def.id.is_empty() || ids.contains(&def.id) {
            def.id = Uuid::new_v4().to_string();
        }
        ids.insert(def.id.clone());
        if !file_id.is_empty() {
            id_map.insert(file_id, def.id.clone());
        }
        content_ids.insert(key.clone(), def.id.clone());
        names.insert(key.0);
        config.field_defs.push(def);
        defs_added += 1;
    }
    // 方案可引用默认字段（含内置）：内嵌条目按内容键复用，未命中则作为自定义默认字段追加
    let mut default_keys: HashMap<DefKey, String> = config
        .default_fields
        .iter()
        .map(|field| (default_key(field), field.id.clone()))
        .collect();
    let mut default_ids: HashSet<String> = config
        .default_fields
        .iter()
        .map(|field| field.id.clone())
        .collect();
    let mut default_next_sort = config
        .default_fields
        .iter()
        .map(|field| field.sort_order)
        .max()
        .unwrap_or(0)
        + 1;
    let file_defaults = value
        .get("defaultFields")
        .and_then(Value::as_sequence)
        .cloned()
        .unwrap_or_default();
    let mut default_id_map: HashMap<String, String> = HashMap::new();
    for item in &file_defaults {
        if !matches!(item, Value::Mapping(_)) {
            skipped += 1;
            continue;
        }
        let name = text(item.get("name")).trim().to_string();
        let expression = text(item.get("expression")).trim().to_string();
        if name.is_empty() || expression.is_empty() {
            skipped += 1;
            continue;
        }
        let location = parse_location(item.get("location").and_then(Value::as_str));
        let file_id = text(item.get("id")).trim().to_string();
        let key = (name.clone(), location, expression.clone());
        let resolved = if let Some(existing) = default_keys.get(&key) {
            existing.clone()
        } else {
            let mut id = file_id.clone();
            if id.is_empty() || default_ids.contains(&id) {
                id = Uuid::new_v4().to_string();
            }
            default_ids.insert(id.clone());
            default_keys.insert(key, id.clone());
            config.default_fields.push(DefaultField {
                id: id.clone(),
                name,
                location,
                expression,
                builtin: false,
                sort_order: default_next_sort,
            });
            default_next_sort += 1;
            id
        };
        if !file_id.is_empty() {
            default_id_map.insert(file_id, resolved);
        }
    }
    let mut plan_names: HashSet<String> = config
        .plans
        .iter()
        .map(|plan| plan.name.trim().to_string())
        .collect();
    let mut added = 0usize;
    for item in plans {
        if !matches!(item, Value::Mapping(_)) {
            skipped += 1;
            continue;
        }
        let name = text(item.get("name")).trim().to_string();
        if name.is_empty() || plan_names.contains(&name) {
            skipped += 1;
            continue;
        }
        plan_names.insert(name.clone());
        let mut field_ids: Vec<String> = Vec::new();
        for old_id in string_list(item.get("fieldIds")) {
            let resolved = id_map
                .get(&old_id)
                .or_else(|| default_id_map.get(&old_id))
                .cloned()
                // 手工文件中直接引用目标环境已有的默认字段 id（如内置 id）时原样保留
                .or_else(|| default_ids.contains(&old_id).then(|| old_id.clone()));
            if let Some(new_id) = resolved {
                if !field_ids.contains(&new_id) {
                    field_ids.push(new_id);
                }
            }
        }
        config.plans.push(SessionPlan {
            id: String::new(),
            name,
            description: text(item.get("description")).trim().to_string(),
            enabled: item.get("enabled").and_then(Value::as_bool).unwrap_or(true),
            domain_patterns: string_list(item.get("domainPatterns")),
            field_ids,
        });
        added += 1;
    }
    Ok((added, skipped, defs_added))
}

fn merge_default_fields(
    value: &Value,
    config: &mut SessionConfig,
) -> Result<(usize, usize, usize), String> {
    let items = value
        .get("defaultFields")
        .and_then(Value::as_sequence)
        .ok_or_else(|| "导出文件中没有默认字段数据".to_string())?;
    if items.is_empty() {
        return Err("导出文件中没有默认字段数据".to_string());
    }
    let mut keys: HashSet<DefKey> = config.default_fields.iter().map(default_key).collect();
    let mut next_sort = config
        .default_fields
        .iter()
        .map(|field| field.sort_order)
        .max()
        .unwrap_or(0)
        + 1;
    let mut added = 0usize;
    let mut skipped = 0usize;
    for item in items {
        if !matches!(item, Value::Mapping(_)) {
            skipped += 1;
            continue;
        }
        let name = text(item.get("name")).trim().to_string();
        let expression = text(item.get("expression")).trim().to_string();
        let location = parse_location(item.get("location").and_then(Value::as_str));
        let builtin = item
            .get("builtin")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        if builtin || name.is_empty() || expression.is_empty() {
            skipped += 1;
            continue;
        }
        let key = (name.clone(), location, expression.clone());
        if !keys.insert(key) {
            skipped += 1;
            continue;
        }
        config.default_fields.push(DefaultField {
            id: Uuid::new_v4().to_string(),
            name,
            location,
            expression,
            builtin: false,
            sort_order: next_sort,
        });
        next_sort += 1;
        added += 1;
    }
    Ok((added, skipped, 0))
}

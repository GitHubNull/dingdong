//! 会话 YAML 导入导出，对齐参考 SessionImportExportService 的文件格式：
//! `{version, exportTime, sessions:[{name, description, groupName, enabled, active, fields}]}`；
//! `location` 为参考枚举的大写名。导入容错：缺版本/空会话拒绝，单条会话缺名称跳过，
//! 字段定位非法时回退 HEADER，定位字段缺失必填表达式时跳过该字段。

use serde::Serialize;
use serde_yaml::Value;

use super::model::{SessionConfig, SessionField, SessionLocation, UserSession};

pub const EXPORT_VERSION: &str = "1.0";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportDoc<'a> {
    version: &'static str,
    export_time: String,
    sessions: Vec<ExportSession<'a>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportSession<'a> {
    name: &'a str,
    description: &'a str,
    group_name: &'a str,
    enabled: bool,
    active: bool,
    fields: Vec<ExportField<'a>>,
}

#[derive(Serialize)]
struct ExportField<'a> {
    name: &'a str,
    value: &'a str,
    location: &'static str,
    path: &'a str,
}

pub fn export_yaml(config: &SessionConfig) -> Result<String, String> {
    if config.sessions.is_empty() {
        return Err("没有可导出的会话".to_string());
    }
    let doc = ExportDoc {
        version: EXPORT_VERSION,
        export_time: chrono::Local::now().to_rfc3339(),
        sessions: config
            .sessions
            .iter()
            .map(|session| ExportSession {
                name: &session.name,
                description: &session.description,
                group_name: &session.group,
                enabled: session.enabled,
                active: session.active,
                fields: session
                    .fields
                    .iter()
                    .map(|field| ExportField {
                        name: &field.name,
                        value: &field.value,
                        location: export_location(field.location),
                        path: &field.path,
                    })
                    .collect(),
            })
            .collect(),
    };
    serde_yaml::to_string(&doc).map_err(|error| format!("生成会话 YAML 失败: {error}"))
}

pub fn import_yaml(yaml: &str) -> Result<(Vec<UserSession>, usize), String> {
    let value: Value =
        serde_yaml::from_str(yaml).map_err(|error| format!("解析 YAML 失败: {error}"))?;
    let version_ok = match value.get("version") {
        Some(Value::String(text)) => !text.trim().is_empty(),
        Some(Value::Number(_)) => true,
        _ => false,
    };
    if !version_ok {
        return Err("无效的导出文件: 缺少版本信息".to_string());
    }
    let sessions = value
        .get("sessions")
        .and_then(Value::as_sequence)
        .ok_or_else(|| "导出文件中没有会话数据".to_string())?;
    if sessions.is_empty() {
        return Err("导出文件中没有会话数据".to_string());
    }

    let mut imported = Vec::new();
    let mut skipped = 0usize;
    for item in sessions {
        if !matches!(item, Value::Mapping(_)) {
            skipped += 1;
            continue;
        }
        let name = text(item.get("name")).trim().to_string();
        if name.is_empty() {
            skipped += 1;
            continue;
        }
        let mut session = UserSession {
            id: String::new(),
            name,
            description: text(item.get("description")),
            group: text(item.get("groupName")),
            enabled: item.get("enabled").and_then(Value::as_bool).unwrap_or(true),
            active: item.get("active").and_then(Value::as_bool).unwrap_or(false),
            fields: Vec::new(),
        };
        if !session.enabled {
            session.active = false;
        }
        if let Some(fields) = item.get("fields").and_then(Value::as_sequence) {
            for field in fields {
                if !matches!(field, Value::Mapping(_)) {
                    continue;
                }
                let location = parse_location(field.get("location").and_then(Value::as_str));
                let field_name = text(field.get("name")).trim().to_string();
                let path = text(field.get("path")).trim().to_string();
                if location == SessionLocation::Header {
                    if field_name.is_empty() {
                        continue;
                    }
                } else if path.is_empty() {
                    continue;
                }
                session.fields.push(SessionField {
                    name: field_name,
                    value: text(field.get("value")),
                    location,
                    path,
                });
            }
        }
        imported.push(session);
    }
    if imported.is_empty() && skipped > 0 {
        return Err("导出文件中没有可导入的会话".to_string());
    }
    Ok((imported, skipped))
}

pub(super) fn export_location(location: SessionLocation) -> &'static str {
    match location {
        SessionLocation::Header => "HEADER",
        SessionLocation::BodyJson => "BODY_JSON",
        SessionLocation::BodyXml => "BODY_XML",
        SessionLocation::BodyForm => "BODY_FORM",
        SessionLocation::BodyUrlencoded => "BODY_URLENCODED",
    }
}

pub(super) fn parse_location(value: Option<&str>) -> SessionLocation {
    match value.map(str::trim) {
        Some("BODY_JSON") => SessionLocation::BodyJson,
        Some("BODY_XML") => SessionLocation::BodyXml,
        Some("BODY_FORM") => SessionLocation::BodyForm,
        Some("BODY_URLENCODED") => SessionLocation::BodyUrlencoded,
        _ => SessionLocation::Header,
    }
}

pub(super) fn text(value: Option<&Value>) -> String {
    match value {
        Some(Value::String(text)) => text.clone(),
        Some(Value::Number(number)) => number.to_string(),
        Some(Value::Bool(flag)) => flag.to_string(),
        _ => String::new(),
    }
}

#[cfg(test)]
#[path = "import_export_tests.rs"]
mod tests;

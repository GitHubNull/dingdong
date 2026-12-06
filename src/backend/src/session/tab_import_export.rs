//! 会话子页签（字段定义/会话方案/自定义默认字段）的独立 YAML 导出：
//! 导出文件形如 `{version, exportTime, kind, ...}`；导入侧合并去重见 `tab_import_merge.rs`。

use serde::Serialize;

use super::import_export::{export_location, EXPORT_VERSION};
use super::model::{DefaultField, SessionConfig, SessionFieldDef};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SessionTab {
    FieldDefs,
    Plans,
    DefaultFields,
}

impl SessionTab {
    pub fn key(self) -> &'static str {
        match self {
            Self::FieldDefs => "fieldDefs",
            Self::Plans => "plans",
            Self::DefaultFields => "defaultFields",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::FieldDefs => "字段定义",
            Self::Plans => "会话方案",
            Self::DefaultFields => "默认字段",
        }
    }
}

pub fn parse_tab(key: &str) -> Result<SessionTab, String> {
    match key.trim() {
        "fieldDefs" => Ok(SessionTab::FieldDefs),
        "plans" => Ok(SessionTab::Plans),
        "defaultFields" => Ok(SessionTab::DefaultFields),
        other => Err(format!("未知的会话页签: {other}")),
    }
}

#[derive(Debug)]
pub struct TabImportOutcome {
    pub config: SessionConfig,
    pub imported: usize,
    pub skipped: usize,
    pub imported_field_defs: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct FieldDefsDoc<'a> {
    version: &'static str,
    export_time: String,
    kind: &'static str,
    field_defs: Vec<ExportFieldDef<'a>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportFieldDef<'a> {
    id: &'a str,
    field_name: &'a str,
    position: &'static str,
    expression: &'a str,
    remark: &'a str,
    enabled: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PlansDoc<'a> {
    version: &'static str,
    export_time: String,
    kind: &'static str,
    field_defs: Vec<ExportFieldDef<'a>>,
    default_fields: Vec<ExportPlanDefaultField<'a>>,
    plans: Vec<ExportPlan<'a>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportPlanDefaultField<'a> {
    id: &'a str,
    name: &'a str,
    location: &'static str,
    expression: &'a str,
    builtin: bool,
    sort_order: i32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportPlan<'a> {
    id: &'a str,
    name: &'a str,
    description: &'a str,
    enabled: bool,
    domain_patterns: &'a [String],
    field_ids: &'a [String],
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DefaultFieldsDoc<'a> {
    version: &'static str,
    export_time: String,
    kind: &'static str,
    default_fields: Vec<ExportDefaultField<'a>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportDefaultField<'a> {
    name: &'a str,
    location: &'static str,
    expression: &'a str,
    sort_order: i32,
}

fn export_def<'a>(def: &'a SessionFieldDef) -> ExportFieldDef<'a> {
    ExportFieldDef {
        id: &def.id,
        field_name: &def.field_name,
        position: export_location(def.position),
        expression: &def.expression,
        remark: &def.remark,
        enabled: def.enabled,
    }
}

pub fn export_tab(config: &SessionConfig, tab: SessionTab) -> Result<String, String> {
    let export_time = chrono::Local::now().to_rfc3339();
    match tab {
        SessionTab::FieldDefs => {
            if config.field_defs.is_empty() {
                return Err("没有可导出的字段定义".to_string());
            }
            let doc = FieldDefsDoc {
                version: EXPORT_VERSION,
                export_time,
                kind: tab.key(),
                field_defs: config.field_defs.iter().map(export_def).collect(),
            };
            serde_yaml::to_string(&doc).map_err(|error| format!("生成字段定义 YAML 失败: {error}"))
        }
        SessionTab::Plans => {
            if config.plans.is_empty() {
                return Err("没有可导出的会话方案".to_string());
            }
            let referenced: Vec<ExportFieldDef> = config
                .field_defs
                .iter()
                .filter(|def| {
                    config
                        .plans
                        .iter()
                        .any(|plan| plan.field_ids.iter().any(|id| id == &def.id))
                })
                .map(export_def)
                .collect();
            let referenced_defaults: Vec<ExportPlanDefaultField> = config
                .default_fields
                .iter()
                .filter(|field| {
                    config
                        .plans
                        .iter()
                        .any(|plan| plan.field_ids.iter().any(|id| id == &field.id))
                })
                .map(|field| ExportPlanDefaultField {
                    id: &field.id,
                    name: &field.name,
                    location: export_location(field.location),
                    expression: &field.expression,
                    builtin: field.builtin,
                    sort_order: field.sort_order,
                })
                .collect();
            let doc = PlansDoc {
                version: EXPORT_VERSION,
                export_time,
                kind: tab.key(),
                field_defs: referenced,
                default_fields: referenced_defaults,
                plans: config
                    .plans
                    .iter()
                    .map(|plan| ExportPlan {
                        id: &plan.id,
                        name: &plan.name,
                        description: &plan.description,
                        enabled: plan.enabled,
                        domain_patterns: &plan.domain_patterns,
                        field_ids: &plan.field_ids,
                    })
                    .collect(),
            };
            serde_yaml::to_string(&doc).map_err(|error| format!("生成会话方案 YAML 失败: {error}"))
        }
        SessionTab::DefaultFields => {
            let custom: Vec<&DefaultField> = config
                .default_fields
                .iter()
                .filter(|field| !field.builtin)
                .collect();
            if custom.is_empty() {
                return Err("没有可导出的自定义默认字段".to_string());
            }
            let doc = DefaultFieldsDoc {
                version: EXPORT_VERSION,
                export_time,
                kind: tab.key(),
                default_fields: custom
                    .into_iter()
                    .map(|field| ExportDefaultField {
                        name: &field.name,
                        location: export_location(field.location),
                        expression: &field.expression,
                        sort_order: field.sort_order,
                    })
                    .collect(),
            };
            serde_yaml::to_string(&doc).map_err(|error| format!("生成默认字段 YAML 失败: {error}"))
        }
    }
}

#[cfg(test)]
use super::tab_import_merge::import_tab;

#[cfg(test)]
#[path = "tab_import_export_tests.rs"]
mod tests;

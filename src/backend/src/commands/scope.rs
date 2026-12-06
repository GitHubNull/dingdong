use serde_yaml::Value;
use tauri::State;

use crate::scope::{ScopeConfig, ScopeRule};
use crate::state::AppState;

const MAX_IMPORT_BYTES: usize = 8 * 1024 * 1024;

#[tauri::command]
pub fn get_scope(state: State<'_, AppState>) -> Result<ScopeConfig, String> {
    Ok(state.scope.snapshot())
}

#[tauri::command]
pub fn save_scope(state: State<'_, AppState>, config: ScopeConfig) -> Result<ScopeConfig, String> {
    state
        .scope
        .replace(config)
        .map_err(|error| error.to_string())?;
    Ok(state.scope.snapshot())
}

/// 解析分区导出的目标域规则文件（只读，不写存储）；规则 id 一律清空，由前端重新生成。
/// 文件格式：`{version: "1.0", kind: "includes"|"excludes", rules: [...]}`。
#[tauri::command]
pub fn scope_parse_rules_yaml(
    state: State<'_, AppState>,
    yaml: String,
    kind: String,
) -> Result<Vec<ScopeRule>, String> {
    if yaml.len() > MAX_IMPORT_BYTES {
        return Err(format!(
            "文件超过 {} MiB 上限",
            MAX_IMPORT_BYTES / (1024 * 1024)
        ));
    }
    let advanced = state.scope.snapshot().advanced_control;
    parse_rules_yaml(&yaml, parse_section(&kind)?, advanced)
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Section {
    Includes,
    Excludes,
}

fn parse_section(kind: &str) -> Result<Section, String> {
    match kind.trim() {
        "includes" => Ok(Section::Includes),
        "excludes" => Ok(Section::Excludes),
        other => Err(format!("未知的目标域分区: {other}")),
    }
}

fn section_label(section: Section) -> &'static str {
    match section {
        Section::Includes => "包含",
        Section::Excludes => "排除",
    }
}

fn kind_label(kind: &str) -> &str {
    match kind {
        "includes" => "包含",
        "excludes" => "排除",
        other => other,
    }
}

fn parse_rules_yaml(
    yaml: &str,
    section: Section,
    advanced: bool,
) -> Result<Vec<ScopeRule>, String> {
    let value: Value =
        serde_yaml::from_str(yaml).map_err(|error| format!("解析 YAML 失败: {error}"))?;
    let version_ok = match value.get("version") {
        Some(Value::String(text)) => !text.trim().is_empty(),
        Some(Value::Number(_)) => true,
        _ => false,
    };
    if !version_ok {
        return Err("无效的目标域文件: 缺少版本信息".to_string());
    }
    let expected = match section {
        Section::Includes => "includes",
        Section::Excludes => "excludes",
    };
    let file_kind = value
        .get("kind")
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or_default();
    if file_kind.is_empty() {
        return Err("无效的目标域文件: 缺少分区标记".to_string());
    }
    if file_kind != expected {
        return Err(format!(
            "文件属于{}列表，不能导入到{}列表",
            kind_label(file_kind),
            section_label(section)
        ));
    }
    let items = value
        .get("rules")
        .and_then(Value::as_sequence)
        .ok_or_else(|| "目标域文件中没有规则数据".to_string())?;
    if items.is_empty() {
        return Err("目标域文件中没有规则数据".to_string());
    }
    let mut rules = Vec::with_capacity(items.len());
    for (index, item) in items.iter().enumerate() {
        let mut rule: ScopeRule = serde_yaml::from_value(item.clone())
            .map_err(|error| format!("第 {} 条规则解析失败: {error}", index + 1))?;
        rule.id = String::new();
        rules.push(rule);
    }
    let mut config = ScopeConfig {
        advanced_control: advanced,
        ..ScopeConfig::default()
    };
    match section {
        Section::Includes => config.includes = rules,
        Section::Excludes => config.excludes = rules,
    }
    config.validate().map_err(|error| error.to_string())?;
    Ok(match section {
        Section::Includes => config.includes,
        Section::Excludes => config.excludes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const INCLUDE_FILE: &str = "version: '1.0'\nkind: includes\nrules:\n  - prefix: 'https://example.com/'\n  - prefix: 'https://api.example.com/'\n    includeSubdomains: true\n    enabled: false\n";

    #[test]
    fn parses_section_file_and_clears_ids() {
        let rules = parse_rules_yaml(INCLUDE_FILE, Section::Includes, false).unwrap();
        assert_eq!(rules.len(), 2);
        assert!(rules.iter().all(|rule| rule.id.is_empty()));
        assert!(rules[1].include_subdomains);
        assert!(!rules[1].enabled);
    }

    #[test]
    fn rejects_kind_mismatch_and_missing_kind() {
        assert!(parse_rules_yaml(INCLUDE_FILE, Section::Excludes, false).is_err());
        let no_kind = "version: '1.0'\nrules:\n  - prefix: 'https://a/'\n";
        assert!(parse_rules_yaml(no_kind, Section::Includes, false).is_err());
        assert!(parse_rules_yaml(
            "rules:\n  - prefix: 'https://a/'\n",
            Section::Includes,
            false
        )
        .is_err());
    }

    #[test]
    fn rejects_empty_or_invalid_rules() {
        assert!(parse_rules_yaml(
            "version: '1.0'\nkind: includes\nrules: []\n",
            Section::Includes,
            false
        )
        .is_err());
        assert!(parse_rules_yaml(
            "version: '1.0'\nkind: includes\nrules:\n  - prefix: ''\n",
            Section::Includes,
            false
        )
        .is_err());
        assert!(
            parse_rules_yaml("version: '1.0'\nkind: includes\n", Section::Includes, false).is_err()
        );
        assert!(parse_rules_yaml("", Section::Includes, false).is_err());
    }

    #[test]
    fn advanced_off_still_accepts_advanced_fields() {
        let yaml = "version: '1.0'\nkind: excludes\nrules:\n  - prefix: 'https://a/'\n    hostOrIpRange: '10.0.0.0/8'\n";
        assert!(parse_rules_yaml(yaml, Section::Excludes, false).is_ok());
    }
}

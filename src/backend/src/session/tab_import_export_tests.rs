use super::{export_tab, import_tab, parse_tab, SessionTab};
use crate::session::model::{
    DefaultField, SessionConfig, SessionFieldDef, SessionLocation, SessionPlan,
};

fn field_def(id: &str, name: &str, location: SessionLocation, expression: &str) -> SessionFieldDef {
    SessionFieldDef {
        id: id.to_string(),
        field_name: name.to_string(),
        position: location,
        expression: expression.to_string(),
        remark: String::new(),
        enabled: true,
    }
}

fn plan(id: &str, name: &str, field_ids: &[&str]) -> SessionPlan {
    SessionPlan {
        id: id.to_string(),
        name: name.to_string(),
        description: String::new(),
        enabled: true,
        domain_patterns: vec!["example\\.com".to_string()],
        field_ids: field_ids.iter().map(|id| id.to_string()).collect(),
    }
}

fn custom_default(
    name: &str,
    location: SessionLocation,
    expression: &str,
    sort: i32,
) -> DefaultField {
    DefaultField {
        id: format!("custom-{name}"),
        name: name.to_string(),
        location,
        expression: expression.to_string(),
        builtin: false,
        sort_order: sort,
    }
}

#[test]
fn parse_tab_accepts_known_keys_only() {
    assert_eq!(parse_tab("fieldDefs").unwrap(), SessionTab::FieldDefs);
    assert_eq!(parse_tab(" plans ").unwrap(), SessionTab::Plans);
    assert_eq!(
        parse_tab("defaultFields").unwrap(),
        SessionTab::DefaultFields
    );
    assert!(parse_tab("sessions").is_err());
}

#[test]
fn field_defs_round_trip() {
    let config = SessionConfig {
        field_defs: vec![
            field_def(
                "id-a",
                "authorization",
                SessionLocation::Header,
                "Authorization",
            ),
            field_def("id-b", "userId", SessionLocation::BodyJson, "user.id"),
        ],
        ..SessionConfig::default()
    };
    let yaml = export_tab(&config, SessionTab::FieldDefs).unwrap();
    assert!(yaml.contains("version: '1.0'"));
    assert!(yaml.contains("kind: fieldDefs"));
    assert!(yaml.contains("position: BODY_JSON"));

    let outcome = import_tab(&yaml, SessionTab::FieldDefs, &SessionConfig::default()).unwrap();
    assert_eq!(outcome.imported, 2);
    assert_eq!(outcome.skipped, 0);
    assert_eq!(outcome.imported_field_defs, 2);
    assert_eq!(outcome.config.field_defs.len(), 2);
    assert_eq!(
        outcome.config.field_defs[1].position,
        SessionLocation::BodyJson
    );
    assert_eq!(outcome.config.field_defs[1].expression, "user.id");
}

#[test]
fn field_defs_import_dedupes_and_counts_conflicts() {
    let base = SessionConfig {
        field_defs: vec![field_def(
            "id-a",
            "authorization",
            SessionLocation::Header,
            "Authorization",
        )],
        ..SessionConfig::default()
    };
    // 第 1 条内容键重复 → 跳过；第 2 条同名不同内容 → 跳过；第 3 条新内容 → 导入。
    let yaml = "version: '1.0'\nkind: fieldDefs\nfieldDefs:\n  - fieldName: authorization\n    position: HEADER\n    expression: Authorization\n  - fieldName: authorization\n    position: HEADER\n    expression: X-Custom\n  - fieldName: sessionId\n    position: BODY_COOKIE\n    expression: sid\n";
    let outcome = import_tab(yaml, SessionTab::FieldDefs, &base).unwrap();
    assert_eq!(outcome.imported, 1);
    assert_eq!(outcome.skipped, 2);
    assert_eq!(outcome.config.field_defs.len(), 2);
    let added = &outcome.config.field_defs[1];
    assert_eq!(added.field_name, "sessionId");
    assert_eq!(added.position, SessionLocation::Header);
    assert!(!added.id.is_empty());
    assert_ne!(added.id, "id-a");
}

#[test]
fn plans_export_embeds_referenced_defs_and_import_remaps_ids() {
    let config = SessionConfig {
        field_defs: vec![
            field_def(
                "id-a",
                "authorization",
                SessionLocation::Header,
                "Authorization",
            ),
            field_def("id-unused", "unused", SessionLocation::Header, "X-Unused"),
            field_def("id-b", "userId", SessionLocation::BodyJson, "user.id"),
        ],
        plans: vec![plan("plan-1", "生产方案", &["id-a", "id-b"])],
        ..SessionConfig::default()
    };
    let yaml = export_tab(&config, SessionTab::Plans).unwrap();
    assert!(yaml.contains("kind: plans"));
    assert!(yaml.contains("id-a"));
    assert!(!yaml.contains("id-unused"));
    assert!(yaml.contains("fieldIds"));

    let outcome = import_tab(&yaml, SessionTab::Plans, &SessionConfig::default()).unwrap();
    assert_eq!(outcome.imported, 1);
    assert_eq!(outcome.imported_field_defs, 2);
    assert_eq!(outcome.config.field_defs.len(), 2);
    let imported_plan = &outcome.config.plans[0];
    assert_eq!(imported_plan.name, "生产方案");
    assert_eq!(imported_plan.field_ids.len(), 2);
    // 重映射后必须指向实际导入的定义 id。
    let def_ids: Vec<&String> = outcome
        .config
        .field_defs
        .iter()
        .map(|def| &def.id)
        .collect();
    for field_id in &imported_plan.field_ids {
        assert!(def_ids.contains(&field_id));
    }
}

#[test]
fn plans_import_reuses_existing_defs_and_dedupes_names() {
    let base = SessionConfig {
        field_defs: vec![field_def(
            "id-a",
            "authorization",
            SessionLocation::Header,
            "Authorization",
        )],
        plans: vec![plan("plan-1", "生产方案", &["id-a"])],
        ..SessionConfig::default()
    };
    // 定义内容与 base 一致（应复用 id-a），方案同名（应跳过），第二条方案引用悬空 id（丢弃）。
    let yaml = "version: '1.0'\nkind: plans\nfieldDefs:\n  - id: file-a\n    fieldName: authorization\n    position: HEADER\n    expression: Authorization\nplans:\n  - name: 生产方案\n    fieldIds: [file-a]\n  - name: 新方案\n    fieldIds: [file-a, ghost]\n";
    let outcome = import_tab(yaml, SessionTab::Plans, &base).unwrap();
    assert_eq!(outcome.imported, 1);
    assert_eq!(outcome.skipped, 1);
    assert_eq!(outcome.imported_field_defs, 0);
    assert_eq!(outcome.config.field_defs.len(), 1);
    let new_plan = outcome
        .config
        .plans
        .iter()
        .find(|p| p.name == "新方案")
        .unwrap();
    assert_eq!(new_plan.field_ids, vec!["id-a".to_string()]);
}

#[test]
fn defaults_import_skips_builtin_and_duplicates() {
    let base = SessionConfig::default();
    let first_builtin = &base.default_fields[0];
    let next_sort = base
        .default_fields
        .iter()
        .map(|f| f.sort_order)
        .max()
        .unwrap()
        + 1;
    let yaml = format!(
        "version: '1.0'\nkind: defaultFields\ndefaultFields:\n  - name: {}\n    location: HEADER\n    expression: {}\n  - name: sessionId\n    location: BODY_JSON\n    expression: meta.sessionId\n  - name: sessionId\n    location: BODY_JSON\n    expression: meta.sessionId\n",
        first_builtin.name, first_builtin.expression
    );
    let outcome = import_tab(&yaml, SessionTab::DefaultFields, &base).unwrap();
    assert_eq!(outcome.imported, 1);
    assert_eq!(outcome.skipped, 2);
    assert_eq!(
        outcome.config.default_fields.len(),
        base.default_fields.len() + 1
    );
    let added = outcome.config.default_fields.last().unwrap();
    assert_eq!(added.name, "sessionId");
    assert_eq!(added.expression, "meta.sessionId");
    assert!(!added.builtin);
    assert_eq!(added.sort_order, next_sort);
}

#[test]
fn defaults_export_excludes_builtin() {
    let mut config = SessionConfig::default();
    config.default_fields.push(custom_default(
        "tenant",
        SessionLocation::Header,
        "X-Tenant",
        100,
    ));
    let yaml = export_tab(&config, SessionTab::DefaultFields).unwrap();
    assert!(yaml.contains("tenant"));
    assert!(!yaml.contains("jsessionid"));
    assert!(!yaml.contains("builtin: true"));
}

#[test]
fn plans_export_embeds_referenced_builtin_defaults_and_import_reuses_ids() {
    let builtin = crate::session::builtin::builtin_default_fields()[0].clone();
    let config = SessionConfig {
        plans: vec![plan("plan-1", "带默认字段", &[&builtin.id])],
        ..SessionConfig::default()
    };
    let yaml = export_tab(&config, SessionTab::Plans).unwrap();
    assert!(yaml.contains("defaultFields"));
    assert!(yaml.contains(&builtin.id));

    let base = SessionConfig::default();
    let outcome = import_tab(&yaml, SessionTab::Plans, &base).unwrap();
    assert_eq!(outcome.imported, 1);
    let imported = &outcome.config.plans[0];
    assert_eq!(imported.field_ids, vec![builtin.id.clone()]);
    assert_eq!(
        outcome.config.default_fields.len(),
        crate::session::builtin::BUILTIN_COUNT
    );
    let mut config = outcome.config;
    config.normalize();
    config.validate().unwrap();
}

#[test]
fn plans_import_appends_embedded_custom_defaults_and_remaps() {
    let tenant = custom_default("tenant", SessionLocation::Header, "X-Tenant", 50);
    let config = SessionConfig {
        plans: vec![plan("plan-1", "租户方案", &[&tenant.id])],
        default_fields: {
            let mut fields = crate::session::builtin::builtin_default_fields();
            fields.push(tenant.clone());
            fields
        },
        ..SessionConfig::default()
    };
    let yaml = export_tab(&config, SessionTab::Plans).unwrap();

    let base = SessionConfig::default();
    let outcome = import_tab(&yaml, SessionTab::Plans, &base).unwrap();
    assert_eq!(
        outcome.config.default_fields.len(),
        crate::session::builtin::BUILTIN_COUNT + 1
    );
    let appended = outcome.config.default_fields.last().unwrap();
    assert_eq!(appended.name, "tenant");
    assert_eq!(appended.expression, "X-Tenant");
    assert!(!appended.builtin);
    assert!(!appended.id.is_empty());
    assert_eq!(outcome.config.plans[0].field_ids, vec![appended.id.clone()]);
    let mut config = outcome.config;
    config.normalize();
    config.validate().unwrap();
}

#[test]
fn plans_import_keeps_direct_references_to_existing_default_ids() {
    let builtin_id = crate::session::builtin::builtin_default_fields()[2]
        .id
        .clone();
    // 手工文件未内嵌 defaultFields，直接引用目标环境已有的内置默认字段 id。
    let yaml = "version: '1.0'\nkind: plans\nplans:\n  - name: 手工方案\n    fieldIds: [ghost-default]\n    domainPatterns: [example\\\\.test]\n";
    let yaml = yaml.replace("ghost-default", &builtin_id);
    let outcome = import_tab(&yaml, SessionTab::Plans, &SessionConfig::default()).unwrap();
    assert_eq!(outcome.config.plans[0].field_ids, vec![builtin_id]);
}

#[test]
fn rejects_bad_version_or_kind() {
    assert!(import_tab(
        "kind: fieldDefs\nfieldDefs: [{fieldName: a, expression: b}]",
        SessionTab::FieldDefs,
        &SessionConfig::default()
    )
    .is_err());
    assert!(import_tab(
        "version: '1.0'\nfieldDefs: [{fieldName: a, expression: b}]",
        SessionTab::FieldDefs,
        &SessionConfig::default()
    )
    .is_err());
    let mismatch = import_tab(
        "version: '1.0'\nkind: plans\nplans: []",
        SessionTab::FieldDefs,
        &SessionConfig::default(),
    );
    assert!(mismatch.unwrap_err().contains("不能导入到"));
    // 数值版本号可接受。
    let numeric = import_tab(
        "version: 1.0\nkind: fieldDefs\nfieldDefs: [{fieldName: a, expression: b}]",
        SessionTab::FieldDefs,
        &SessionConfig::default(),
    );
    assert!(numeric.is_ok());
}

#[test]
fn import_rejects_empty_sections() {
    assert!(import_tab(
        "version: '1.0'\nkind: fieldDefs\nfieldDefs: []",
        SessionTab::FieldDefs,
        &SessionConfig::default()
    )
    .is_err());
    assert!(import_tab(
        "version: '1.0'\nkind: plans\nplans: []",
        SessionTab::Plans,
        &SessionConfig::default()
    )
    .is_err());
    assert!(import_tab(
        "version: '1.0'\nkind: defaultFields\ndefaultFields: []",
        SessionTab::DefaultFields,
        &SessionConfig::default()
    )
    .is_err());
}

#[test]
fn export_rejects_empty_tabs() {
    let config = SessionConfig::default();
    assert!(export_tab(&config, SessionTab::FieldDefs).is_err());
    assert!(export_tab(&config, SessionTab::Plans).is_err());
    assert!(export_tab(&config, SessionTab::DefaultFields).is_err());
}

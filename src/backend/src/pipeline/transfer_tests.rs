use serde_json::json;

use super::super::model::*;
use super::*;

fn node(id: &str, kind: NodeKind, params: serde_json::Value) -> Node {
    Node {
        id: id.to_string(),
        kind,
        name: String::new(),
        enabled: true,
        params: params.as_object().cloned().unwrap_or_default(),
        position: None,
        comment: String::new(),
    }
}

fn script(id: &str, source: &str) -> GoScriptDef {
    GoScriptDef {
        id: id.to_string(),
        name: format!("脚本-{id}"),
        source: source.to_string(),
        files: vec![],
        description: String::new(),
        enabled: true,
        order: 0,
        created_at: String::new(),
        updated_at: String::new(),
    }
}

fn sample_config() -> PipelineConfig {
    let mut config = PipelineConfig {
        enabled: true,
        graphs: vec![Graph {
            id: "g1".into(),
            name: "编码图".into(),
            hook: HookPoint::PreSend,
            direction: Direction::Request,
            enabled: true,
            nodes: vec![
                node("n1", NodeKind::Decode, json!({"codec": "base64"})),
                node(
                    "n2",
                    NodeKind::GoScript,
                    json!({"scriptId": "s1", "timeoutMs": "5000"}),
                ),
            ],
            edges: vec![Edge::new("n1", "n2")],
        }],
        scripts: vec![script("s1", "func transform() {}"), script("s2", "unused")],
        ..Default::default()
    };
    config.normalize();
    config
}

#[test]
fn export_graph_packs_only_referenced_scripts() {
    let config = sample_config();
    let yaml = export_graph_yaml(&config, "g1").unwrap();
    assert!(yaml.starts_with('#'));
    assert!(yaml.contains(GRAPH_FORMAT));
    let value: serde_yaml::Value = serde_yaml::from_str(&yaml).unwrap();
    let scripts = value.get("scripts").and_then(|v| v.as_sequence()).unwrap();
    assert_eq!(scripts.len(), 1);
    assert!(export_graph_yaml(&config, "ghost").is_err());
}

#[test]
fn import_single_graph_into_empty_config() {
    let config = sample_config();
    let yaml = export_graph_yaml(&config, "g1").unwrap();
    let outcome = import_yaml(&yaml, &PipelineConfig::default(), "merge").unwrap();
    assert_eq!(outcome.kind, "graph");
    assert_eq!(outcome.imported_graphs, 1);
    assert_eq!(outcome.imported_scripts, 1);
    assert_eq!(outcome.skipped_graphs, 0);
    assert_eq!(outcome.config.graphs.len(), 1);
    assert_eq!(outcome.config.scripts.len(), 1);
    assert_eq!(outcome.config.graphs[0], config.graphs[0]);
    assert!(outcome.config.validate().is_ok());
}

#[test]
fn import_same_graph_twice_skips_duplicate() {
    let config = sample_config();
    let yaml = export_graph_yaml(&config, "g1").unwrap();
    let once = import_yaml(&yaml, &PipelineConfig::default(), "merge").unwrap();
    let twice = import_yaml(&yaml, &once.config, "merge").unwrap();
    assert_eq!(twice.imported_graphs, 0);
    assert_eq!(twice.skipped_graphs, 1);
    assert_eq!(twice.imported_scripts, 0);
    assert_eq!(twice.skipped_scripts, 1);
    assert_eq!(twice.config.graphs.len(), 1);
}

#[test]
fn import_graph_conflict_regenerates_ids_and_remaps_scripts() {
    let config = sample_config();
    let yaml = export_graph_yaml(&config, "g1").unwrap();
    // 当前配置同图 ID / 同脚本 ID 但内容不同：应重生成图 ID 与脚本 ID 并改写节点引用。
    let mut current = PipelineConfig {
        enabled: true,
        graphs: vec![Graph {
            id: "g1".into(),
            name: "另一张图".into(),
            hook: HookPoint::PreSend,
            direction: Direction::Request,
            enabled: true,
            nodes: vec![],
            edges: vec![],
        }],
        scripts: vec![script("s1", "different source")],
        ..Default::default()
    };
    current.normalize();
    let outcome = import_yaml(&yaml, &current, "merge").unwrap();
    assert_eq!(outcome.imported_graphs, 1);
    assert_eq!(outcome.imported_scripts, 1);
    assert_eq!(outcome.config.graphs.len(), 2);
    assert_eq!(outcome.config.scripts.len(), 2);
    // 钩子启用互斥：导入图顶替同钩子既有启用图。
    assert_eq!(outcome.disabled_graphs, 1);
    assert!(!outcome.config.graphs[0].enabled);
    let imported = &outcome.config.graphs[1];
    assert!(imported.enabled);
    assert_ne!(imported.id, "g1");
    let go_node = imported
        .nodes
        .iter()
        .find(|node| node.kind == NodeKind::GoScript)
        .unwrap();
    let script_id = param_str(&go_node.params, "scriptId");
    assert_ne!(script_id, "s1");
    assert!(outcome
        .config
        .scripts
        .iter()
        .any(|script| script.id == script_id && script.source == "func transform() {}"));
    assert!(outcome.config.validate().is_ok());
}

#[test]
fn export_and_import_whole_config_replace_roundtrip() {
    let config = sample_config();
    let yaml = export_config_yaml(&config).unwrap();
    assert!(yaml.contains(CONFIG_FORMAT));
    let outcome = import_yaml(&yaml, &PipelineConfig::default(), "replace").unwrap();
    assert_eq!(outcome.kind, "config");
    assert_eq!(outcome.config, config);
}

#[test]
fn import_whole_config_merge_skips_identical() {
    let config = sample_config();
    let yaml = export_config_yaml(&config).unwrap();
    let outcome = import_yaml(&yaml, &config, "merge").unwrap();
    assert_eq!(outcome.skipped_graphs, 1);
    assert_eq!(outcome.skipped_scripts, 2);
    assert_eq!(outcome.imported_graphs, 0);
    assert_eq!(outcome.config, config);
}

#[test]
fn import_rejects_broken_yaml_and_unknown_format() {
    assert!(import_yaml("not: [valid", &PipelineConfig::default(), "merge").is_err());
    assert!(import_yaml(
        "format: something-else\ngraphs: []",
        &PipelineConfig::default(),
        "merge"
    )
    .is_err());
    assert!(import_yaml("foo: bar", &PipelineConfig::default(), "merge").is_err());
}

#[test]
fn import_config_replace_keeps_first_enabled_per_hook() {
    // 旧 v1 导出：同钩子两张启用图；replace 迁移保留第一张并计数。
    let yaml = "format: dingdong-pipeline-config\nversion: 1\nenabled: true\ngraphs:\n  - id: g1\n    name: 一\n    hook: preDisplay\n    direction: request\n    enabled: true\n    nodes: []\n    edges: []\n  - id: g2\n    name: 二\n    hook: preDisplay\n    direction: response\n    enabled: true\n    nodes: []\n    edges: []\nscripts: []\n";
    let outcome = import_yaml(yaml, &PipelineConfig::default(), "replace").unwrap();
    assert_eq!(outcome.disabled_graphs, 1);
    assert!(outcome.config.graphs[0].enabled);
    assert!(!outcome.config.graphs[1].enabled);
    assert!(outcome.config.validate().is_ok());
}

#[test]
fn import_single_graph_disables_existing_same_hook_enabled() {
    // 当前配置已有一张 preSend 启用图；导入同钩子启用图时导入者优先。
    let config = sample_config();
    let yaml = export_graph_yaml(&config, "g1").unwrap();
    let mut current = PipelineConfig {
        enabled: true,
        graphs: vec![Graph {
            id: "gx".into(),
            name: "现有图".into(),
            hook: HookPoint::PreSend,
            direction: Direction::Both,
            enabled: true,
            nodes: vec![],
            edges: vec![],
        }],
        ..Default::default()
    };
    current.normalize();
    let outcome = import_yaml(&yaml, &current, "merge").unwrap();
    assert_eq!(outcome.disabled_graphs, 1);
    assert!(!outcome.config.graphs[0].enabled);
    assert!(outcome.config.graphs[1].enabled);
    assert!(outcome.config.validate().is_ok());
}

#[test]
fn import_disabled_graph_keeps_existing_enabled() {
    // 导入图自身未启用：不顶替现有启用图。
    let mut config = sample_config();
    config.graphs[0].enabled = false;
    let yaml = export_graph_yaml(&config, "g1").unwrap();
    let mut current = PipelineConfig {
        enabled: true,
        graphs: vec![Graph {
            id: "gx".into(),
            name: "现有图".into(),
            hook: HookPoint::PreSend,
            direction: Direction::Both,
            enabled: true,
            nodes: vec![],
            edges: vec![],
        }],
        ..Default::default()
    };
    current.normalize();
    let outcome = import_yaml(&yaml, &current, "merge").unwrap();
    assert_eq!(outcome.disabled_graphs, 0);
    assert!(outcome.config.graphs[0].enabled);
    assert!(!outcome.config.graphs[1].enabled);
    assert!(outcome.config.validate().is_ok());
}

#[test]
fn import_manual_graphs_does_not_disable_existing_manual() {
    let mut imported_cfg = sample_config();
    imported_cfg.graphs.push(Graph {
        id: "gm-new".into(),
        name: "手动新图".into(),
        hook: HookPoint::Manual,
        direction: Direction::Request,
        enabled: true,
        nodes: vec![],
        edges: vec![],
    });
    let yaml = export_graph_yaml(&imported_cfg, "gm-new").unwrap();
    let mut current = PipelineConfig {
        enabled: true,
        graphs: vec![
            Graph {
                id: "gm-1".into(),
                name: "手动一".into(),
                hook: HookPoint::Manual,
                direction: Direction::Request,
                enabled: true,
                nodes: vec![],
                edges: vec![],
            },
            Graph {
                id: "gm-2".into(),
                name: "手动二".into(),
                hook: HookPoint::Manual,
                direction: Direction::Response,
                enabled: true,
                nodes: vec![],
                edges: vec![],
            },
            Graph {
                id: "g-pre".into(),
                name: "自动".into(),
                hook: HookPoint::PreSend,
                direction: Direction::Request,
                enabled: true,
                nodes: vec![],
                edges: vec![],
            },
        ],
        ..Default::default()
    };
    current.normalize();
    let outcome = import_yaml(&yaml, &current, "merge").unwrap();
    assert_eq!(outcome.disabled_graphs, 0);
    assert!(outcome.config.graphs.iter().all(|graph| graph.enabled));
    assert_eq!(
        outcome
            .config
            .graphs
            .iter()
            .filter(|graph| graph.hook == HookPoint::Manual)
            .count(),
        3
    );
    assert!(outcome.config.validate().is_ok());

    let full = export_config_yaml(&imported_cfg).unwrap();
    let replaced = import_yaml(&full, &PipelineConfig::default(), "replace").unwrap();
    assert!(replaced
        .config
        .graphs
        .iter()
        .any(|graph| graph.hook == HookPoint::Manual && graph.enabled));
    assert!(replaced.config.validate().is_ok());
}

#[test]
fn import_exclusive_manual_graph_takes_over_existing_enabled() {
    let mut imported = PipelineConfig {
        enabled: false,
        graphs: vec![Graph {
            id: "gm-new".into(),
            name: "手动新图".into(),
            hook: HookPoint::Manual,
            direction: Direction::Request,
            enabled: true,
            nodes: vec![],
            edges: vec![],
        }],
        ..Default::default()
    };
    imported.normalize();
    let yaml = export_config_yaml(&imported).unwrap();
    let mut current = PipelineConfig {
        enabled: false,
        manual_activation: ManualActivationMode::Exclusive,
        graphs: vec![Graph {
            id: "gm-old".into(),
            name: "手动旧图".into(),
            hook: HookPoint::Manual,
            direction: Direction::Request,
            enabled: true,
            nodes: vec![],
            edges: vec![],
        }],
        ..Default::default()
    };
    current.normalize();
    let outcome = import_yaml(&yaml, &current, "merge").unwrap();
    assert_eq!(outcome.disabled_graphs, 1);
    let old = outcome
        .config
        .graphs
        .iter()
        .find(|graph| graph.id == "gm-old")
        .unwrap();
    let new = outcome
        .config
        .graphs
        .iter()
        .find(|graph| graph.id == "gm-new")
        .unwrap();
    assert!(!old.enabled);
    assert!(new.enabled);
    assert_eq!(
        outcome.config.manual_activation,
        ManualActivationMode::Exclusive
    );
    assert!(outcome.config.validate().is_ok());
}

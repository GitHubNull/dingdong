use super::*;

#[test]
fn numeric_params_accept_json_numbers_and_strings() {
    let params = serde_json::json!({
        "num": 42,
        "str": " 7 ",
        "zero": "0",
        "empty": "",
        "bad": "abc",
        "neg": "-1"
    });
    let map = params.as_object().unwrap();
    assert_eq!(param_u64(map, "num", 1), 42);
    assert_eq!(param_u64(map, "str", 1), 7);
    assert_eq!(param_u64(map, "zero", 1), 0);
    assert_eq!(param_u64(map, "empty", 9), 9);
    assert_eq!(param_u64(map, "missing", 9), 9);
    assert_eq!(param_u64(map, "bad", 9), 9);
    assert!(param_opt_u64(map, "bad").is_err());
    assert!(param_opt_u64(map, "neg").is_err());
}

fn node(id: &str, kind: NodeKind) -> Node {
    Node {
        id: id.to_string(),
        kind,
        name: String::new(),
        enabled: true,
        params: serde_json::Map::new(),
        position: None,
        comment: String::new(),
    }
}

fn graph(id: &str, nodes: Vec<Node>, edges: Vec<Edge>) -> Graph {
    Graph {
        id: id.to_string(),
        name: format!("g-{id}"),
        hook: HookPoint::PreDisplay,
        direction: Direction::Both,
        enabled: true,
        nodes,
        edges,
    }
}

#[test]
fn normalize_assigns_ids_and_names() {
    let mut config = PipelineConfig {
        enabled: true,
        graphs: vec![graph("", vec![node("", NodeKind::Decode)], vec![])],
        ..Default::default()
    };
    config.normalize();
    let graph = &config.graphs[0];
    assert!(!graph.id.is_empty());
    assert!(!graph.nodes[0].id.is_empty());
    assert_eq!(graph.nodes[0].name, "解码");
    assert!(config.validate().is_ok());
}

#[test]
fn validate_rejects_dangling_and_self_edges() {
    let dangling = graph(
        "g1",
        vec![node("n1", NodeKind::Decode)],
        vec![Edge::new("n1", "n9")],
    );
    let config = PipelineConfig {
        enabled: true,
        graphs: vec![dangling],
        ..Default::default()
    };
    assert!(config.validate().is_err());
    let self_loop = graph(
        "g2",
        vec![node("n1", NodeKind::Decode)],
        vec![Edge::new("n1", "n1")],
    );
    let config = PipelineConfig {
        enabled: true,
        graphs: vec![self_loop],
        ..Default::default()
    };
    assert!(config.validate().is_err());
}

#[test]
fn validate_rejects_cycles() {
    let cyclic = graph(
        "g3",
        vec![node("a", NodeKind::Decode), node("b", NodeKind::Encode)],
        vec![Edge::new("a", "b"), Edge::new("b", "a")],
    );
    let config = PipelineConfig {
        enabled: true,
        graphs: vec![cyclic],
        ..Default::default()
    };
    assert!(config.validate().is_err());
}

#[test]
fn validate_rejects_unknown_script_ref() {
    let mut bad = node("n1", NodeKind::GoScript);
    bad.params
        .insert("scriptId".to_string(), serde_json::json!("ghost"));
    let config = PipelineConfig {
        enabled: true,
        graphs: vec![graph("g4", vec![bad], vec![])],
        ..Default::default()
    };
    assert!(config.validate().is_err());
}

#[test]
fn direction_matching() {
    assert!(Direction::Both.matches(Direction::Request));
    assert!(Direction::Request.matches(Direction::Request));
    assert!(!Direction::Request.matches(Direction::Response));
}

#[test]
fn hook_live_flags() {
    assert!(HookPoint::PreSend.is_live());
    assert!(HookPoint::PostReceive.is_live());
    assert!(HookPoint::PreDisplay.is_live());
    assert!(!HookPoint::PostSend.is_live());
    assert!(!HookPoint::PostDisplay.is_live());
}

#[test]
fn yaml_roundtrip() {
    let mut config = PipelineConfig {
        enabled: true,
        graphs: vec![graph("g1", vec![node("n1", NodeKind::Decrypt)], vec![])],
        ..Default::default()
    };
    config.normalize();
    let yaml = serde_yaml::to_string(&config).unwrap();
    let parsed: PipelineConfig = serde_yaml::from_str(&yaml).unwrap();
    assert_eq!(parsed, config);
}

#[test]
fn validate_rejects_edges_touching_comment_node() {
    let config = PipelineConfig {
        enabled: true,
        graphs: vec![graph(
            "g5",
            vec![node("c1", NodeKind::Comment), node("n1", NodeKind::Decode)],
            vec![Edge::new("c1", "n1")],
        )],
        ..Default::default()
    };
    let error = config.validate().unwrap_err();
    assert!(error.contains("注释节点"));
}

#[test]
fn new_node_kinds_and_comment_roundtrip() {
    let mut inject = node("i1", NodeKind::Inject);
    inject.comment = "种子说明".into();
    let mut config = PipelineConfig {
        enabled: true,
        graphs: vec![graph(
            "g6",
            vec![
                inject,
                node("d1", NodeKind::Debug),
                node("c1", NodeKind::Comment),
            ],
            vec![],
        )],
        ..Default::default()
    };
    config.normalize();
    assert!(config.validate().is_ok());
    let yaml = serde_yaml::to_string(&config).unwrap();
    let parsed: PipelineConfig = serde_yaml::from_str(&yaml).unwrap();
    assert_eq!(parsed, config);
    assert_eq!(parsed.graphs[0].nodes[0].comment, "种子说明");
    assert_eq!(parsed.graphs[0].nodes[0].kind, NodeKind::Inject);
    assert_eq!(parsed.graphs[0].nodes[1].kind, NodeKind::Debug);
    assert_eq!(parsed.graphs[0].nodes[2].kind, NodeKind::Comment);
}

#[test]
fn manual_hook_serde_and_flags() {
    assert_eq!(serde_json::to_value(HookPoint::Manual).unwrap(), "manual");
    let parsed: HookPoint = serde_json::from_str("\"manual\"").unwrap();
    assert_eq!(parsed, HookPoint::Manual);
    assert!(!HookPoint::Manual.is_live());
    assert!(!HookPoint::Manual.exclusive());
    assert!(HookPoint::PreSend.exclusive());
    assert_eq!(hook_label(HookPoint::Manual), "手动执行");
}

#[test]
fn enforce_keeps_multiple_enabled_manual_graphs() {
    let with_hook = |id: &str, hook: HookPoint| {
        let mut item = graph(id, vec![], vec![]);
        item.hook = hook;
        item
    };
    let mut config = PipelineConfig {
        enabled: true,
        graphs: vec![
            with_hook("m1", HookPoint::Manual),
            with_hook("m2", HookPoint::Manual),
            with_hook("p1", HookPoint::PreSend),
            with_hook("p2", HookPoint::PreSend),
        ],
        ..Default::default()
    };
    let notices = config.enforce_single_enabled_per_hook();
    assert_eq!(notices.len(), 1);
    assert!(notices[0].contains("g-p2"));
    assert!(config.graphs[0].enabled);
    assert!(config.graphs[1].enabled);
    assert!(config.graphs[2].enabled);
    assert!(!config.graphs[3].enabled);
    assert!(config.validate().is_ok());
}

#[test]
fn manual_activation_mode_serde_defaults_to_multi() {
    assert_eq!(
        serde_json::to_value(ManualActivationMode::Exclusive).unwrap(),
        "exclusive"
    );
    assert_eq!(
        serde_json::to_value(ManualActivationMode::Multi).unwrap(),
        "multi"
    );
    // 旧 YAML 无 manualActivation 字段：缺省 multi，行为不变。
    let parsed: PipelineConfig = serde_yaml::from_str("version: 2\nenabled: false\n").unwrap();
    assert_eq!(parsed.manual_activation, ManualActivationMode::Multi);
    // 字段随配置往返。
    let config = PipelineConfig {
        manual_activation: ManualActivationMode::Exclusive,
        ..Default::default()
    };
    let yaml = serde_yaml::to_string(&config).unwrap();
    assert!(yaml.contains("manualActivation: exclusive"));
    let roundtrip: PipelineConfig = serde_yaml::from_str(&yaml).unwrap();
    assert_eq!(roundtrip.manual_activation, ManualActivationMode::Exclusive);
}

#[test]
fn exclusive_manual_activation_enforces_single_manual_graph() {
    let with_hook = |id: &str, hook: HookPoint| {
        let mut item = graph(id, vec![], vec![]);
        item.hook = hook;
        item
    };
    let mut config = PipelineConfig {
        enabled: true,
        manual_activation: ManualActivationMode::Exclusive,
        graphs: vec![
            with_hook("m1", HookPoint::Manual),
            with_hook("m2", HookPoint::Manual),
            with_hook("p1", HookPoint::PreSend),
        ],
        ..Default::default()
    };
    // 未归一时校验直接拒绝：互斥模式下 manual 同样至多一张启用。
    assert!(config.validate().is_err());
    let notices = config.enforce_single_enabled_per_hook();
    assert_eq!(notices.len(), 1);
    assert!(config.graphs[0].enabled);
    assert!(!config.graphs[1].enabled);
    assert!(config.graphs[2].enabled);
    assert!(config.validate().is_ok());
}

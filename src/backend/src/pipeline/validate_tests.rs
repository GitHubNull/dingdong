use serde_json::json;

use super::super::model::*;

fn node(id: &str, kind: NodeKind) -> Node {
    node_with_params(id, kind, json!({}))
}

fn node_with_params(id: &str, kind: NodeKind, params: serde_json::Value) -> Node {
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

fn graph(id: &str, hook: HookPoint, direction: Direction, enabled: bool) -> Graph {
    Graph {
        id: id.to_string(),
        name: format!("g-{id}"),
        hook,
        direction,
        enabled,
        nodes: vec![],
        edges: vec![],
    }
}

fn config(graphs: Vec<Graph>) -> PipelineConfig {
    let mut config = PipelineConfig {
        enabled: true,
        graphs,
        ..Default::default()
    };
    config.normalize();
    config
}

#[test]
fn validate_rejects_two_enabled_graphs_same_hook() {
    let cfg = config(vec![
        graph("g1", HookPoint::PreDisplay, Direction::Both, true),
        graph("g2", HookPoint::PreDisplay, Direction::Both, true),
    ]);
    let error = cfg.validate().unwrap_err();
    assert!(error.contains("只能启用一张图"), "unexpected: {error}");
    assert!(error.contains("显示前"));
}

#[test]
fn validate_rejects_same_hook_even_with_different_directions() {
    let cfg = config(vec![
        graph("g1", HookPoint::PreSend, Direction::Request, true),
        graph("g2", HookPoint::PreSend, Direction::Response, true),
    ]);
    let error = cfg.validate().unwrap_err();
    assert!(error.contains("只能启用一张图"), "unexpected: {error}");
}

#[test]
fn validate_allows_enabled_graphs_on_different_hooks() {
    let cfg = config(vec![
        graph("g1", HookPoint::PreSend, Direction::Both, true),
        graph("g2", HookPoint::PreDisplay, Direction::Both, true),
        graph("g3", HookPoint::PreSend, Direction::Both, false),
    ]);
    assert!(cfg.validate().is_ok());
}

#[test]
fn enforce_keeps_first_enabled_and_reports_rest() {
    let mut cfg = config(vec![
        graph("g1", HookPoint::PreDisplay, Direction::Both, true),
        graph("g2", HookPoint::PreDisplay, Direction::Request, true),
        graph("g3", HookPoint::PreSend, Direction::Both, true),
        graph("g4", HookPoint::PreDisplay, Direction::Response, false),
    ]);
    let notices = cfg.enforce_single_enabled_per_hook();
    assert_eq!(notices.len(), 1);
    assert!(notices[0].contains("g-g2"));
    assert!(cfg.graphs[0].enabled);
    assert!(!cfg.graphs[1].enabled);
    assert!(cfg.graphs[2].enabled);
    assert!(cfg.validate().is_ok());
    // 幂等：再次执行不再产生提示。
    assert!(cfg.enforce_single_enabled_per_hook().is_empty());
}

#[test]
fn enabled_graph_returns_first_enabled_per_hook() {
    let cfg = config(vec![
        graph("g1", HookPoint::PreDisplay, Direction::Both, false),
        graph("g2", HookPoint::PreDisplay, Direction::Both, true),
        graph("g3", HookPoint::PreDisplay, Direction::Both, true),
    ]);
    assert_eq!(
        cfg.enabled_graph(HookPoint::PreDisplay)
            .map(|g| g.id.as_str()),
        Some("g2")
    );
    assert!(cfg.enabled_graph(HookPoint::PostReceive).is_none());
}

#[test]
fn edge_from_port_yaml_roundtrip() {
    let mut g = graph("g1", HookPoint::PreDisplay, Direction::Both, true);
    g.nodes = vec![node("a", NodeKind::Decode), node("b", NodeKind::Encode)];
    g.edges = vec![Edge::new("a", "b"), Edge::with_port("a", 2, "b")];
    // 端口越界（decode 只有端口 0）应先报错，证明校验生效。
    let cfg = config(vec![g.clone()]);
    let error = cfg.validate().unwrap_err();
    assert!(error.contains("端口越界"), "unexpected: {error}");

    g.edges = vec![Edge::new("a", "b")];
    let cfg = config(vec![g]);
    let yaml = serde_yaml::to_string(&cfg).unwrap();
    assert!(!yaml.contains("fromPort"), "端口 0 不应序列化: {yaml}");
    let parsed: PipelineConfig = serde_yaml::from_str(&yaml).unwrap();
    assert_eq!(parsed, cfg);
}

#[test]
fn validate_rejects_duplicate_edges_with_same_port() {
    let mut g = graph("g1", HookPoint::PreDisplay, Direction::Both, true);
    g.nodes = vec![node("a", NodeKind::Decode), node("b", NodeKind::Encode)];
    g.edges = vec![Edge::new("a", "b"), Edge::new("a", "b")];
    let cfg = config(vec![g]);
    let error = cfg.validate().unwrap_err();
    assert!(error.contains("重复连线"), "unexpected: {error}");
}

#[test]
fn validate_switch_port_bounds_and_rule_cap() {
    let mut g = graph("g1", HookPoint::PreDisplay, Direction::Both, true);
    let switch = node_with_params(
        "sw",
        NodeKind::Switch,
        json!({"rules": [{"op": "always"}], "otherwise": true}),
    );
    let target = node("b", NodeKind::Encode);
    g.nodes = vec![switch, target];
    g.edges = vec![Edge::with_port("sw", 1, "b")];
    let cfg = config(vec![g.clone()]);
    assert!(cfg.validate().is_ok());

    // 端口 2 超出声明（规则 1 + 否则 = 2 个端口）。
    g.edges = vec![Edge::with_port("sw", 2, "b")];
    let cfg = config(vec![g.clone()]);
    assert!(cfg.validate().unwrap_err().contains("端口越界"));

    // 规则数超限（8 规则 + 否则 = 9 > 8）。
    let rules: Vec<serde_json::Value> = (0..8).map(|_| json!({"op": "always"})).collect();
    g.nodes = vec![
        node_with_params(
            "sw",
            NodeKind::Switch,
            json!({"rules": rules, "otherwise": true}),
        ),
        node("b", NodeKind::Encode),
    ];
    g.edges = vec![];
    let cfg = config(vec![g]);
    assert!(cfg.validate().unwrap_err().contains("规则数超过上限"));
}

#[test]
fn validate_hook_boundary_cardinality_and_edges() {
    // 每图至多一个接收钩子。
    let mut g = graph("g1", HookPoint::PreDisplay, Direction::Both, true);
    g.nodes = vec![
        node("in1", NodeKind::HookIn),
        node("in2", NodeKind::HookIn),
        node("out", NodeKind::HookOut),
    ];
    let cfg = config(vec![g.clone()]);
    let error = cfg.validate().unwrap_err();
    assert!(error.contains("至多一个接收钩子"), "unexpected: {error}");

    // 每图至多一个返回钩子。
    g.nodes = vec![
        node("in1", NodeKind::HookIn),
        node("o1", NodeKind::HookOut),
        node("o2", NodeKind::HookOut),
    ];
    let cfg = config(vec![g.clone()]);
    let error = cfg.validate().unwrap_err();
    assert!(error.contains("至多一个返回钩子"), "unexpected: {error}");

    // 接收钩子不能作为连线目标。
    g.nodes = vec![node("a", NodeKind::Decode), node("in1", NodeKind::HookIn)];
    g.edges = vec![Edge::new("a", "in1")];
    let cfg = config(vec![g.clone()]);
    let error = cfg.validate().unwrap_err();
    assert!(
        error.contains("接收钩子节点不能作为连线目标"),
        "unexpected: {error}"
    );

    // 终点节点无输出端口：debug 出边按端口越界拒绝。
    g.nodes = vec![node("d", NodeKind::Debug), node("a", NodeKind::Decode)];
    g.edges = vec![Edge::new("d", "a")];
    let cfg = config(vec![g.clone()]);
    let error = cfg.validate().unwrap_err();
    assert!(error.contains("端口越界"), "unexpected: {error}");

    // 返回钩子出边同样拒绝。
    g.nodes = vec![node("o", NodeKind::HookOut), node("a", NodeKind::Decode)];
    g.edges = vec![Edge::new("o", "a")];
    let cfg = config(vec![g.clone()]);
    let error = cfg.validate().unwrap_err();
    assert!(error.contains("端口越界"), "unexpected: {error}");

    // 合法边界链：接收钩子 → 解码 → 返回钩子。
    g.nodes = vec![
        node("in1", NodeKind::HookIn),
        node("a", NodeKind::Decode),
        node("o1", NodeKind::HookOut),
    ];
    g.edges = vec![Edge::new("in1", "a"), Edge::new("a", "o1")];
    let cfg = config(vec![g]);
    assert!(cfg.validate().is_ok());
}

#[test]
fn validate_allows_multiple_enabled_manual_graphs() {
    let cfg = config(vec![
        graph("m1", HookPoint::Manual, Direction::Request, true),
        graph("m2", HookPoint::Manual, Direction::Response, true),
        graph("m3", HookPoint::Manual, Direction::Both, true),
    ]);
    assert!(cfg.validate().is_ok());
}

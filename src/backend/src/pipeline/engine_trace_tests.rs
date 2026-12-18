use std::collections::BTreeMap;
use std::path::PathBuf;

use serde_json::json;

use super::super::context::ExecContext;
use super::super::model::*;
use super::super::ports::HookMessage;
use super::*;

fn cache_dir() -> PathBuf {
    std::env::temp_dir().join("dingdong-pipeline-trace-tests")
}

fn node(id: &str, kind: NodeKind, params: serde_json::Value) -> Node {
    Node {
        id: id.to_string(),
        kind,
        name: id.to_string(),
        enabled: true,
        params: params.as_object().cloned().unwrap_or_default(),
        position: None,
        comment: String::new(),
    }
}

fn graph(nodes: Vec<Node>, edges: Vec<Edge>) -> Graph {
    Graph {
        id: "g1".to_string(),
        name: "追踪图".to_string(),
        hook: HookPoint::PreDisplay,
        direction: Direction::Both,
        enabled: true,
        nodes,
        edges,
    }
}

fn request(body: &[u8]) -> HookMessage {
    HookMessage::request("POST", "http://a.test/", BTreeMap::new(), body.to_vec())
}

#[tokio::test]
async fn all_mode_records_step_after_each_node() {
    let encode = node(
        "n1",
        NodeKind::Encode,
        json!({"codec": "base64", "target": {"location": "body"}}),
    );
    let extract = node(
        "n2",
        NodeKind::Extract,
        json!({"source": "body", "saveAs": "echo"}),
    );
    let graph = graph(
        vec![encode, extract],
        vec![Edge {
            from: "n1".into(),
            to: "n2".into(),
        }],
    );
    let mut message = request(b"hi");
    let mut ctx = ExecContext::new();
    let result = run_graph_with_mode(
        &graph,
        &[],
        &cache_dir(),
        &mut message,
        &mut ctx,
        Some(TraceMode::All),
    )
    .await;
    assert!(result.applied);
    assert_eq!(result.steps.len(), 2);
    assert_eq!(result.steps[0].node_id, "n1");
    assert_eq!(result.steps[0].message.body, b"aGk=");
    assert_eq!(result.steps[1].node_id, "n2");
    assert_eq!(
        result.steps[1].vars.get("echo").map(String::as_str),
        Some("aGk=")
    );
}

#[tokio::test]
async fn comment_node_is_not_in_outcomes_or_steps() {
    let graph = graph(
        vec![
            node("c1", NodeKind::Comment, json!({"text": "说明"})),
            node(
                "n1",
                NodeKind::Encode,
                json!({"codec": "base64", "target": {"location": "body"}}),
            ),
        ],
        vec![],
    );
    let mut message = request(b"hi");
    let mut ctx = ExecContext::new();
    let result = run_graph_with_mode(
        &graph,
        &[],
        &cache_dir(),
        &mut message,
        &mut ctx,
        Some(TraceMode::All),
    )
    .await;
    assert_eq!(result.outcomes.len(), 1);
    assert_eq!(result.steps.len(), 1);
    assert_eq!(result.steps[0].node_id, "n1");
}

#[tokio::test]
async fn debug_only_mode_traces_only_listen_live_debug_nodes() {
    let silent = node("d1", NodeKind::Debug, json!({"output": "all"}));
    let live = node(
        "d2",
        NodeKind::Debug,
        json!({"output": "body", "listenLive": true}),
    );
    let graph = graph(vec![silent, live], vec![]);
    let mut message = request(b"hi");
    let mut ctx = ExecContext::new();
    let result = run_graph_with_mode(
        &graph,
        &[],
        &cache_dir(),
        &mut message,
        &mut ctx,
        Some(TraceMode::DebugOnly),
    )
    .await;
    assert_eq!(result.steps.len(), 1);
    assert_eq!(result.steps[0].node_id, "d2");
    assert_eq!(result.steps[0].kind, NodeKind::Debug);
    assert_eq!(result.steps[0].message.body, b"hi");

    let result = run_graph_with_mode(&graph, &[], &cache_dir(), &mut message, &mut ctx, None).await;
    assert!(result.steps.is_empty());
}

#[test]
fn downstream_subgraph_keeps_reachable_nodes_and_edges() {
    let graph = graph(
        vec![
            node("i1", NodeKind::Inject, json!({})),
            node("a", NodeKind::Encode, json!({})),
            node("b", NodeKind::Encode, json!({})),
            node("other", NodeKind::Decode, json!({})),
        ],
        vec![
            Edge {
                from: "i1".into(),
                to: "a".into(),
            },
            Edge {
                from: "a".into(),
                to: "b".into(),
            },
        ],
    );
    let sub = downstream_subgraph(&graph, "i1").unwrap();
    let ids: Vec<&str> = sub.nodes.iter().map(|node| node.id.as_str()).collect();
    assert_eq!(ids, vec!["i1", "a", "b"]);
    assert_eq!(sub.edges.len(), 2);
    assert!(downstream_subgraph(&graph, "ghost").is_err());
}

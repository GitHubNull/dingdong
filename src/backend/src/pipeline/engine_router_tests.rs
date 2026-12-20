use std::collections::BTreeMap;
use std::path::PathBuf;

use serde_json::json;

use super::super::context::ExecContext;
use super::super::engine::{run_graph, TRACE_VERSION};
use super::super::model::*;
use super::super::ports::HookMessage;

fn cache_dir() -> PathBuf {
    std::env::temp_dir().join("dingdong-pipeline-router-tests")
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
        name: "路由测试图".to_string(),
        hook: HookPoint::PreDisplay,
        direction: Direction::Both,
        enabled: true,
        nodes,
        edges,
    }
}

fn request_message(body: &[u8]) -> HookMessage {
    HookMessage::request(
        "POST",
        "http://a.test/api",
        BTreeMap::from([("X-Key".to_string(), "0123456789abcdef".to_string())]),
        body.to_vec(),
    )
}

#[test]
fn merge_packets_main_and_seq_rules() {
    use super::super::engine_nodes::{merge_packets, MergedInput};
    use super::super::engine_types::{Packet, SeqBatch, SeqItem};

    // 空输入 → Main（源节点）。
    assert!(matches!(
        merge_packets(vec![]).unwrap(),
        MergedInput::Main(0)
    ));
    // 多个 Main 合并为 1。
    assert!(matches!(
        merge_packets(vec![Packet::Main, Packet::Main]).unwrap(),
        MergedInput::Main(2)
    ));
    // Seq 按声明顺序拼接。
    let frame = |body: &[u8]| SeqItem {
        message: request_message(body),
        vars: BTreeMap::new(),
    };
    let batch = |bodies: &[&[u8]]| SeqBatch {
        items: bodies.iter().map(|body| frame(body)).collect(),
    };
    let merged = merge_packets(vec![
        Packet::Seq(batch(&[b"a"])),
        Packet::Seq(batch(&[b"b", b"c"])),
    ])
    .unwrap();
    match merged {
        MergedInput::Seq(batch) => {
            assert_eq!(batch.frames(), 3);
            assert_eq!(batch.items[1].message.body, b"b");
        }
        MergedInput::Main(_) => panic!("应为序列输入"),
    }
    // Main 与 Seq 混合报错。
    assert!(merge_packets(vec![Packet::Main, Packet::Seq(batch(&[b"a"]))]).is_err());
    assert!(merge_packets(vec![Packet::Seq(batch(&[b"a"])), Packet::Main]).is_err());
}

#[tokio::test]
async fn disabled_node_passthrough_keeps_downstream_active() {
    let encode_params = || json!({"codec": "base64", "target": {"location": "body"}});
    let mut middle = node("n2", NodeKind::Encode, encode_params());
    middle.enabled = false;
    let graph = graph(
        vec![
            node("n1", NodeKind::Encode, encode_params()),
            middle,
            node("n3", NodeKind::Encode, encode_params()),
        ],
        vec![Edge::new("n1", "n2"), Edge::new("n2", "n3")],
    );
    let mut message = request_message(b"abc");
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    // 三个节点都激活；中间节点透传，首尾各编码一次。
    assert_eq!(result.outcomes.len(), 3);
    assert!(result.outcomes.iter().all(|outcome| outcome.active));
    assert!(result.outcomes[1].skipped);
    assert_eq!(result.outcomes[1].ports, vec![0]);
    assert_eq!(message.body, b"WVdKag==");
    // 两条边都有帧流过。
    assert_eq!(result.edges.len(), 2);
    assert!(result.edges.iter().all(|trace| trace.frames == 1));
}

#[tokio::test]
async fn diamond_merges_main_and_records_edge_frames() {
    let encode_params = || json!({"codec": "base64", "target": {"location": "body"}});
    let graph = graph(
        vec![
            node("a", NodeKind::Encode, encode_params()),
            node("b", NodeKind::Encode, encode_params()),
            node("c", NodeKind::Encode, encode_params()),
            node("d", NodeKind::Encode, encode_params()),
        ],
        vec![
            Edge::new("a", "b"),
            Edge::new("a", "c"),
            Edge::new("b", "d"),
            Edge::new("c", "d"),
        ],
    );
    let mut message = request_message(b"abc");
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(result.outcomes.iter().all(|outcome| outcome.ok));
    // d 收到两路 Main（合并执行一次）。
    let d = result
        .outcomes
        .iter()
        .find(|outcome| outcome.node_id == "d")
        .unwrap();
    assert_eq!(d.frames_in, 2);
    // 四条边各 1 帧。
    assert_eq!(result.edges.len(), 4);
    assert!(result.edges.iter().all(|trace| trace.frames == 1));
    assert_eq!(result.trace_version, TRACE_VERSION);
}

#[tokio::test]
async fn seq_input_to_legacy_node_fails_graph_open() {
    use super::super::engine_types::{Packet, SeqBatch, SeqItem};
    let legacy = node("n1", NodeKind::Encode, json!({}));
    let batch = SeqBatch {
        items: vec![SeqItem {
            message: request_message(b"x"),
            vars: BTreeMap::new(),
        }],
    };
    let mut message = request_message(b"abc");
    let mut ctx = ExecContext::new();
    let result = super::super::engine_nodes::execute_activated(
        &legacy,
        HookPoint::PreDisplay,
        &[],
        &cache_dir(),
        &mut message,
        &mut ctx,
        vec![Packet::Seq(batch)],
    )
    .await;
    assert!(result.unwrap_err().contains("不支持序列输入"));
    assert_eq!(message.body, b"abc");
}

#[tokio::test]
async fn split_function_join_end_to_end() {
    // 组合验收：split(array) → function（逐帧加工）→ join(array) 折叠回 Main。
    let code = r#"
func handle(msg *FnMessage) ([]FnOutput, error) {
    out := FnOutput{Port: 0}
    out.SetPayload([]byte(strings.ToUpper(msg.PayloadText)))
    return []FnOutput{out}, nil
}
"#;
    let split = node(
        "n1",
        NodeKind::Split,
        json!({"mode": "delimiter", "delimiter": ","}),
    );
    let function = node("n2", NodeKind::Function, json!({"code": code}));
    let join = node(
        "n3",
        NodeKind::Join,
        json!({"mode": "text", "separator": "-"}),
    );
    let graph = graph(
        vec![split, function, join],
        vec![Edge::new("n1", "n2"), Edge::new("n2", "n3")],
    );
    let mut message = request_message(b"a,b");
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(
        result.outcomes.iter().all(|outcome| outcome.ok),
        "outcomes: {:?}",
        result.outcomes.iter().map(|o| &o.error).collect::<Vec<_>>()
    );
    assert!(result.applied);
    assert_eq!(message.body, b"A-B");
    // 边轨迹：两条边均有帧流过。
    assert_eq!(result.edges.len(), 2);
    assert_eq!(result.edges[0].frames, 2); // split → function：2 帧
    assert_eq!(result.edges[1].frames, 2); // function → join：2 帧
}

#[tokio::test]
async fn residual_seq_without_join_is_dropped_safely() {
    // 残余序列无人归并：运行结束丢弃，不写回、不报错。
    let split = node("n1", NodeKind::Split, json!({"mode": "array"}));
    let debug = node("n2", NodeKind::Debug, json!({}));
    let graph = graph(vec![split, debug], vec![Edge::new("n1", "n2")]);
    let mut message = request_message(br#"["a","b"]"#);
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(!result.applied); // 工作副本未被改动
    assert_eq!(message.body, br#"["a","b"]"#);
}

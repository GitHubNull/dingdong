use std::collections::BTreeMap;
use std::path::PathBuf;

use serde_json::json;

use super::super::context::ExecContext;
use super::super::model::*;
use super::super::ports::HookMessage;
use super::*;

fn cache_dir() -> PathBuf {
    std::env::temp_dir().join("dingdong-pipeline-engine-tests")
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
        name: "测试图".to_string(),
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

#[tokio::test]
async fn extract_then_decrypt_aes_cbc_end_to_end() {
    // 场景：响应头 X-Key 携带密钥，body 是 base64(AES-128-CBC(明文))。
    let key = b"0123456789abcdef";
    let iv = [0u8; 16];
    let cipher = super::super::crypto_sym::sym_encrypt(
        super::super::crypto_sym::SymAlgorithm::Aes128Cbc,
        key,
        &iv,
        "明文内容".as_bytes(),
    )
    .unwrap();
    use base64::Engine;
    let body = base64::engine::general_purpose::STANDARD.encode(&cipher);

    let extract = node(
        "n1",
        NodeKind::Extract,
        json!({"source": "header", "selector": "X-Key", "saveAs": "key"}),
    );
    let mut decrypt_params = json!({
        "algorithm": "aes-128-cbc",
        "key": "{{key}}",
        "iv": "AAAAAAAAAAAAAAAAAAAAAA==",
        "ivEncoding": "base64",
        "inputEncoding": "base64",
        "target": {"location": "body"}
    });
    decrypt_params
        .as_object_mut()
        .unwrap()
        .insert("outputEncoding".into(), json!("raw"));
    let decrypt = node("n2", NodeKind::Decrypt, decrypt_params);
    let graph = graph(vec![extract, decrypt], vec![Edge::new("n1", "n2")]);

    let mut message = request_message(body.as_bytes());
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(result.applied);
    assert!(result.outcomes.iter().all(|outcome| outcome.ok));
    assert_eq!(message.body, "明文内容".as_bytes());
    assert_eq!(ctx.get("key"), Some("0123456789abcdef"));
}

#[tokio::test]
async fn encrypt_node_produces_base64_for_json_field() {
    let key = [1u8; 16];
    let iv = [2u8; 16];
    let encrypt = node(
        "n1",
        NodeKind::Encrypt,
        json!({
            "algorithm": "aes-128-cbc",
            "key": "AQEBAQEBAQEBAQEBAQEBAQ==",
            "keyEncoding": "base64",
            "iv": "AgICAgICAgICAgICAgICAg==",
            "ivEncoding": "base64",
            "target": {"location": "jsonPointer", "selector": "data.secret"}
        }),
    );
    let graph = graph(vec![encrypt], vec![]);
    let mut message = request_message(br#"{"data":{"secret":"plain"}}"#);
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(result.applied);
    let body = String::from_utf8(message.body).unwrap();
    let secret = crate::session::json_path::get_value(&body, "data.secret").unwrap();
    use base64::Engine;
    let cipher = base64::engine::general_purpose::STANDARD
        .decode(&secret)
        .unwrap();
    let back = super::super::crypto_sym::sym_decrypt(
        super::super::crypto_sym::SymAlgorithm::Aes128Cbc,
        &key,
        &iv,
        &cipher,
    )
    .unwrap();
    assert_eq!(back, b"plain");
}

#[tokio::test]
async fn failing_node_aborts_graph_and_keeps_original() {
    let good = node(
        "n1",
        NodeKind::Encode,
        json!({"codec": "base64", "target": {"location": "body"}}),
    );
    let bad = node(
        "n2",
        NodeKind::Decrypt,
        json!({
            "algorithm": "aes-128-cbc",
            "key": "0123456789abcdef",
            "iv": "0123456789abcdef",
            "target": {"location": "body"}
        }),
    );
    let graph = graph(vec![good, bad], vec![Edge::new("n1", "n2")]);
    let mut message = request_message(b"not-ciphertext");
    let original = message.clone();
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(!result.applied);
    assert_eq!(result.outcomes.len(), 2);
    assert!(result.outcomes[0].ok);
    assert!(!result.outcomes[1].ok);
    assert_eq!(message, original);
}

#[tokio::test]
async fn disabled_node_is_skipped() {
    let mut disabled = node(
        "n1",
        NodeKind::Encode,
        json!({"codec": "base64", "target": {"location": "body"}}),
    );
    disabled.enabled = false;
    let graph = graph(vec![disabled], vec![]);
    let mut message = request_message(b"abc");
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(!result.applied);
    assert!(result.outcomes[0].skipped);
    assert_eq!(message.body, b"abc");
}

#[tokio::test]
async fn disabled_script_is_skipped_and_enabled_script_still_runs() {
    let mut script = GoScriptDef {
        id: "s1".to_string(),
        name: "disabled".to_string(),
        source: "func broken(".to_string(),
        files: vec![],
        description: String::new(),
        enabled: false,
        order: 1,
        created_at: String::new(),
        updated_at: String::new(),
    };
    let graph = graph(
        vec![node("n1", NodeKind::GoScript, json!({"scriptId": "s1"}))],
        vec![],
    );
    let mut message = request_message(b"abc");
    let mut ctx = ExecContext::new();
    let result = run_graph(
        &graph,
        &[script.clone()],
        &cache_dir(),
        &mut message,
        &mut ctx,
    )
    .await;
    assert!(!result.applied);
    assert!(result.outcomes[0].skipped);
    assert!(result.outcomes[0].ok);
    assert_eq!(message.body, b"abc");

    script.enabled = true;
    let result = run_graph(&graph, &[script], &cache_dir(), &mut message, &mut ctx).await;
    assert!(!result.outcomes[0].ok && !result.outcomes[0].skipped);
}

#[tokio::test]
async fn template_and_hash_nodes_feed_context() {
    let template = node(
        "n1",
        NodeKind::Template,
        json!({"saveAs": "greeting", "template": "hello-{{who}}"}),
    );
    let extract = node(
        "n0",
        NodeKind::Extract,
        json!({"source": "query", "selector": "who", "saveAs": "who"}),
    );
    let hash = node(
        "n2",
        NodeKind::Hash,
        json!({"hash": "sm3", "target": {"location": "body"}, "saveAs": "digest"}),
    );
    let graph = graph(
        vec![extract, template, hash],
        vec![Edge::new("n0", "n1"), Edge::new("n1", "n2")],
    );
    let mut message = HookMessage::request(
        "GET",
        "http://a.test/?who=world",
        BTreeMap::new(),
        b"abc".to_vec(),
    );
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(result.outcomes.iter().all(|outcome| outcome.ok));
    assert_eq!(ctx.get("greeting"), Some("hello-world"));
    assert_eq!(
        ctx.get("digest"),
        Some("66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0")
    );
    assert!(!result.applied);
}

#[tokio::test]
async fn hash_node_accepts_binary_body() {
    // Body 定位 raw 直通：非 UTF-8 字节（如密文）也能直接求摘要。
    let binary = vec![0xff, 0xfe, 0x00, 0x01, 0x80];
    let hash = node(
        "n1",
        NodeKind::Hash,
        json!({"hash": "sha256", "target": {"location": "body"}}),
    );
    let graph = graph(vec![hash], vec![]);
    let mut message =
        HookMessage::request("POST", "http://a.test/", BTreeMap::new(), binary.clone());
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(result.applied);
    assert!(result.outcomes.iter().all(|outcome| outcome.ok));
    let expected = super::super::builtin::hex_encode(&super::super::builtin::hash(
        super::super::builtin::HashKind::Sha256,
        &binary,
    ));
    assert_eq!(message.body, expected.as_bytes());
}

#[tokio::test]
async fn decode_gzip_body_with_raw_bytes() {
    let compressed =
        super::super::builtin::encode(super::super::builtin::CodecKind::Gzip, b"plain-body")
            .unwrap();
    let decode = node(
        "n1",
        NodeKind::Decode,
        json!({"codec": "gzip", "target": {"location": "body"}}),
    );
    let graph = graph(vec![decode], vec![]);
    let mut message = request_message(&compressed);
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(result.applied);
    assert_eq!(message.body, b"plain-body");
}

#[test]
fn topo_order_is_stable_for_diamond() {
    let nodes = vec![
        node("a", NodeKind::Extract, json!({})),
        node("b", NodeKind::Decode, json!({})),
        node("c", NodeKind::Decode, json!({})),
        node("d", NodeKind::Encode, json!({})),
    ];
    let graph = graph(
        nodes,
        vec![
            Edge::new("a", "b"),
            Edge::new("a", "c"),
            Edge::new("b", "d"),
            Edge::new("c", "d"),
        ],
    );
    let order = topological_order(&graph).unwrap();
    let ids: Vec<&str> = order.iter().map(|node| node.id.as_str()).collect();
    assert_eq!(ids, vec!["a", "b", "c", "d"]);
}

#[test]
fn topo_order_rejects_cycle() {
    let graph = graph(
        vec![
            node("a", NodeKind::Decode, json!({})),
            node("b", NodeKind::Encode, json!({})),
        ],
        vec![Edge::new("a", "b"), Edge::new("b", "a")],
    );
    assert!(topological_order(&graph).is_err());
}

#[tokio::test]
async fn hook_in_is_the_only_seed_when_present() {
    // 显式入口：只有钩子输入被播种；未接入的孤立起点不再执行（旧图无钩子输入则不受影响）。
    let hook_in = node("entry", NodeKind::HookIn, json!({}));
    let hooked = node("enc", NodeKind::Encode, json!({"codec": "base64"}));
    // 孤立起点：若被误播种，base64 解码 "hi" 会失败导致整图 fail-open。
    let orphan = node("dec", NodeKind::Decode, json!({"codec": "base64"}));
    let hook_out = node("exit", NodeKind::HookOut, json!({}));
    let graph = graph(
        vec![hook_in, hooked, orphan, hook_out],
        vec![Edge::new("entry", "enc"), Edge::new("enc", "exit")],
    );
    let mut message = request_message(b"hi");
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(result.applied, "孤立起点不应执行: {:?}", result.outcomes);
    let by_id = |id: &str| {
        result
            .outcomes
            .iter()
            .find(|outcome| outcome.node_id == id)
            .unwrap()
    };
    assert!(by_id("entry").active && !by_id("entry").skipped);
    assert!(by_id("enc").active);
    assert!(by_id("exit").active);
    assert!(by_id("dec").skipped && !by_id("dec").active);
    assert_eq!(String::from_utf8(message.body).unwrap(), "aGk=");
}

#[tokio::test]
async fn legacy_graph_without_hook_in_keeps_implicit_seeding() {
    // 隐式入口（旧图）：所有无入边起点照常播种。
    let enc = node("enc", NodeKind::Encode, json!({"codec": "base64"}));
    let probe = node("d", NodeKind::Debug, json!({}));
    let graph = graph(vec![enc, probe], vec![]);
    let mut message = request_message(b"hi");
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    assert!(result.applied);
    assert!(result.outcomes.iter().all(|outcome| outcome.active));
}

#[tokio::test]
async fn hook_out_accepts_seq_residual_without_failing_graph() {
    // 序列直达钩子输出：残余批次就地丢弃，整图不报错（对照 debug 收序列会报错 fail-open）。
    let split = node("n1", NodeKind::Split, json!({"mode": "array"}));
    let exit = node("exit", NodeKind::HookOut, json!({}));
    let graph = graph(vec![split, exit], vec![Edge::new("n1", "exit")]);
    let mut message = request_message(br#"["a","b"]"#);
    let mut ctx = ExecContext::new();
    let result = run_graph(&graph, &[], &cache_dir(), &mut message, &mut ctx).await;
    let exit_outcome = result
        .outcomes
        .iter()
        .find(|outcome| outcome.node_id == "exit")
        .unwrap();
    assert!(
        exit_outcome.ok,
        "钩子输出应静默丢弃序列: {:?}",
        exit_outcome.error
    );
    assert_eq!(exit_outcome.dropped, 2);
}

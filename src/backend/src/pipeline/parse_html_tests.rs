use std::collections::BTreeMap;

use serde_json::json;

use super::super::context::ExecContext;
use super::super::model::{Node, NodeKind};
use super::super::ports::HookMessage;
use super::*;

fn mk(params: serde_json::Value) -> Node {
    Node {
        id: "n1".to_string(),
        kind: NodeKind::Html,
        name: "测试".to_string(),
        enabled: true,
        params: params.as_object().cloned().unwrap_or_default(),
        position: None,
        comment: String::new(),
    }
}

const PAGE: &str = r#"<!doctype html><html><body>
<ul><li class="item">one</li><li class="item">two</li><li class="item">three</li></ul>
<a id="link" href="https://a.test/x">go</a>
</body></html>"#;

fn request(body: &str) -> HookMessage {
    HookMessage::request(
        "POST",
        "http://a.test/",
        BTreeMap::new(),
        body.as_bytes().to_vec(),
    )
}

#[test]
fn html_extract_text_html_and_attr() {
    let mut ctx = ExecContext::new();

    // text（首个匹配）。
    let node = mk(json!({"selector": "li.item", "extract": "text", "trim": true}));
    let mut message = request(PAGE);
    assert!(html_main(&node, &mut message, &mut ctx).unwrap().changed);
    assert_eq!(message.body, b"one");

    // html。
    let node = mk(json!({"selector": "ul", "extract": "html"}));
    let mut message = request(PAGE);
    html_main(&node, &mut message, &mut ctx).unwrap();
    let text = String::from_utf8(message.body).unwrap();
    assert!(text.contains(r#"<li class="item">one</li>"#));

    // attr。
    let node = mk(json!({"selector": "a#link", "extract": "attr", "attr": "href"}));
    let mut message = request(PAGE);
    html_main(&node, &mut message, &mut ctx).unwrap();
    assert_eq!(message.body, b"https://a.test/x");

    // 未命中报错。
    let node = mk(json!({"selector": ".nope"}));
    assert!(html_main(&node, &mut message, &mut ctx).is_err());

    // 无效选择器报错。
    let node = mk(json!({"selector": ">>>"}));
    assert!(html_main(&node, &mut message, &mut ctx).is_err());
}

#[test]
fn html_all_expands_to_frames() {
    let node = mk(json!({"selector": "li.item", "extract": "text", "trim": true, "all": true}));
    let mut message = request(PAGE);
    let mut ctx = ExecContext::new();
    let result = html_main(&node, &mut message, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.frames(), 3);
    assert_eq!(frames.items[1].message.body, b"two");
    assert_eq!(
        frames.items[2].vars.get("seq.count").map(String::as_str),
        Some("3")
    );
    let _ = BTreeMap::<String, String>::new();
}

//! 「接收后 → 显示前」展示链集成测试：线上密文逐字节直通，历史入库为两段图处理后的明文。

use std::sync::{Arc, Mutex};
use std::time::Duration;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use tempfile::TempDir;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use crate::db::Db;
use crate::pipeline::{PipelineService, PipelineStore};

use super::tests_pipeline::build_proxy;

const KEY_HEX: &str = "30313233343536373839616263646566";
const IV_HEX: &str = "30313233343536373839616263646566";

fn chained_pipeline_yaml() -> String {
    let decrypt_nodes = |input_encoding: &str| {
        format!(
            r#"      - id: n-dec
        kind: decrypt
        name: AES 解密
        enabled: true
        params:
          algorithm: aes-128-cbc
          key: "{KEY_HEX}"
          keyEncoding: hex
          iv: "{IV_HEX}"
          ivEncoding: hex
          inputEncoding: {input_encoding}
          target:
            location: body"#
        )
    };
    let b64_decode = r#"      - id: n-b64
        kind: decode
        name: Base64 解码
        enabled: true
        params:
          codec: base64
          target:
            location: body"#;
    format!(
        r#"version: 1
enabled: true
graphs:
  - id: g-resp-recv
    name: 响应接收后解码
    hook: postReceive
    direction: response
    enabled: true
    nodes:
{b64_decode}
    edges: []
  - id: g-resp-disp
    name: 响应显示前解密
    hook: preDisplay
    direction: response
    enabled: true
    nodes:
{dec}
    edges: []
  - id: g-req-recv
    name: 请求接收后解码
    hook: postReceive
    direction: request
    enabled: true
    nodes:
{b64_decode}
    edges: []
  - id: g-req-disp
    name: 请求显示前解密
    hook: preDisplay
    direction: request
    enabled: true
    nodes:
{dec}
    edges: []
"#,
        dec = decrypt_nodes("raw")
    )
}

fn encrypt_b64(plaintext: &[u8]) -> String {
    use crate::pipeline::crypto_sym::{sym_encrypt, SymAlgorithm};
    let key: Vec<u8> = (0..KEY_HEX.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&KEY_HEX[i..i + 2], 16).unwrap())
        .collect();
    let iv = key.clone();
    STANDARD.encode(sym_encrypt(SymAlgorithm::Aes128Cbc, &key, &iv, plaintext).unwrap())
}

#[tokio::test]
async fn post_receive_chains_before_pre_display_without_touching_wire() {
    let temp: TempDir = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let user = temp.path().join("config").join("pipeline.yaml");
    std::fs::create_dir_all(user.parent().unwrap()).unwrap();
    std::fs::write(&user, chained_pipeline_yaml()).unwrap();
    let pipeline = Arc::new(PipelineService::new(
        Some(PipelineStore::new(&user, None)),
        temp.path().join("pipeline-script-cache"),
        None,
    ));

    let received_request = Arc::new(Mutex::new(Vec::<u8>::new()));
    let received_clone = Arc::clone(&received_request);
    let plain_response = "链式响应明文";
    let cipher_response = encrypt_b64(plain_response.as_bytes());
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    let expected_resp = cipher_response.clone();
    let origin_task = tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = vec![0u8; 65536];
        let n = socket.read(&mut buffer).await.unwrap();
        let request = &buffer[..n];
        if let Some(pos) = request.windows(4).position(|w| w == b"\r\n\r\n") {
            *received_clone.lock().unwrap() = request[pos + 4..].to_vec();
        }
        let response = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            expected_resp.len(),
            expected_resp
        );
        socket.write_all(response.as_bytes()).await.unwrap();
    });

    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let proxy_port = listener.local_addr().unwrap().port();
    let (_shutdown, proxy_task, _state) = build_proxy(&temp, &db, listener, pipeline);

    let client = reqwest::Client::builder()
        .no_proxy()
        .proxy(reqwest::Proxy::http(format!("http://127.0.0.1:{proxy_port}")).unwrap())
        .timeout(Duration::from_secs(10))
        .build()
        .unwrap();
    let plain_request = "链式请求明文";
    let cipher_request = encrypt_b64(plain_request.as_bytes());
    let response = client
        .post(format!("http://127.0.0.1:{origin_port}/chain"))
        .body(cipher_request.clone())
        .send()
        .await
        .unwrap();
    assert_eq!(response.text().await.unwrap(), cipher_response);
    origin_task.await.unwrap();
    assert_eq!(
        received_request.lock().unwrap().as_slice(),
        cipher_request.as_bytes()
    );

    let mut detail = None;
    for _ in 0..100 {
        let rows = db.get_requests(10, 0).await.unwrap();
        if let Some(row) = rows.first() {
            if let Some(candidate) = db.get_request(row.id).await.unwrap() {
                if candidate.response.is_some() {
                    detail = Some(candidate);
                    break;
                }
            }
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    let detail = detail.expect("captured request with response");
    assert_eq!(
        STANDARD.decode(&detail.request.body).unwrap(),
        plain_request.as_bytes()
    );
    assert_eq!(
        STANDARD.decode(&detail.response.unwrap().body).unwrap(),
        plain_response.as_bytes()
    );

    drop(_shutdown);
    drop(proxy_task);
}

/// 响应规则在流水线展示副本之后又改写转发字节：历史入库最终转发字节（不存脱节明文）。
#[tokio::test]
async fn history_stores_final_wire_bytes_when_rules_modify_after_view() {
    use crate::proxy_auto::{
        HttpMatchReplaceRule, HttpRuleItem, MatchReplaceType, ProxyAutoConfig, PROXY_AUTO_VERSION,
    };

    const RULE_MARK: &str = "RULE-MODIFIED-CIPHER";

    let temp: TempDir = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let user = temp.path().join("config").join("pipeline.yaml");
    std::fs::create_dir_all(user.parent().unwrap()).unwrap();
    std::fs::write(&user, chained_pipeline_yaml()).unwrap();
    let pipeline = Arc::new(PipelineService::new(
        Some(PipelineStore::new(&user, None)),
        temp.path().join("pipeline-script-cache"),
        None,
    ));

    let plain_response = "链式响应明文";
    let cipher_response = encrypt_b64(plain_response.as_bytes());
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    let expected_resp = cipher_response.clone();
    let origin_task = tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = vec![0u8; 65536];
        let _ = socket.read(&mut buffer).await.unwrap();
        let response = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            expected_resp.len(),
            expected_resp
        );
        socket.write_all(response.as_bytes()).await.unwrap();
    });

    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let proxy_port = listener.local_addr().unwrap().port();
    let (_shutdown, proxy_task, state) = build_proxy(&temp, &db, listener, pipeline);
    state
        .proxy_auto
        .replace(ProxyAutoConfig {
            version: PROXY_AUTO_VERSION,
            http_rules: vec![HttpMatchReplaceRule {
                id: "r1".to_string(),
                enabled: true,
                item: HttpRuleItem::ResponseBody,
                name: "标记改写".to_string(),
                match_expression: cipher_response.clone(),
                replace_expression: RULE_MARK.to_string(),
                match_type: MatchReplaceType::Literal,
                comment: String::new(),
            }],
            ..Default::default()
        })
        .unwrap();

    let client = reqwest::Client::builder()
        .no_proxy()
        .proxy(reqwest::Proxy::http(format!("http://127.0.0.1:{proxy_port}")).unwrap())
        .timeout(Duration::from_secs(10))
        .build()
        .unwrap();
    let plain_request = "链式请求明文";
    let cipher_request = encrypt_b64(plain_request.as_bytes());
    let response = client
        .post(format!("http://127.0.0.1:{origin_port}/chain"))
        .body(cipher_request.clone())
        .send()
        .await
        .unwrap();
    assert_eq!(response.text().await.unwrap(), RULE_MARK);
    origin_task.await.unwrap();

    let mut detail = None;
    for _ in 0..100 {
        let rows = db.get_requests(10, 0).await.unwrap();
        if let Some(row) = rows.first() {
            if let Some(candidate) = db.get_request(row.id).await.unwrap() {
                if candidate.response.is_some() {
                    detail = Some(candidate);
                    break;
                }
            }
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    let detail = detail.expect("captured request with response");
    // 请求未改写：历史仍为展示链产出的明文。
    assert_eq!(
        STANDARD.decode(&detail.request.body).unwrap(),
        plain_request.as_bytes()
    );
    // 响应被规则改写：历史存最终转发字节，与转发一致（不存脱节的旧明文副本）。
    assert_eq!(
        STANDARD.decode(&detail.response.unwrap().body).unwrap(),
        RULE_MARK.as_bytes()
    );

    drop(_shutdown);
    drop(proxy_task);
}

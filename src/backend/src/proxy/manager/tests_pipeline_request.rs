//! 请求侧「发送前」挂点测试：拦截改包后的重加密与 URL/Host 同步。

use std::collections::HashMap;
use std::sync::Arc;

use crate::db::Db;
use crate::pipeline::{PipelineService, PipelineStore};
use crate::proxy::handler::pipeline_bridge::apply_request_pre_send;
use crate::proxy::meta::request_meta;

use super::tests_pipeline::capture_state;

/// 「发送前」图改写 URL（经 urlQuery 定位）后：旧 Host 头被移除，按新 authority 重建。
#[tokio::test]
async fn pre_send_url_change_rebuilds_host() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let user = temp.path().join("config").join("pipeline.yaml");
    std::fs::create_dir_all(user.parent().unwrap()).unwrap();
    std::fs::write(
        &user,
        r#"version: 1
enabled: true
graphs:
  - id: g-url
    name: URL 改写
    hook: preSend
    direction: request
    enabled: true
    nodes:
      - id: n1
        kind: encode
        name: Base64 编码
        enabled: true
        params:
          codec: base64
          target:
            location: urlQuery
            selector: token
    edges: []
"#,
    )
    .unwrap();
    let pipeline = Arc::new(PipelineService::new(
        Some(PipelineStore::new(&user, None)),
        temp.path().join("pipeline-script-cache"),
        None,
    ));
    let state = capture_state(&temp, &db, pipeline);

    let request = http::Request::builder()
        .method("POST")
        .uri("http://a.test/login?token=t0")
        .header("host", "a.test")
        .header("content-length", "0")
        .body(Vec::new())
        .unwrap();
    let (mut parts, mut body) = request.into_parts();
    let mut headers = HashMap::from([
        ("host".to_string(), "a.test".to_string()),
        ("content-length".to_string(), "0".to_string()),
    ]);
    let mut meta = request_meta(&parts, &headers);

    let changed =
        apply_request_pre_send(&state, &mut parts, &mut headers, &mut body, &mut meta).await;

    assert!(changed);
    assert_eq!(parts.uri.to_string(), "http://a.test/login?token=dDA%3D");
    assert!(!parts.headers.contains_key(http::header::HOST));
    assert!(headers
        .keys()
        .all(|name| !name.eq_ignore_ascii_case("host")));
    assert_eq!(meta.url, "http://a.test/login?token=dDA%3D");
}

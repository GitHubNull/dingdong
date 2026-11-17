use std::fs;
use std::path::Path;

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

use super::runtime::PluginRuntime;
use crate::events::EventSink;

fn sink() -> EventSink {
    std::sync::Arc::new(|_: &'static str, _: serde_json::Value| {})
}

fn static_plugin(root: &Path) -> std::path::PathBuf {
    let dir = root.join("static-ui");
    fs::create_dir_all(dir.join("ui/assets")).unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        "name: static-ui\nversion: \"1.0.0\"\nhooks: [lifecycle]\nui:\n  entry: ui/index.html\n  icon: bug\n  mode: static\n",
    )
    .unwrap();
    fs::write(
        dir.join("main.go"),
        "func onLoad(cfg []byte) error { return nil }\n",
    )
    .unwrap();
    fs::write(
        dir.join("ui/index.html"),
        "<html><head><title>Plugin</title></head><body><script src=\"assets/app.js\"></script></body></html>",
    )
    .unwrap();
    fs::write(dir.join("ui/assets/app.js"), "console.log('plugin-ui')").unwrap();
    fs::write(dir.join("ui/logo.png"), [0x89u8, 0x50, 0x4e, 0x47]).unwrap();
    dir
}

async fn http_request(port: u16, request: &str) -> Vec<u8> {
    let mut stream = TcpStream::connect(("127.0.0.1", port)).await.unwrap();
    stream.write_all(request.as_bytes()).await.unwrap();
    let mut response = Vec::new();
    stream.read_to_end(&mut response).await.unwrap();
    response
}

fn text(bytes: Vec<u8>) -> String {
    String::from_utf8_lossy(&bytes).into_owned()
}

async fn bundle_url(runtime: &PluginRuntime, id: &str) -> (u16, String, String) {
    let bundle = runtime.ui_bundle(id).await.unwrap();
    assert_eq!(bundle.mode, "static");
    let url = url::Url::parse(bundle.entry_url.as_deref().unwrap()).unwrap();
    (
        url.port().unwrap(),
        url.path().to_string(),
        url.host_str().unwrap().to_string(),
    )
}

#[tokio::test]
async fn serves_static_assets_with_bridge_and_guards() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let dir = static_plugin(temp.path());
    let id = runtime.add_plugin(&dir).unwrap().id;
    let (port, path, host) = bundle_url(&runtime, &id).await;

    let ok = text(
        http_request(
            port,
            &format!("GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\n\r\n"),
        )
        .await,
    );
    assert!(ok.starts_with("HTTP/1.1 200 OK"), "{ok}");
    assert!(ok.contains("dingdong-plugin:hello"), "{ok}");
    assert!(ok.contains("access-control-allow-origin: *"), "{ok}");

    let js_path = path.replace("index.html", "assets/app.js");
    let js = text(
        http_request(
            port,
            &format!("GET {js_path} HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\n\r\n"),
        )
        .await,
    );
    assert!(js.starts_with("HTTP/1.1 200 OK"), "{js}");
    assert!(js.contains("text/javascript"), "{js}");
    assert!(js.contains("console.log('plugin-ui')"), "{js}");

    let head = text(
        http_request(
            port,
            &format!("HEAD {path} HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\n\r\n"),
        )
        .await,
    );
    assert!(head.starts_with("HTTP/1.1 200 OK"), "{head}");
    assert!(!head.contains("dingdong-plugin:hello"), "{head}");

    let bad_token = path.replacen("/p/", "/p/bad", 1);
    let denied = text(
        http_request(
            port,
            &format!(
                "GET {bad_token} HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\n\r\n"
            ),
        )
        .await,
    );
    assert!(denied.starts_with("HTTP/1.1 404"), "{denied}");

    let bad_host = text(
        http_request(
            port,
            &format!("GET {path} HTTP/1.1\r\nHost: evil.test\r\nConnection: close\r\n\r\n"),
        )
        .await,
    );
    assert!(bad_host.starts_with("HTTP/1.1 404"), "{bad_host}");

    let traversal = path.replace("index.html", "..%2f..%2fplugin.yaml");
    let denied = text(
        http_request(
            port,
            &format!(
                "GET {traversal} HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\n\r\n"
            ),
        )
        .await,
    );
    assert!(!denied.starts_with("HTTP/1.1 200"), "{denied}");
}

#[tokio::test]
async fn inline_ui_bundle_keeps_html_css_js() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let dir = temp.path().join("inline-ui");
    fs::create_dir_all(dir.join("ui")).unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        "name: inline-ui\nversion: \"1.0.0\"\nhooks: [lifecycle]\nui:\n  entry: ui/index.html\n  icon: bug\n",
    )
    .unwrap();
    fs::write(
        dir.join("main.go"),
        "func onLoad(cfg []byte) error { return nil }\n",
    )
    .unwrap();
    fs::write(
        dir.join("ui/index.html"),
        "<html><head></head><body></body></html>",
    )
    .unwrap();
    fs::write(dir.join("ui/style.css"), "body{color:red}").unwrap();
    fs::write(dir.join("ui/script.js"), "console.log(1)").unwrap();
    let id = runtime.add_plugin(&dir).unwrap().id;
    let bundle = runtime.ui_bundle(&id).await.unwrap();
    assert_eq!(bundle.mode, "inline");
    assert!(bundle.html.unwrap().contains("<html>"));
    assert_eq!(bundle.css.as_deref(), Some("body{color:red}"));
    assert_eq!(bundle.js.as_deref(), Some("console.log(1)"));
    assert!(bundle.entry_url.is_none());
}

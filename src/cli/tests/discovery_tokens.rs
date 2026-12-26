use std::fs;
use std::path::Path;

use dingdong_cli::discovery::{
    discover, endpoint_host, is_loopback_endpoint, normalize_endpoint, resolve_data_root,
    EndpointSource, Env, Overrides,
};
use serde_json::{json, Value};

fn write_json(path: &Path, value: &Value) {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    fs::write(path, value.to_string()).unwrap();
}

fn data_env(root: &Path) -> Env {
    Env::from_pairs([(
        "DINGDONG_DATA_DIR",
        root.join("data").to_string_lossy().to_string(),
    )])
}

fn runtime_new(host: &str, port: u16, token: &str) -> Value {
    json!({
        "version": 1,
        "host": host,
        "port": port,
        "token": token,
        "pid": 123,
        "startedAt": "2026-12-26T00:00:00Z"
    })
}

#[test]
fn bootstrap_errors_and_invalid_implicit_files() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let cwd = root.join("work");
    fs::create_dir_all(&cwd).unwrap();
    let env = data_env(root);

    // Explicit --bootstrap missing -> discovery error (exit 4).
    let overrides = Overrides {
        bootstrap: Some(root.join("missing.json")),
        ..Overrides::default()
    };
    let error = discover(&overrides, &env, &cwd).unwrap_err();
    assert_eq!(error.exit_code(), 4);
    assert_eq!(error.code, "discovery_failed");
    assert!(error.message.contains("not found"));

    // Explicit --bootstrap invalid JSON -> discovery error (exit 4).
    let bad = root.join("bad.json");
    fs::write(&bad, "not json").unwrap();
    let overrides = Overrides {
        bootstrap: Some(bad),
        ..Overrides::default()
    };
    let error = discover(&overrides, &env, &cwd).unwrap_err();
    assert_eq!(error.exit_code(), 4);
    assert_eq!(error.code, "discovery_failed");

    // Explicit env bootstrap missing -> discovery error.
    let env_bad = data_env(root).with(
        "DINGDONG_CLI_BOOTSTRAP",
        root.join("nope.json").to_string_lossy(),
    );
    let error = discover(&Overrides::default(), &env_bad, &cwd).unwrap_err();
    assert_eq!(error.exit_code(), 4);

    // Invalid implicit runtime file is skipped; default endpoint is used.
    let data_file = root.join("data/config/cli.runtime.json");
    write_json(&data_file, &json!({"port": "not-a-number"}));
    let d = discover(&Overrides::default(), &data_env(root), &cwd).unwrap();
    assert_eq!(d.endpoint, "http://127.0.0.1:1421");
    assert_eq!(d.endpoint_source, EndpointSource::Default);
    assert_eq!(d.token, None);
    assert_eq!(d.runtime_file, data_file);
    assert!(d.runtime_file_exists);

    // Invalid data runtime file is skipped in favor of a valid lower-priority file.
    write_json(
        &cwd.join("src/backend/target/dingdong-web-debug.json"),
        &runtime_new("127.0.0.1", 7001, "cwd-token"),
    );
    let d = discover(&Overrides::default(), &data_env(root), &cwd).unwrap();
    assert_eq!(d.endpoint, "http://127.0.0.1:7001");
    assert_eq!(d.endpoint_source, EndpointSource::Runtime);
    assert_eq!(d.token.as_deref(), Some("cwd-token"));
}

#[test]
fn data_root_and_url_helpers() {
    let env = Env::from_pairs([("DINGDONG_DATA_DIR", "/tmp/custom-data")]);
    assert_eq!(
        resolve_data_root(&env),
        std::path::PathBuf::from("/tmp/custom-data")
    );
    let default_root = resolve_data_root(&Env::default());
    assert!(
        default_root
            .to_string_lossy()
            .ends_with("com.dingdong.desktop")
            || default_root == Path::new(".dingdong-data")
    );

    assert_eq!(
        normalize_endpoint("  http://127.0.0.1:1421/// "),
        "http://127.0.0.1:1421"
    );
    assert_eq!(
        endpoint_host("https://user@example.com:8443/path?x=1"),
        Some("example.com")
    );
    assert_eq!(endpoint_host("http://127.0.0.1:1421"), Some("127.0.0.1"));
    assert_eq!(endpoint_host("http://localhost:1421/x"), Some("localhost"));
    assert_eq!(endpoint_host("http://[::1]:1421"), Some("::1"));
    assert_eq!(endpoint_host("ftp://example.com"), None);
    assert_eq!(endpoint_host("example.com:1421"), None);

    for loopback in [
        "http://127.0.0.1:1421",
        "http://localhost:1421",
        "http://[::1]:1421",
        "https://LOCALHOST:1421",
    ] {
        assert!(is_loopback_endpoint(loopback), "{loopback}");
    }
    for remote in [
        "http://example.com:1421",
        "http://10.0.0.1:1421",
        "http://127.0.0.2:1421",
        "not-a-url",
    ] {
        assert!(!is_loopback_endpoint(remote), "{remote}");
    }
}

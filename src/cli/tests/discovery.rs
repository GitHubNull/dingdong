use std::fs;
use std::path::Path;

use dingdong_cli::discovery::{discover, EndpointSource, Env, Overrides, TokenSource};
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
fn default_endpoint_and_sources() {
    let temp = tempfile::tempdir().unwrap();
    let cwd = temp.path().join("work");
    fs::create_dir_all(&cwd).unwrap();
    let env = data_env(temp.path());
    let discovery = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(discovery.endpoint, "http://127.0.0.1:1421");
    assert_eq!(discovery.endpoint_source, EndpointSource::Default);
    assert_eq!(discovery.token, None);
    assert_eq!(discovery.token_source, TokenSource::None);
    assert_eq!(
        discovery.runtime_file,
        temp.path().join("data/config/cli.runtime.json")
    );
    assert!(!discovery.runtime_file_exists);
}

#[test]
fn endpoint_flag_and_env_precedence_and_normalization() {
    let temp = tempfile::tempdir().unwrap();
    let cwd = temp.path().join("work");
    fs::create_dir_all(&cwd).unwrap();
    let env = data_env(temp.path()).with("DINGDONG_CLI_ENDPOINT", "http://127.0.0.1:9999/");
    let discovery = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(discovery.endpoint, "http://127.0.0.1:9999");
    assert_eq!(discovery.endpoint_source, EndpointSource::Env);
    assert_eq!(discovery.token_source, TokenSource::None);

    let overrides = Overrides {
        endpoint: Some("http://127.0.0.1:8888/".to_string()),
        ..Overrides::default()
    };
    let discovery = discover(&overrides, &env, &cwd).unwrap();
    assert_eq!(discovery.endpoint, "http://127.0.0.1:8888");
    assert_eq!(discovery.endpoint_source, EndpointSource::Flag);
}

#[test]
fn runtime_old_and_new_formats() {
    let temp = tempfile::tempdir().unwrap();
    let cwd = temp.path().join("work");
    fs::create_dir_all(&cwd).unwrap();
    let data_file = temp.path().join("data/config/cli.runtime.json");

    // Legacy format used by vite.web-debug.ts (host defaults to 127.0.0.1).
    write_json(&data_file, &json!({"token": " old-token ", "port": 1234}));
    let env = data_env(temp.path());
    let discovery = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(discovery.endpoint, "http://127.0.0.1:1234");
    assert_eq!(discovery.endpoint_source, EndpointSource::Runtime);
    assert_eq!(discovery.token.as_deref(), Some("old-token"));
    assert_eq!(discovery.token_source, TokenSource::Runtime);
    assert_eq!(discovery.runtime_file, data_file);
    assert!(discovery.runtime_file_exists);

    // New format with explicit host.
    write_json(&data_file, &runtime_new("localhost", 4321, "new-token"));
    let discovery = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(discovery.endpoint, "http://localhost:4321");
    assert_eq!(discovery.token.as_deref(), Some("new-token"));

    // IPv6 host is bracketed in the derived URL.
    write_json(&data_file, &runtime_new("::1", 5555, "v6-token"));
    let discovery = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(discovery.endpoint, "http://[::1]:5555");
}

#[test]
fn runtime_candidate_order_and_fallback() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let cwd = root.join("work");
    fs::create_dir_all(&cwd).unwrap();
    let data_file = root.join("data/config/cli.runtime.json");
    let web_file = root.join("web.json");
    let env_boot = root.join("env-boot.json");
    let flag_boot = root.join("flag-boot.json");
    let cwd_file = cwd.join("src/backend/target/dingdong-web-debug.json");
    let parent_file = root.join("backend/target/dingdong-web-debug.json");

    write_json(&flag_boot, &runtime_new("127.0.0.1", 6001, "flagboot"));
    write_json(&env_boot, &runtime_new("127.0.0.1", 6002, "envboot"));
    write_json(&data_file, &runtime_new("127.0.0.1", 6003, "data"));
    write_json(&web_file, &runtime_new("127.0.0.1", 6004, "web"));
    write_json(&cwd_file, &runtime_new("127.0.0.1", 6005, "cwd"));
    write_json(&parent_file, &runtime_new("127.0.0.1", 6006, "parent"));

    let base_env = data_env(root)
        .with(
            "DINGDONG_CLI_BOOTSTRAP",
            env_boot.to_string_lossy().to_string(),
        )
        .with(
            "DINGDONG_WEB_DEBUG_CONFIG",
            web_file.to_string_lossy().to_string(),
        );

    // 1. --bootstrap wins over everything.
    let overrides = Overrides {
        bootstrap: Some(flag_boot.clone()),
        ..Overrides::default()
    };
    let d = discover(&overrides, &base_env, &cwd).unwrap();
    assert_eq!(d.endpoint, "http://127.0.0.1:6001");
    assert_eq!(d.token.as_deref(), Some("flagboot"));
    assert_eq!(d.endpoint_source, EndpointSource::Runtime);

    // 2. env bootstrap next.
    let d = discover(&Overrides::default(), &base_env, &cwd).unwrap();
    assert_eq!(d.endpoint, "http://127.0.0.1:6002");
    assert_eq!(d.token.as_deref(), Some("envboot"));

    // 3. data root runtime file next.
    let env = data_env(root).with(
        "DINGDONG_WEB_DEBUG_CONFIG",
        web_file.to_string_lossy().to_string(),
    );
    let d = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(d.endpoint, "http://127.0.0.1:6003");
    assert_eq!(d.token.as_deref(), Some("data"));

    // 4. DINGDONG_WEB_DEBUG_CONFIG next.
    fs::remove_file(&data_file).unwrap();
    let d = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(d.endpoint, "http://127.0.0.1:6004");
    assert_eq!(d.token.as_deref(), Some("web"));

    // 5. cwd relative legacy file next.
    fs::remove_file(&web_file).unwrap();
    let d = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(d.endpoint, "http://127.0.0.1:6005");
    assert_eq!(d.token.as_deref(), Some("cwd"));

    // 6. ../backend relative legacy file next.
    fs::remove_file(&cwd_file).unwrap();
    let d = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(d.endpoint, "http://127.0.0.1:6006");
    assert_eq!(d.token.as_deref(), Some("parent"));

    // 7. Nothing left -> default endpoint.
    fs::remove_file(&parent_file).unwrap();
    let d = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(d.endpoint, "http://127.0.0.1:1421");
    assert_eq!(d.endpoint_source, EndpointSource::Default);
    assert_eq!(d.token, None);
    assert_eq!(d.token_source, TokenSource::None);
}

#[test]
fn explicit_remote_endpoint_never_uses_runtime_token() {
    let temp = tempfile::tempdir().unwrap();
    let cwd = temp.path().join("work");
    fs::create_dir_all(&cwd).unwrap();
    let data_file = temp.path().join("data/config/cli.runtime.json");
    write_json(&data_file, &runtime_new("127.0.0.1", 6003, "local-secret"));
    let env = data_env(temp.path());

    let overrides = Overrides {
        endpoint: Some("http://example.com:1421/".to_string()),
        ..Overrides::default()
    };
    let d = discover(&overrides, &env, &cwd).unwrap();
    assert_eq!(d.endpoint, "http://example.com:1421");
    assert_eq!(d.endpoint_source, EndpointSource::Flag);
    assert_eq!(d.token, None);
    assert_eq!(d.token_source, TokenSource::None);
    assert_eq!(d.runtime_file, data_file);
    assert!(d.runtime_file_exists);

    let env_remote = data_env(temp.path()).with("DINGDONG_CLI_ENDPOINT", "https://10.0.0.5:1421");
    let d = discover(&Overrides::default(), &env_remote, &cwd).unwrap();
    assert_eq!(d.endpoint_source, EndpointSource::Env);
    assert_eq!(d.token, None);
    assert_eq!(d.token_source, TokenSource::None);

    let overrides = Overrides {
        endpoint: Some("http://example.com:1421".to_string()),
        token: Some("remote-token".to_string()),
        ..Overrides::default()
    };
    let d = discover(&overrides, &env, &cwd).unwrap();
    assert_eq!(d.token.as_deref(), Some("remote-token"));
    assert_eq!(d.token_source, TokenSource::Flag);
}

#[test]
fn loopback_explicit_endpoint_may_use_runtime_token() {
    let temp = tempfile::tempdir().unwrap();
    let cwd = temp.path().join("work");
    fs::create_dir_all(&cwd).unwrap();
    let data_file = temp.path().join("data/config/cli.runtime.json");
    write_json(&data_file, &runtime_new("127.0.0.1", 6003, "local-secret"));
    let env = data_env(temp.path());

    for endpoint in [
        "http://127.0.0.1:1421",
        "http://localhost:1421",
        "http://[::1]:1421",
        "https://LOCALHOST:1421",
    ] {
        let overrides = Overrides {
            endpoint: Some(endpoint.to_string()),
            ..Overrides::default()
        };
        let d = discover(&overrides, &env, &cwd).unwrap();
        assert_eq!(d.endpoint_source, EndpointSource::Flag, "{endpoint}");
        assert_eq!(d.token.as_deref(), Some("local-secret"), "{endpoint}");
        assert_eq!(d.token_source, TokenSource::Runtime, "{endpoint}");
    }

    let overrides = Overrides {
        endpoint: Some("http://127.0.0.1:1421".to_string()),
        token: Some("explicit".to_string()),
        ..Overrides::default()
    };
    let d = discover(&overrides, &env, &cwd).unwrap();
    assert_eq!(d.token.as_deref(), Some("explicit"));
    assert_eq!(d.token_source, TokenSource::Flag);
}

#[test]
fn token_precedence_files_and_errors() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let cwd = root.join("work");
    fs::create_dir_all(&cwd).unwrap();
    write_json(
        &root.join("data/config/cli.runtime.json"),
        &runtime_new("127.0.0.1", 6003, "runtime-token"),
    );
    let token_file = root.join("token.txt");
    fs::write(&token_file, "  file-token \n").unwrap();
    let base_env = data_env(root);

    // --token wins even over a missing --token-file (flag first).
    let overrides = Overrides {
        token: Some("flag-token".to_string()),
        token_file: Some(root.join("missing.txt")),
        ..Overrides::default()
    };
    let d = discover(&overrides, &base_env, &cwd).unwrap();
    assert_eq!(d.token.as_deref(), Some("flag-token"));
    assert_eq!(d.token_source, TokenSource::Flag);

    // --token-file read and trimmed.
    let overrides = Overrides {
        token_file: Some(token_file.clone()),
        ..Overrides::default()
    };
    let env = base_env.clone().with("DINGDONG_CLI_TOKEN", "env-token");
    let d = discover(&overrides, &env, &cwd).unwrap();
    assert_eq!(d.token.as_deref(), Some("file-token"));
    assert_eq!(d.token_source, TokenSource::TokenFile);

    // Env token beats env token-file.
    let env = base_env
        .clone()
        .with("DINGDONG_CLI_TOKEN", " env-token ")
        .with(
            "DINGDONG_CLI_TOKEN_FILE",
            token_file.to_string_lossy().to_string(),
        );
    let d = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(d.token.as_deref(), Some("env-token"));
    assert_eq!(d.token_source, TokenSource::Env);

    // Env token-file.
    let env = base_env.clone().with(
        "DINGDONG_CLI_TOKEN_FILE",
        token_file.to_string_lossy().to_string(),
    );
    let d = discover(&Overrides::default(), &env, &cwd).unwrap();
    assert_eq!(d.token.as_deref(), Some("file-token"));
    assert_eq!(d.token_source, TokenSource::TokenFile);

    // Missing token file -> local usage error (exit 2).
    let overrides = Overrides {
        token_file: Some(root.join("missing.txt")),
        ..Overrides::default()
    };
    let error = discover(&overrides, &base_env, &cwd).unwrap_err();
    assert_eq!(error.exit_code(), 2);
    assert!(error.message.contains("failed to read token file"));

    // Empty token file -> local usage error.
    let empty = root.join("empty.txt");
    fs::write(&empty, " \n").unwrap();
    let overrides = Overrides {
        token_file: Some(empty),
        ..Overrides::default()
    };
    let error = discover(&overrides, &base_env, &cwd).unwrap_err();
    assert_eq!(error.exit_code(), 2);
    assert!(error.message.contains("token file is empty"));

    // Missing env token file.
    let env = base_env.clone().with(
        "DINGDONG_CLI_TOKEN_FILE",
        root.join("nope.txt").to_string_lossy(),
    );
    let error = discover(&Overrides::default(), &env, &cwd).unwrap_err();
    assert_eq!(error.exit_code(), 2);

    // Control characters in token are rejected.
    let overrides = Overrides {
        token: Some("bad\ntoken".to_string()),
        ..Overrides::default()
    };
    let error = discover(&overrides, &base_env, &cwd).unwrap_err();
    assert_eq!(error.exit_code(), 2);
    assert!(error.message.contains("control characters"));
}

use super::super::config::MatchReplaceType;
use super::*;

#[test]
fn missing_files_fall_back_to_default() {
    let temp = tempfile::tempdir().unwrap();
    let store = ProxyAutoStore::load(temp.path().join("config").join("proxy_auto.yaml"));
    let config = store.config();
    assert_eq!(config.http_rules.len(), 5);
}

#[test]
fn replace_round_trips_to_disk() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("proxy_auto.yaml");
    let store = ProxyAutoStore::load(path.clone());
    let mut config = store.config();
    config.http_rules[0].enabled = true;
    config.ws_only_in_scope = true;
    let saved = store.replace(config.clone()).unwrap();
    assert!(saved.http_rules[0].enabled);

    let reloaded = ProxyAutoStore::load(path);
    let loaded = reloaded.config();
    assert!(loaded.http_rules[0].enabled);
    assert!(loaded.ws_only_in_scope);
    assert!(loaded.http_rules.iter().all(|rule| !rule.id.is_empty()));
}

#[test]
fn project_layer_overrides_user_layer() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("user").join("proxy_auto.yaml");
    let project_path = temp.path().join("project").join("proxy_auto.yaml");
    std::fs::create_dir_all(user_path.parent().unwrap()).unwrap();
    std::fs::create_dir_all(project_path.parent().unwrap()).unwrap();

    let user_store = ProxyAutoStore::load_layered(user_path, None, None);
    let mut user_config = user_store.config();
    user_config.http_only_in_scope = false;
    user_store.replace(user_config).unwrap();

    let layered = ProxyAutoStore::load_layered(
        temp.path().join("user").join("proxy_auto.yaml"),
        Some(project_path.clone()),
        None,
    );
    let mut project_config = layered.config();
    project_config.http_only_in_scope = true;
    layered.replace(project_config).unwrap();

    // 工程文件存在时优先
    let check = ProxyAutoStore::load_layered(
        temp.path().join("user").join("proxy_auto.yaml"),
        Some(project_path),
        None,
    );
    assert!(check.config().http_only_in_scope);
}

#[test]
fn invalid_project_layer_falls_back_to_user_with_warning() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("user").join("proxy_auto.yaml");
    let project_path = temp.path().join("project").join("proxy_auto.yaml");
    std::fs::create_dir_all(user_path.parent().unwrap()).unwrap();
    std::fs::create_dir_all(project_path.parent().unwrap()).unwrap();

    let user_store = ProxyAutoStore::load_layered(user_path, None, None);
    let mut user_config = user_store.config();
    user_config.http_only_in_scope = true;
    user_store.replace(user_config).unwrap();

    std::fs::write(&project_path, "version: 999\n").unwrap();
    let layered = ProxyAutoStore::load_layered(
        temp.path().join("user").join("proxy_auto.yaml"),
        Some(project_path),
        None,
    );
    assert!(layered.load_warning().is_some());
    assert!(layered.config().http_only_in_scope);
}

#[test]
fn replace_rejects_invalid_config() {
    let temp = tempfile::tempdir().unwrap();
    let store = ProxyAutoStore::load(temp.path().join("proxy_auto.yaml"));
    let mut config = store.config();
    config.http_rules[0].match_expression = "([invalid".to_string();
    assert!(store.replace(config).is_err());
}

#[test]
fn switch_project_reloads_layer() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("proxy_auto.yaml");
    let store = ProxyAutoStore::load(user_path.clone());
    let mut config = store.config();
    config.http_rules[0].enabled = true;
    store.replace(config).unwrap();

    let project_path = temp.path().join("project.yaml");
    std::fs::write(&project_path, "version: 1\nhttpOnlyInScope: true\n").unwrap();
    assert!(store.switch_project(Some(project_path.clone())).is_none());
    assert!(store.config().http_only_in_scope);
    // 工程文件未包含 httpRules，加载后为空表（不是预置规则）
    assert!(store.config().http_rules.is_empty());

    assert!(store.switch_project(None).is_none());
    assert!(!store.config().http_only_in_scope);
    assert!(store.config().http_rules[0].enabled);
}

#[test]
fn yaml_uses_camel_case_keys() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("proxy_auto.yaml");
    let store = ProxyAutoStore::load(path.clone());
    let mut config = store.config();
    config.http_rules[0].match_type = MatchReplaceType::Literal;
    store.replace(config).unwrap();
    let text = std::fs::read_to_string(path).unwrap();
    assert!(text.contains("httpOnlyInScope"), "yaml: {text}");
    assert!(text.contains("matchType"), "yaml: {text}");
    assert!(text.contains("unhideHiddenFormFields"), "yaml: {text}");
}

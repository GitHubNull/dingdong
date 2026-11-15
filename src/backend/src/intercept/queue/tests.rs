use super::*;
use crate::intercept::matcher::RequestFacts;
use crate::intercept::rules::{BooleanOperator, InterceptHttpRule, MatchRelationship, MatchType};
use serde_json::json;

fn sample_view() -> InterceptView {
    InterceptView {
        id: String::new(),
        method: "GET".to_string(),
        url: "http://example.com/".to_string(),
        host: "example.com".to_string(),
        path: "/".to_string(),
        headers: HashMap::new(),
        body: String::new(),
        request_body: String::new(),
        content_type: String::new(),
        kind: "http".to_string(),
        direction: None,
        frame_type: None,
        session_id: None,
        frame_id: None,
        timestamp: "2026-10-25T12:00:00.000Z".to_string(),
        date_time: "2026-10-25T12:00:00.000Z".to_string(),
        is_modified: false,
        is_modified_camel: false,
        intercepted: true,
        target_port: 80,
        has_params: false,
        has_params_camel: false,
        is_tls: false,
        data_sequence: 0,
        status_code: 0,
        response_status: String::new(),
        response_headers: HashMap::new(),
        response_body: String::new(),
        response_content_type: String::new(),
        response_length: 0,
        duration: 0,
        modified_request: None,
        modified_response: None,
        decoded_body_base64: None,
        decoded_by: Vec::new(),
        body_decoded: false,
    }
}

fn response_view() -> InterceptView {
    InterceptView {
        kind: "response".to_string(),
        status_code: 200,
        response_status: "200 OK".to_string(),
        response_headers: HashMap::from([("x-test".to_string(), "1".to_string())]),
        response_body: "old".to_string(),
        response_content_type: "text/plain".to_string(),
        response_length: 3,
        ..sample_view()
    }
}

fn request_matches(state: &InterceptState) -> bool {
    let headers = HashMap::new();
    let body = b"";
    state.request_matches(RuleInput {
        request: RequestFacts {
            method: "GET",
            url: "http://example.com/",
            host: "example.com",
            scheme: "http",
            client_ip: "127.0.0.1",
            listener_port: 8888,
            headers: &headers,
            body,
            content_type: "",
            in_scope: true,
        },
        response: None,
        request_was_modified: false,
        request_was_intercepted: false,
    })
}

fn config_with_rule() -> InterceptConfig {
    let mut config = InterceptConfig::default();
    config.request.rules = vec![InterceptHttpRule {
        id: "rule".to_string(),
        enabled: true,
        operator: BooleanOperator::And,
        match_type: MatchType::Url,
        relationship: MatchRelationship::Matches,
        condition: "example".to_string(),
    }];
    config
}

#[test]
fn switch_project_reloads_config() {
    let temp = tempfile::tempdir().unwrap();
    let project_path = temp
        .path()
        .join("work")
        .join("config")
        .join("intercept.yaml");
    std::fs::create_dir_all(project_path.parent().unwrap()).unwrap();
    let store = crate::intercept::InterceptConfigStore::new(
        temp.path().join("config").join("intercept.yaml"),
        Some(project_path),
        None,
    );
    store.save(&config_with_rule()).unwrap();
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_enabled(true);
    assert!(state.switch_project(Some(store)).is_none());
    assert_eq!(state.config().request.rules[0].id, "rule");
    assert!(request_matches(&state));
    assert!(state.switch_project(None).is_none());
    assert!(state.config().request.rules.is_empty());
}

#[test]
fn set_config_validates_before_publishing() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_config(config_with_rule()).unwrap();
    assert_eq!(state.config().request.rules.len(), 1);
    let mut invalid = config_with_rule();
    invalid.request.rules[0].condition = "(".to_string();
    assert!(state.set_config(invalid).is_err());
    assert_eq!(state.config().request.rules[0].condition, "example");
}

#[tokio::test]
async fn modifies_then_forwards_a_queued_request() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_enabled(true);
    assert!(request_matches(&state));

    let (id, receiver) = state.enqueue(sample_view());
    assert_eq!(state.queue().len(), 1);

    state
        .modify(&id, json!({ "method": "POST", "body": "changed" }))
        .unwrap();
    let queued = state.queue();
    assert!(queued[0].is_modified);
    assert_eq!(queued[0].method, "POST");
    assert_eq!(queued[0].body, "changed");

    state.forward(&id).unwrap();
    let action = receiver.await.unwrap();
    assert_eq!(action.action, "forward");
    assert_eq!(action.modified_request.unwrap().method.unwrap(), "POST");
    assert!(state.queue().is_empty());
}

#[tokio::test]
async fn response_entry_modifies_and_forwards_response() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_enabled(true);
    let (id, receiver) = state.enqueue(response_view());
    state
        .modify(
            &id,
            json!({
                "action": "forward_modified",
                "modified_response": { "statusCode": 418, "body": "new" }
            }),
        )
        .unwrap();
    let queued = state.queue();
    assert_eq!(queued[0].status_code, 418);
    assert_eq!(queued[0].response_status, "418 I'm a teapot");
    assert_eq!(queued[0].response_body, "new");
    assert_eq!(queued[0].response_length, 3);
    state.forward(&id).unwrap();
    let action = receiver.await.unwrap();
    let response = action.modified_response.unwrap();
    assert_eq!(response.status_code, Some(418));
    assert_eq!(response.body.as_deref(), Some("new"));
}

#[tokio::test]
async fn disabling_releases_all_entries() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_enabled(true);
    let (_request, request_rx) = state.enqueue(sample_view());
    let (_response, response_rx) = state.enqueue(response_view());
    state.set_enabled(false);
    assert_eq!(request_rx.await.unwrap().action, "forward");
    assert_eq!(response_rx.await.unwrap().action, "forward");
    assert!(state.queue().is_empty());
    assert!(!request_matches(&state));
}

#[tokio::test]
async fn drops_a_queued_request() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    let (id, receiver) = state.enqueue(sample_view());
    state.drop_request(&id).unwrap();
    assert_eq!(receiver.await.unwrap().action, "drop");
    assert!(state.queue().is_empty());
}

fn sample_ws_view() -> InterceptView {
    InterceptView {
        method: "WS".to_string(),
        kind: "websocket".to_string(),
        direction: Some("c2s".to_string()),
        frame_type: Some("text".to_string()),
        ..sample_view()
    }
}

#[tokio::test]
async fn modifies_and_forwards_websocket_frames() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_enabled(true);
    let (id, receiver) = state.enqueue(sample_ws_view());
    state
        .modify(&id, json!({ "modified_frame": { "text": "edited" } }))
        .unwrap();
    assert_eq!(state.queue()[0].body, "edited");
    state.forward(&id).unwrap();
    let action = receiver.await.unwrap();
    assert_eq!(action.modified_frame.unwrap().text.unwrap(), "edited");
}

#[test]
fn ws_toggles_and_scope_gate_frames() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_enabled(true);
    assert!(state.ws_matches("wss://example.com/ws", "c2s"));
    let mut config = state.config();
    config.websocket.intercept_server_to_client = false;
    state.set_config(config).unwrap();
    assert!(state.ws_matches("wss://example.com/ws", "c2s"));
    assert!(!state.ws_matches("wss://example.com/ws", "s2c"));

    let mut config = state.config();
    config.websocket.only_in_scope = true;
    state.set_config(config).unwrap();
    assert!(!state.ws_matches("wss://example.com/ws", "c2s"));
}

#[test]
fn ws_scope_gate_matches_ws_urls_and_respects_direction_toggles() {
    let temp = tempfile::tempdir().unwrap();
    let scope = Arc::new(crate::scope::ScopeStore::load(
        temp.path().join("scope.yaml"),
    ));
    let scope_config = crate::scope::ScopeConfig {
        includes: vec![crate::scope::ScopeRule {
            prefix: "http://example.com/".to_string(),
            ..Default::default()
        }],
        ..Default::default()
    };
    scope.replace(scope_config).unwrap();

    let state = InterceptState::with_emitter_and_config(
        Arc::new(|_, _| {}),
        InterceptConfig::default(),
        None,
        Some(scope),
    );
    state.set_enabled(true);
    assert!(state.ws_matches("ws://example.com/app", "c2s"));
    assert!(state.ws_matches("wss://example.com/app", "s2c"));

    let mut config = state.config();
    config.websocket.only_in_scope = true;
    state.set_config(config).unwrap();
    assert!(state.ws_matches("ws://example.com/app", "c2s"));
    assert!(!state.ws_matches("ws://other.test/app", "c2s"));

    let mut config = state.config();
    config.websocket.intercept_client_to_server = false;
    state.set_config(config).unwrap();
    assert!(!state.ws_matches("ws://example.com/app", "c2s"));
    assert!(state.ws_matches("ws://example.com/app", "s2c"));
}

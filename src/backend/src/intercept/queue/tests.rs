use super::*;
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
        response_length: 0,
        duration: 0,
        modified_request: None,
        modified_response: None,
        decoded_body_base64: None,
        decoded_by: Vec::new(),
        body_decoded: false,
    }
}

#[test]
fn switch_project_reloads_rules() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("config").join("intercept.yaml");
    let project_path = temp
        .path()
        .join("work")
        .join("config")
        .join("intercept.yaml");
    std::fs::create_dir_all(project_path.parent().unwrap()).unwrap();
    let store =
        crate::intercept::InterceptRulesStore::new(user_path, Some(project_path.clone()), None);
    let rule = InterceptRule {
        id: "project-rule".to_string(),
        pattern: "https://example.com/*".to_string(),
        ..InterceptRule::default()
    };
    store.save(&[rule]).unwrap();
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    assert!(state.switch_project(Some(store)).is_none());
    assert_eq!(state.rules().len(), 1);
    assert_eq!(state.rules()[0].id, "project-rule");
    assert!(state.switch_project(None).is_none());
    assert!(state.rules().is_empty());
}

#[tokio::test]
async fn modifies_then_forwards_a_queued_request() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_enabled(true);
    assert!(state.matches("GET", "http://example.com/", "example.com", ""));

    let (id, receiver) = state.enqueue(sample_view());
    assert_eq!(state.queue().len(), 1);

    state
        .modify(&id, json!({ "method": "POST", "body": "changed" }))
        .unwrap();
    let queued = state.queue();
    assert!(queued[0].is_modified);
    assert_eq!(queued[0].body, "changed");

    state.forward(&id).unwrap();
    let action = receiver.await.unwrap();
    assert_eq!(action.action, "forward");
    let modifications = action.modified_request.unwrap();
    assert_eq!(modifications.method.as_deref(), Some("POST"));
    assert!(state.queue().is_empty());
}

#[tokio::test]
async fn disabling_releases_all_waiters() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_enabled(true);
    let (_, receiver) = state.enqueue(sample_view());
    state.set_enabled(false);

    let action = receiver.await.unwrap();
    assert_eq!(action.action, "forward");
    assert!(state.queue().is_empty());
    assert!(!state.matches("GET", "http://example.com/", "example.com", ""));
}

#[tokio::test]
async fn drops_a_queued_request() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_enabled(true);
    let (id, receiver) = state.enqueue(sample_view());
    state.drop_request(&id).unwrap();
    let action = receiver.await.unwrap();
    assert_eq!(action.action, "drop");
    assert!(state.queue().is_empty());
}

fn sample_ws_view() -> InterceptView {
    let mut view = sample_view();
    view.method = "WS".to_string();
    view.url = "wss://example.com/ws".to_string();
    view.kind = "websocket".to_string();
    view.direction = Some("c2s".to_string());
    view.frame_type = Some("text".to_string());
    view.session_id = Some(7);
    view.frame_id = Some(11);
    view.body = r#"{"ping":true}"#.to_string();
    view
}

#[tokio::test]
async fn modifies_then_forwards_a_queued_ws_frame() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_enabled(true);
    assert!(state.matches_ws("wss://example.com/ws", "example.com", "text", "c2s"));

    let (id, receiver) = state.enqueue(sample_ws_view());
    state
        .modify(
            &id,
            json!({ "modified_frame": { "text": r#"{"ping":false}"# } }),
        )
        .unwrap();
    let queued = state.queue();
    assert!(queued[0].is_modified);
    assert_eq!(queued[0].body, r#"{"ping":false}"#);

    state.forward(&id).unwrap();
    let action = receiver.await.unwrap();
    assert_eq!(action.action, "forward");
    let frame = action.modified_frame.unwrap();
    assert_eq!(frame.text.as_deref(), Some(r#"{"ping":false}"#));
    assert!(state.queue().is_empty());
}

#[tokio::test]
async fn drops_a_queued_ws_frame() {
    let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
    state.set_enabled(true);
    let (id, receiver) = state.enqueue(sample_ws_view());
    state.drop_request(&id).unwrap();
    let action = receiver.await.unwrap();
    assert_eq!(action.action, "drop");
    assert!(action.modified_frame.is_none());
    assert!(state.queue().is_empty());
}

use axum::http::{
    header::{AUTHORIZATION, HOST, ORIGIN},
    HeaderMap, HeaderValue,
};

use super::{commands, event_bridge, generate_token, policy};

#[test]
fn token_has_256_bits_of_randomness() {
    let token = generate_token();
    assert!(token.len() >= 43);
    assert_ne!(token, generate_token());
}

#[test]
fn only_loopback_host_with_actual_port_is_allowed() {
    let mut headers = HeaderMap::new();
    headers.insert(HOST, HeaderValue::from_static("127.0.0.1:1421"));
    assert!(policy::valid_host(&headers, 1421));
    headers.insert(HOST, HeaderValue::from_static("localhost:1421"));
    assert!(policy::valid_host(&headers, 1421));
    headers.insert(HOST, HeaderValue::from_static("[::1]:1421"));
    assert!(policy::valid_host(&headers, 1421));
    headers.insert(HOST, HeaderValue::from_static("127.0.0.1:9999"));
    assert!(!policy::valid_host(&headers, 1421));
    headers.insert(HOST, HeaderValue::from_static("example.com"));
    assert!(!policy::valid_host(&headers, 1421));
}

#[test]
fn only_vite_origins_are_allowed() {
    let mut headers = HeaderMap::new();
    headers.insert(ORIGIN, HeaderValue::from_static("http://localhost:1420"));
    assert_eq!(
        policy::allowed_origin(&headers),
        Some("http://localhost:1420")
    );
    headers.insert(ORIGIN, HeaderValue::from_static("https://example.com"));
    assert_eq!(policy::allowed_origin(&headers), None);
    headers.insert(ORIGIN, HeaderValue::from_static("null"));
    assert_eq!(policy::allowed_origin(&headers), None);
}

#[test]
fn authorization_requires_exact_bearer_token() {
    assert!(policy::constant_time_eq("secret", "secret"));
    assert!(!policy::constant_time_eq("secret", "other"));
    assert!(!policy::constant_time_eq("secret", "secret-longer"));
    let input = policy::PolicyInput {
        peer_is_loopback: true,
        port: 1421,
        bootstrap_token: "secret",
        remote_enabled: false,
        remote_token: "",
    };
    let mut headers = HeaderMap::new();
    headers.insert(HOST, HeaderValue::from_static("127.0.0.1:1421"));
    headers.insert(AUTHORIZATION, HeaderValue::from_static("Bearer secret"));
    assert_eq!(
        policy::evaluate(&headers, &input),
        Ok(policy::RequestMode::Cli)
    );
    headers.insert(AUTHORIZATION, HeaderValue::from_static("secret"));
    assert_eq!(
        policy::evaluate(&headers, &input),
        Err(policy::DenyReason::Unauthorized)
    );
}

#[test]
fn command_surface_is_explicit() {
    assert!(commands::is_supported("get_requests"));
    assert!(commands::is_supported("replay_request"));
    assert!(commands::is_supported("open_url"));
    assert!(commands::is_supported("set_filter_script_enabled"));
    assert!(commands::is_supported("validate_filter_match_config"));
    assert!(commands::is_supported("list_site_map"));
    assert!(commands::is_supported("list_site_map_requests"));
    assert!(commands::is_supported("get_websocket_sessions"));
    assert!(commands::is_supported("get_websocket_frames"));
    assert!(commands::is_supported("list_websocket_frame_feed"));
    assert!(commands::is_supported("get_websocket_frame"));
    assert!(commands::is_supported("get_websocket_stats"));
    assert!(commands::is_supported("clear_websocket_history"));
    assert!(commands::is_supported("get_traffic_config"));
    assert!(commands::is_supported("get_traffic_requests"));
    assert!(commands::is_supported("get_lan_addresses"));
    assert!(commands::is_supported("get_proxy_qr_payload"));
    assert!(commands::is_supported("get_ca_pem"));
    assert!(commands::is_supported("get_firewall_status"));
    assert!(!commands::is_supported("ensure_firewall_rule"));
    assert!(commands::is_supported("get_intercept_config"));
    assert!(!commands::is_supported("set_intercept_config"));
    assert!(commands::is_supported("get_mock_config"));
    assert!(commands::is_supported("load_mock_script_file"));
    assert!(!commands::is_supported("save_mock_config"));
    assert!(!commands::is_supported("test_mock_script"));
    assert!(commands::is_supported("get_project_info"));
    assert!(commands::is_supported("get_project_settings"));
    assert!(commands::is_supported("preview_temp_project_name"));
    assert!(commands::is_supported("get_repeater_state"));
    assert!(commands::is_supported("get_highlights_state"));
    assert!(commands::is_supported("get_bookmarks_state"));
    assert!(commands::is_supported("get_ui_settings"));
    assert!(commands::is_supported("get_startup_init_state"));
    assert!(!commands::is_supported("finish_startup_splash"));
    assert!(!commands::is_supported("notify_startup_init_state"));
    assert!(commands::is_supported("get_shortcuts"));
    assert!(commands::is_supported("get_scoped_settings"));
    assert!(commands::is_supported("session_parse_message"));
    assert!(commands::is_supported("session_diff_message"));
    assert!(commands::is_supported("session_apply_to_request"));
    assert!(commands::is_supported("session_export_yaml"));
    assert!(!commands::is_supported("session_import_yaml"));
    assert!(commands::is_supported("session_export_tab_yaml"));
    assert!(!commands::is_supported("session_import_tab_yaml"));
    assert!(commands::is_supported("environment_export_yaml"));
    assert!(commands::is_supported("environment_test_script"));
    assert!(commands::is_supported("pipeline_manual_run"));
    assert!(!commands::is_supported("environment_import_yaml"));
    assert!(commands::is_supported("scope_parse_rules_yaml"));
    assert!(!commands::is_supported("load_scope_file"));
    assert!(commands::is_supported("authz_list_targets"));
    assert!(commands::is_supported("authz_list_rules"));
    assert!(commands::is_supported("authz_get_config"));
    assert!(commands::is_supported("authz_list_runs"));
    assert!(commands::is_supported("authz_list_results"));
    assert!(commands::is_supported("authz_get_result_detail"));
    assert!(commands::is_supported("authz_start_run"));
    assert!(commands::is_supported("authz_cancel_run"));
    assert!(!commands::is_supported("authz_save_target"));
    assert!(!commands::is_supported("authz_delete_target"));
    assert!(!commands::is_supported("authz_save_rule"));
    assert!(!commands::is_supported("authz_delete_rule"));
    assert!(!commands::is_supported("authz_save_config"));
    assert!(!commands::is_supported("authz_delete_run"));
    assert!(commands::is_supported("authz_list_scope_entries"));
    assert!(commands::is_supported("authz_get_auto_state"));
    assert!(commands::is_supported("authz_list_dedup_configs"));
    assert!(commands::is_supported("authz_list_api_rules"));
    assert!(commands::is_supported("authz_test_api_rule"));
    assert!(commands::is_supported("authz_get_test_info"));
    assert!(!commands::is_supported("authz_save_scope_entry"));
    assert!(!commands::is_supported("authz_delete_scope_entry"));
    assert!(!commands::is_supported("authz_clear_dedup_keys"));
    assert!(!commands::is_supported("authz_save_dedup_config"));
    assert!(!commands::is_supported("authz_delete_dedup_config"));
    assert!(!commands::is_supported("authz_save_api_rule"));
    assert!(!commands::is_supported("authz_delete_api_rule"));
    assert!(!commands::is_supported("authz_reextract_targets"));
    assert!(!commands::is_supported("authz_export_rules_yaml"));
    assert!(!commands::is_supported("authz_import_rules_yaml"));
    assert!(!commands::is_supported("authz_export_dedup_yaml"));
    assert!(!commands::is_supported("authz_import_dedup_yaml"));
    assert!(!commands::is_supported("authz_export_api_rules_yaml"));
    assert!(!commands::is_supported("authz_import_api_rules_yaml"));
    assert!(!commands::is_supported("authz_export_scope_yaml"));
    assert!(!commands::is_supported("authz_import_scope_yaml"));
    assert!(!commands::is_supported("authz_save_test_info"));
    assert!(!commands::is_supported("authz_clear_test_info"));
    assert!(!commands::is_supported("authz_export_report"));
    assert!(!commands::is_supported("authz_create_targets"));
    assert!(!commands::is_supported("save_ui_settings"));
    assert!(!commands::is_supported("save_shortcuts"));
    assert!(!commands::is_supported("save_scoped_settings"));
    assert!(!commands::is_supported("clear_scoped_project"));
    assert!(!commands::is_supported("export_settings"));
    assert!(!commands::is_supported("import_settings"));
    assert!(!commands::is_supported("save_project"));
    assert!(!commands::is_supported("save_project_as"));
    assert!(!commands::is_supported("open_project"));
    assert!(!commands::is_supported("create_project"));
    assert!(!commands::is_supported("save_repeater_state"));
    assert!(!commands::is_supported("save_highlights_state"));
    assert!(!commands::is_supported("save_bookmarks_state"));
    assert!(!commands::is_supported("save_traffic_config"));
    assert!(!commands::is_supported("set_traffic_recording"));
    assert!(!commands::is_supported("remove_traffic_entries"));
    assert!(!commands::is_supported("clear_traffic"));
    assert!(commands::is_supported("intruder_run"));
    assert!(commands::is_supported("intruder_pause"));
    assert!(commands::is_supported("intruder_resume"));
    assert!(commands::is_supported("intruder_stop"));
    assert!(commands::is_supported("list_hammer_templates"));
    assert!(commands::is_supported("validate_hammer_script"));
    assert!(commands::is_supported("start_hammer"));
    assert!(commands::is_supported("stop_hammer"));
    assert!(commands::is_supported("hammer_status"));
    assert!(commands::is_supported("send_request_to_plugin"));
    assert!(!commands::is_supported("save_file_dialog"));
    assert!(!commands::is_supported("arbitrary_rust_call"));
}

#[test]
fn event_bridge_forwards_intruder_events() {
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::INTRUDER_PROGRESS));
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::INTRUDER_FINISHED));
    assert_eq!(event_bridge::EVENT_NAMES.len(), 30);
    assert_eq!(event_bridge::BROWSER_EVENT_NAMES.len(), 21);
    assert!(
        !event_bridge::BROWSER_EVENT_NAMES.contains(&crate::events::NETWORK_CREDENTIALS_REQUIRED)
    );
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::NETWORK_CREDENTIALS_REQUIRED));
}

#[test]
fn event_bridge_forwards_pipeline_debug() {
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::PIPELINE_DEBUG));
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::PIPELINE_TRACE));
}

#[test]
fn event_bridge_forwards_authz_events() {
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::AUTHZ_PROGRESS));
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::AUTHZ_FINISHED));
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::AUTHZ_TARGETS_CHANGED));
}

#[test]
fn event_bridge_forwards_hammer_events() {
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::HAMMER_STATUS_CHANGED));
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::HAMMER_PROGRESS));
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::HAMMER_LOG));
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::HAMMER_ISSUE));
    assert!(event_bridge::EVENT_NAMES.contains(&crate::events::HAMMER_FINISHED));
}

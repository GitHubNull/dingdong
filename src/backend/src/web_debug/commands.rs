use serde_json::Value;
use tauri::{AppHandle, Manager};

use crate::commands::filter::validate_filter_match_config as validate_match;
use crate::{commands, state::AppState};

use super::commands_authz as authz_ext;
use super::commands_pipeline as pipeline_ext;
use super::support::{optional, parse, serialize};

pub use super::whitelist::is_supported;

pub async fn dispatch(app: AppHandle, name: &str, args: Value) -> Result<Value, String> {
    if !args.is_object() {
        return Err("command args must be a JSON object".to_string());
    }
    let state = app.state::<AppState>();
    match name {
        "get_requests" => serialize(
            commands::requests::get_requests(
                state,
                parse(&args, "limit")?,
                parse(&args, "offset")?,
            )
            .await?,
        ),
        "get_request" => {
            serialize(commands::requests::get_request(state, parse(&args, "id")?).await?)
        }
        "delete_requests" => {
            serialize(commands::requests::delete_requests(state, parse(&args, "ids")?).await?)
        }
        "clear_requests" => serialize(commands::requests::clear_requests(state).await?),
        "update_request_metadata" => serialize(
            commands::requests::update_request_metadata(
                state,
                parse(&args, "id")?,
                optional(&args, "note")?,
                optional(&args, "color")?,
            )
            .await?,
        ),
        "get_statistics" => serialize(commands::requests::get_statistics(state).await?),
        "start_proxy" => {
            serialize(commands::proxy::start_proxy(state, optional(&args, "port")?).await?)
        }
        "stop_proxy" => serialize(commands::proxy::stop_proxy(state).await?),
        "restart_proxy" => {
            serialize(commands::proxy::restart_proxy(state, optional(&args, "port")?).await?)
        }
        "get_proxy_status" => serialize(commands::proxy::get_proxy_status(state).await?),
        "get_proxy_config" => serialize(commands::proxy::get_proxy_config(state).await?),
        "save_proxy_listeners" => serialize(
            commands::proxy::save_proxy_listeners(state, parse(&args, "listeners")?).await?,
        ),
        "enable_intercept" => serialize(commands::intercept::enable_intercept(state).await?),
        "disable_intercept" => serialize(commands::intercept::disable_intercept(state).await?),
        "get_intercept_status" => {
            serialize(commands::intercept::get_intercept_status(state).await?)
        }
        "get_intercept_queue" => serialize(commands::intercept::get_intercept_queue(state).await?),
        "forward_intercepted_request" => serialize(
            commands::intercept::forward_intercepted_request(
                state,
                parse(&args, "request_id")?,
                optional(&args, "bodyDecoded")?,
            )
            .await?,
        ),
        "drop_intercepted_request" => serialize(
            commands::intercept::drop_intercepted_request(state, parse(&args, "request_id")?)
                .await?,
        ),
        "modify_intercepted_request" => serialize(
            commands::intercept::modify_intercepted_request(
                state,
                parse(&args, "request_id")?,
                parse(&args, "modifications")?,
            )
            .await?,
        ),
        "get_intercept_config" => {
            serialize(commands::intercept::get_intercept_config(state).await?)
        }
        "get_mock_config" => serialize(commands::mock::get_mock_config(state)?),
        "load_mock_script_file" => {
            serialize(commands::mock::load_mock_script_file(parse(&args, "path")?))
        }
        "replay_request" => {
            serialize(commands::replay::replay_request(state, parse(&args, "request_data")?).await?)
        }
        "get_replay_history" => serialize(
            commands::replay::get_replay_history(
                state,
                parse(&args, "limit")?,
                parse(&args, "offset")?,
            )
            .await?,
        ),
        "get_websocket_sessions" => serialize(
            commands::websocket::get_websocket_sessions(
                state,
                parse(&args, "limit")?,
                parse(&args, "offset")?,
            )
            .await?,
        ),
        "get_websocket_frames" => serialize(
            commands::websocket::get_websocket_frames(
                state,
                parse(&args, "session_id")?,
                optional(&args, "direction")?,
                optional(&args, "frame_type")?,
                parse(&args, "limit")?,
                parse(&args, "offset")?,
            )
            .await?,
        ),
        "list_websocket_frame_feed" => serialize(
            commands::websocket::list_websocket_frame_feed(
                state,
                optional(&args, "direction")?,
                optional(&args, "frame_type")?,
                optional(&args, "session_id")?,
                optional(&args, "search")?,
                parse(&args, "limit")?,
                parse(&args, "offset")?,
            )
            .await?,
        ),
        "get_websocket_frame" => {
            serialize(commands::websocket::get_websocket_frame(state, parse(&args, "id")?).await?)
        }
        "get_websocket_stats" => serialize(commands::websocket::get_websocket_stats(state).await?),
        "clear_websocket_history" => {
            serialize(commands::websocket::clear_websocket_history(state).await?)
        }
        "list_site_map" => serialize(commands::sitemap::list_site_map(state).await?),
        "list_site_map_requests" => serialize(
            commands::sitemap::list_site_map_requests(
                state,
                parse(&args, "host")?,
                optional(&args, "path_prefix")?,
                parse(&args, "limit")?,
            )
            .await?,
        ),
        "get_ca_certificate_info" => {
            serialize(commands::cert::get_ca_certificate_info(state).await?)
        }
        "install_ca_certificate" => serialize(commands::cert::install_ca_certificate(state).await?),
        "get_system_info" => serialize(commands::system::get_system_info()),
        "open_url" => {
            commands::system::open_url(app.clone(), parse(&args, "url")?)?;
            Ok(Value::Null)
        }
        "open_file_dialog" => serialize(
            commands::system::open_file_dialog(app.clone(), optional(&args, "filters")?).await?,
        ),
        "read_clipboard_text" => serialize(commands::system::read_clipboard_text(app.clone())?),
        "read_text_file" => serialize(commands::system::read_text_file(parse(&args, "path")?)?),
        "filter_requests" => serialize(
            commands::filter::filter_requests(
                state,
                parse(&args, "operation_id")?,
                parse(&args, "ids")?,
                parse(&args, "config")?,
            )
            .await?,
        ),
        "cancel_request_filter" => {
            commands::filter::cancel_request_filter(state, parse(&args, "operation_id")?)?;
            Ok(Value::Null)
        }
        "validate_filter_match_config" => serialize(validate_match(parse(&args, "match_config")?)),
        "intruder_run" => {
            commands::intruder::intruder_run(state, parse(&args, "config")?).await?;
            Ok(Value::Null)
        }
        "intruder_pause" => {
            commands::intruder::intruder_pause(state, parse(&args, "attack_id")?).await?;
            Ok(Value::Null)
        }
        "intruder_resume" => {
            commands::intruder::intruder_resume(state, parse(&args, "attack_id")?).await?;
            Ok(Value::Null)
        }
        "intruder_stop" => {
            commands::intruder::intruder_stop(state, parse(&args, "attack_id")?).await?;
            Ok(Value::Null)
        }
        "list_hammer_templates" => serialize(commands::hammer::list_hammer_templates()),
        "validate_hammer_script" => {
            commands::hammer::validate_hammer_script(parse(&args, "script_text")?).await?;
            Ok(Value::Null)
        }
        "start_hammer" => {
            commands::hammer::start_hammer(state, parse(&args, "params")?).await?;
            Ok(Value::Null)
        }
        "stop_hammer" => {
            commands::hammer::stop_hammer(state).await?;
            Ok(Value::Null)
        }
        "hammer_status" => serialize(commands::hammer::hammer_status(state).await?),
        "get_scope" => serialize(commands::scope::get_scope(state)?),
        "save_scope" => serialize(commands::scope::save_scope(state, parse(&args, "config")?)?),
        "scope_parse_rules_yaml" => serialize(commands::scope::scope_parse_rules_yaml(
            state,
            parse(&args, "yaml")?,
            parse(&args, "kind")?,
        )?),
        "get_filter_script_library" => {
            serialize(commands::filter_script::get_filter_script_library(state)?)
        }
        "upsert_filter_script" => serialize(commands::filter_script::upsert_filter_script(
            state,
            parse(&args, "script")?,
        )?),
        "set_filter_script_enabled" => {
            serialize(commands::filter_script::set_filter_script_enabled(
                state,
                parse(&args, "id")?,
                parse(&args, "enabled")?,
            )?)
        }
        "delete_filter_script" => serialize(commands::filter_script::delete_filter_script(
            state,
            parse(&args, "id")?,
        )?),
        "load_filter_script_file" => serialize(commands::filter_script::load_filter_script_file(
            parse(&args, "path")?,
        )?),
        "list_plugins" => serialize(commands::plugins::list_plugins(state).await?),
        "add_plugin" => {
            serialize(commands::plugins::add_plugin(state, parse(&args, "path")?).await?)
        }
        "remove_plugin" => {
            serialize(commands::plugins::remove_plugin(state, parse(&args, "id")?).await?)
        }
        "set_plugin_enabled" => serialize(
            commands::plugins::set_plugin_enabled(
                state,
                parse(&args, "id")?,
                parse(&args, "enabled")?,
            )
            .await?,
        ),
        "set_plugin_priority" => serialize(
            commands::plugins::set_plugin_priority(
                state,
                parse(&args, "id")?,
                parse(&args, "priority")?,
            )
            .await?,
        ),
        "reload_plugin" => {
            serialize(commands::plugins::reload_plugin(state, parse(&args, "id")?).await?)
        }
        "get_plugin_output" => serialize(
            commands::plugins::get_plugin_output(
                state,
                parse(&args, "id")?,
                optional(&args, "cursor")?,
            )
            .await?,
        ),
        "clear_plugin_output" => {
            serialize(commands::plugins::clear_plugin_output(state, parse(&args, "id")?).await?)
        }
        "get_plugin_source" => {
            serialize(commands::plugins::get_plugin_source(state, parse(&args, "id")?).await?)
        }
        "get_plugin_config" => {
            serialize(commands::plugins::get_plugin_config(state, parse(&args, "id")?).await?)
        }
        "set_plugin_config" => serialize(
            commands::plugins::set_plugin_config(
                state,
                parse(&args, "id")?,
                parse(&args, "config")?,
            )
            .await?,
        ),
        "call_plugin_action" => serialize(
            commands::plugins::call_plugin_action(
                state,
                parse(&args, "id")?,
                parse(&args, "action")?,
                optional(&args, "payload")?,
            )
            .await?,
        ),
        "send_request_to_plugin" => serialize(
            commands::plugins_send::send_request_to_plugin(
                state,
                parse(&args, "id")?,
                parse(&args, "action")?,
                parse(&args, "requestId")?,
            )
            .await?,
        ),
        "get_plugin_ui" => {
            serialize(commands::plugins::get_plugin_ui(state, parse(&args, "id")?).await?)
        }
        "run_plugin_passive" => serialize(
            commands::plugins::run_plugin_passive(state, parse(&args, "id")?, parse(&args, "ids")?)
                .await?,
        ),
        "get_log_settings" => serialize(commands::logs::get_log_settings(state).await?),
        "get_log_recording_status" => {
            serialize(commands::logs::get_log_recording_status(state).await?)
        }
        "get_logs" => serialize(commands::logs::get_logs(state, parse(&args, "input")?).await?),
        "get_traffic_config" => serialize(commands::traffic::get_traffic_config(state)),
        "get_proxy_auto_config" => serialize(commands::proxy_auto::get_proxy_auto_config(state)),
        "proxy_auto_test_rule" => serialize(commands::proxy_auto::proxy_auto_test_rule(parse(
            &args, "input",
        )?)?),
        "proxy_auto_load_file" => serialize(commands::proxy_auto::proxy_auto_load_file(parse(
            &args, "path",
        )?)?),
        "get_traffic_requests" => serialize(
            commands::traffic::get_traffic_requests(
                state,
                optional(&args, "before_id")?,
                optional(&args, "limit")?,
            )
            .await?,
        ),
        "get_lan_addresses" => serialize(commands::mobile::get_lan_addresses(state).await?),
        "get_proxy_qr_payload" => serialize(commands::mobile::get_proxy_qr_payload(state).await?),
        "get_ca_pem" => serialize(commands::mobile::get_ca_pem(state).await?),
        "get_firewall_status" => serialize(commands::firewall::get_firewall_status(state).await?),
        "get_network_config" => serialize(commands::network::get_network_config(state)),
        "get_seen_server_certificates" => {
            serialize(commands::network::get_seen_server_certificates(state))
        }
        "get_seen_server_certificate" => serialize(commands::network::get_seen_server_certificate(
            state,
            parse(&args, "id")?,
        )?),
        "get_project_info" => serialize(commands::project::get_project_info(state)),
        "get_project_settings" => serialize(commands::project::get_project_settings(state)),
        "preview_temp_project_name" => serialize(commands::project::preview_temp_project_name(
            parse(&args, "template")?,
        )?),
        "peek_project_file" => {
            serialize(commands::project::peek_project_file(parse(&args, "path")?))
        }
        "get_repeater_state" => serialize(commands::project::get_repeater_state(state)?),
        "get_ui_settings" => serialize(commands::settings::get_ui_settings(state)),
        "get_shortcuts" => serialize(commands::settings::get_shortcuts(state)),
        "get_scoped_settings" => serialize(commands::settings::get_scoped_settings(
            state,
            parse(&args, "kind")?,
        )),
        "session_parse_message" => serialize(
            commands::session::session_parse_message(state, parse(&args, "raw_base64")?).await?,
        ),
        "session_diff_message" => serialize(
            commands::session::session_diff_message(
                state,
                parse(&args, "session_id")?,
                parse(&args, "raw_base64")?,
            )
            .await?,
        ),
        "session_apply_to_request" => serialize(
            commands::session::session_apply_to_request(
                state,
                parse(&args, "session_id")?,
                parse(&args, "request_data")?,
            )
            .await?,
        ),
        "session_export_yaml" => serialize(commands::session::session_export_yaml(state).await?),
        "session_export_tab_yaml" => serialize(
            commands::session::session_export_tab_yaml(state, parse(&args, "tab")?).await?,
        ),
        "environment_export_yaml" => {
            serialize(commands::environment::environment_export_yaml(state).await?)
        }
        "environment_test_script" => serialize(
            commands::environment::environment_test_script(
                state,
                parse(&args, "source")?,
                parse(&args, "variable")?,
            )
            .await?,
        ),
        name if pipeline_ext::SUPPORTED.contains(&name) => {
            pipeline_ext::dispatch(state, name, args).await
        }
        name if authz_ext::SUPPORTED.contains(&name) => {
            authz_ext::dispatch(state, name, args).await
        }
        _ => Err(format!("unsupported web debug command: {name}")),
    }
}

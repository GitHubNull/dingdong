//! 完整 CLI 能力 dispatch：与服务端门控（`capabilities::is_allowed`）配套使用。
//! 旧浏览器白名单命令仍由 `web_debug::commands::dispatch` 的原有分支处理。

use crate::{commands, state::AppState};
use serde_json::Value;
use tauri::{AppHandle, State};

use super::super::support::{optional, parse, serialize};

/// 由同一份命令清单同时生成 `supports` 与 `dispatch` 的匹配分支，避免两者漂移。
macro_rules! cli_dispatch {
    (
        state: $state:ident,
        app: $app:ident,
        args: $args:ident,
        name: $name:ident,
        arms: {
            $($cmd:literal => $body:block),* $(,)?
        }
    ) => {
        /// 是否由完整能力 dispatch 处理。
        pub(crate) fn supports(name: &str) -> bool {
            matches!(name, $($cmd)|*)
        }

        /// 分发新增的 CLI 允许命令（调用方已确认 `name` 属于注册表）。
        pub(crate) async fn dispatch(
            $state: State<'_, AppState>,
            $app: AppHandle,
            $name: &str,
            $args: Value,
        ) -> Result<Value, String> {
            match $name {
                $(
                    $cmd => { $body }
                )*
                _ => Err(format!("unsupported cli command: {}", $name)),
            }
        }
    };
}

cli_dispatch! {
    state: state,
    app: app,
    args: args,
    name: name,
    arms: {
        "get_app_version" => {
            serialize(commands::system::get_app_version())
        },
        "save_project_settings" => {
            serialize(commands::project::save_project_settings(
                state,
                parse(&args, "input")?,
            )?)
        },
        "save_repeater_state" => {
            commands::project::save_repeater_state(state, parse(&args, "data")?).await?;
            Ok(Value::Null)
        },
        "save_highlights_state" => {
            commands::project::save_highlights_state(state, parse(&args, "data")?).await?;
            Ok(Value::Null)
        },
        "save_bookmarks_state" => {
            commands::project::save_bookmarks_state(state, parse(&args, "data")?).await?;
            Ok(Value::Null)
        },
        "delete_request" => {
            commands::requests::delete_request(state, parse(&args, "id")?).await?;
            Ok(Value::Null)
        },
        "get_request_count" => {
            serialize(commands::requests::get_request_count(state).await?)
        },
        "set_proxy_auto_config" => {
            serialize(commands::proxy_auto::set_proxy_auto_config(
                state,
                parse(&args, "config")?,
            )?)
        },
        "proxy_auto_save_file" => {
            commands::proxy_auto::proxy_auto_save_file(
                parse(&args, "path")?,
                parse(&args, "config")?,
            )?;
            Ok(Value::Null)
        },
        "set_intercept_config" => {
            serialize(commands::intercept::set_intercept_config(
                state,
                parse(&args, "config")?,
            ).await?)
        },
        "save_mock_config" => {
            serialize(commands::mock::save_mock_config(
                state,
                parse(&args, "config")?,
            )?)
        },
        "test_mock_script" => {
            serialize(commands::mock::test_mock_script(
                state,
                parse(&args, "source")?,
                parse(&args, "request")?,
            ).await?)
        },
        "authz_clear_runs" => {
            commands::authz::authz_clear_runs(state).await?;
            Ok(Value::Null)
        },
        "authz_save_target" => {
            serialize(commands::authz::authz_save_target(
                state,
                parse(&args, "target")?,
            ).await?)
        },
        "authz_delete_target" => {
            commands::authz::authz_delete_target(state, parse(&args, "id")?).await?;
            Ok(Value::Null)
        },
        "authz_save_rule" => {
            serialize(commands::authz::authz_save_rule(
                state,
                parse(&args, "rule")?,
            ).await?)
        },
        "authz_delete_rule" => {
            commands::authz::authz_delete_rule(state, parse(&args, "id")?).await?;
            Ok(Value::Null)
        },
        "authz_save_config" => {
            commands::authz::authz_save_config(state, parse(&args, "config")?).await?;
            Ok(Value::Null)
        },
        "authz_delete_run" => {
            commands::authz::authz_delete_run(state, parse(&args, "id")?).await?;
            Ok(Value::Null)
        },
        "authz_save_scope_entry" => {
            serialize(commands::authz_ext::authz_save_scope_entry(
                state,
                parse(&args, "entry")?,
            ).await?)
        },
        "authz_delete_scope_entry" => {
            commands::authz_ext::authz_delete_scope_entry(state, parse(&args, "id")?).await?;
            Ok(Value::Null)
        },
        "authz_clear_dedup_keys" => {
            commands::authz_ext::authz_clear_dedup_keys(state).await?;
            Ok(Value::Null)
        },
        "authz_export_scope_yaml" => {
            serialize(commands::authz_ext::authz_export_scope_yaml(state).await?)
        },
        "authz_import_scope_yaml" => {
            serialize(commands::authz_ext::authz_import_scope_yaml(
                state,
                parse(&args, "yaml")?,
                parse(&args, "mode")?,
            ).await?)
        },
        "authz_save_dedup_config" => {
            serialize(commands::authz_ext::authz_save_dedup_config(
                state,
                parse(&args, "config")?,
            ).await?)
        },
        "authz_delete_dedup_config" => {
            commands::authz_ext::authz_delete_dedup_config(state, parse(&args, "id")?).await?;
            Ok(Value::Null)
        },
        "authz_export_dedup_yaml" => {
            serialize(commands::authz_ext::authz_export_dedup_yaml(state).await?)
        },
        "authz_import_dedup_yaml" => {
            serialize(commands::authz_ext::authz_import_dedup_yaml(
                state,
                parse(&args, "yaml")?,
                parse(&args, "mode")?,
            ).await?)
        },
        "authz_save_api_rule" => {
            serialize(commands::authz_ext::authz_save_api_rule(
                state,
                parse(&args, "rule")?,
            ).await?)
        },
        "authz_delete_api_rule" => {
            commands::authz_ext::authz_delete_api_rule(state, parse(&args, "id")?).await?;
            Ok(Value::Null)
        },
        "authz_export_api_rules_yaml" => {
            serialize(commands::authz_ext::authz_export_api_rules_yaml(state).await?)
        },
        "authz_import_api_rules_yaml" => {
            serialize(commands::authz_ext::authz_import_api_rules_yaml(
                state,
                parse(&args, "yaml")?,
                parse(&args, "mode")?,
            ).await?)
        },
        "authz_reextract_targets" => {
            serialize(commands::authz_ext::authz_reextract_targets(state).await?)
        },
        "authz_export_rules_yaml" => {
            serialize(commands::authz_ext::authz_export_rules_yaml(state).await?)
        },
        "authz_import_rules_yaml" => {
            serialize(commands::authz_ext::authz_import_rules_yaml(
                state,
                parse(&args, "yaml")?,
                parse(&args, "mode")?,
            ).await?)
        },
        "authz_save_test_info" => {
            commands::authz_ext::authz_save_test_info(state, parse(&args, "info")?).await?;
            Ok(Value::Null)
        },
        "authz_clear_test_info" => {
            commands::authz_ext::authz_clear_test_info(state).await?;
            Ok(Value::Null)
        },
        "authz_export_report" => {
            serialize(commands::authz_ext::authz_export_report(
                state,
                parse(&args, "format")?,
                optional(&args, "run_id")?,
            ).await?)
        },
        "authz_create_targets" => {
            serialize(commands::authz_ext::authz_create_targets(
                state,
                parse(&args, "request_ids")?,
            ).await?)
        },
        "log_plugin_ui_message" => {
            commands::plugins::log_plugin_ui_message(
                state,
                parse(&args, "id")?,
                parse(&args, "message")?,
            ).await?;
            Ok(Value::Null)
        },
        "save_log_settings" => {
            serialize(commands::logs::save_log_settings(
                state,
                parse(&args, "input")?,
            ).await?)
        },
        "set_log_recording" => {
            serialize(commands::logs::set_log_recording(
                state,
                parse(&args, "recording")?,
                optional(&args, "duration_minutes")?,
            ).await?)
        },
        "clear_logs" => {
            serialize(commands::logs::clear_logs(state).await?)
        },
        "mobile_pairing_status" => {
            serialize(commands::mobile::mobile_pairing_status(state).await?)
        },
        "save_traffic_config" => {
            serialize(commands::traffic::save_traffic_config(
                state,
                parse(&args, "config")?,
            )?)
        },
        "set_traffic_recording" => {
            serialize(commands::traffic::set_traffic_recording(
                state,
                parse(&args, "recording")?,
            )?)
        },
        "remove_traffic_entries" => {
            serialize(commands::traffic::remove_traffic_entries(
                state,
                parse(&args, "ids")?,
            ).await?)
        },
        "clear_traffic" => {
            serialize(commands::traffic::clear_traffic(state).await?)
        },
        "save_network_connections" => {
            serialize(commands::network::save_network_connections(
                app,
                state,
                parse(&args, "connections")?,
            ).await?)
        },
        "save_network_http" => {
            serialize(commands::network::save_network_http(
                app,
                state,
                parse(&args, "http")?,
            ).await?)
        },
        "save_network_tls" => {
            serialize(commands::network::save_network_tls(
                app,
                state,
                parse(&args, "tls")?,
            ).await?)
        },
        "save_network_dns" => {
            serialize(commands::network::save_network_dns(
                app,
                state,
                parse(&args, "dns")?,
            ).await?)
        },
        "respond_network_credentials" => {
            commands::network::respond_network_credentials(
                state,
                parse(&args, "challenge_id")?,
                optional(&args, "reply")?,
            )?;
            Ok(Value::Null)
        },
        "save_scoped_settings" => {
            serialize(commands::settings::save_scoped_settings(
                state,
                parse(&args, "kind")?,
                parse(&args, "scope")?,
                parse(&args, "config")?,
            )?)
        },
        "clear_scoped_project" => {
            serialize(commands::settings::clear_scoped_project(
                state,
                parse(&args, "kind")?,
            )?)
        },
        "export_settings" => {
            serialize(commands::settings::export_settings(
                state,
                parse(&args, "path")?,
                parse(&args, "scope")?,
            )?)
        },
        "import_settings" => {
            serialize(commands::settings::import_settings(
                app,
                state,
                parse(&args, "path")?,
            ).await?)
        },
        "session_import_yaml" => {
            serialize(commands::session::session_import_yaml(
                state,
                parse(&args, "yaml")?,
                parse(&args, "scope")?,
            ).await?)
        },
        "session_import_tab_yaml" => {
            serialize(commands::session::session_import_tab_yaml(
                state,
                parse(&args, "tab")?,
                parse(&args, "yaml")?,
                parse(&args, "scope")?,
            ).await?)
        },
        "environment_import_yaml" => {
            serialize(commands::environment::environment_import_yaml(
                state,
                parse(&args, "yaml")?,
                parse(&args, "scope")?,
                optional(&args, "target_environment_id")?,
            ).await?)
        },
    }
}

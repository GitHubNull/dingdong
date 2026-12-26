mod authz;
mod cert;
mod commands;
mod db;
mod dto;
mod environment;
mod error;
mod events;
mod filter;
mod filter_script;
mod firewall;
mod hammer;
mod intercept;
mod intruder;
mod logging;
mod mobile;
mod mock;
mod network;
mod pipeline;
mod plugin;
mod project;
mod proxy;
mod proxy_auto;
mod replay;
mod scope;
mod session;
mod settings;
mod state;
mod text_shot;
mod traffic;
mod utils;
mod web_debug;

use tauri::Manager;

use std::sync::atomic::{AtomicBool, Ordering};

static EXIT_SAVE_STARTED: AtomicBool = AtomicBool::new(false);

pub fn run() {
    // WebKitGTK 硬件加速路径会把 overflow 滚动层/透明背景上的文本光栅化为灰度抗锯齿
    //（笔干明显加粗），与普通层（子像素抗锯齿）观感不一致——软换行开/关、列表选中/未选中
    // 都会触发字重跳变。强制非合成渲染路径，全应用文本光栅化路径统一。
    // 外部显式设置同名变量时不覆盖（用户逃生通道）。
    if cfg!(target_os = "linux") && std::env::var_os("WEBKIT_DISABLE_COMPOSITING_MODE").is_none() {
        std::env::set_var("WEBKIT_DISABLE_COMPOSITING_MODE", "1");
    }
    logging::register_subscriber();

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let app_state =
                state::AppState::initialize(app.handle()).map_err(std::io::Error::other)?;
            commands::splash::create_windows(app, &app_state.ui_settings.snapshot())?;

            let proxy = app_state.proxy.clone();
            let intercept = app_state.intercept.clone();
            let logging = app_state.logging.clone();
            let project = app_state.project.clone();
            let plugins = app_state.plugins.clone();
            let cli_runtime = app_state.cli_runtime.clone();
            app.manage(app_state);
            tauri::async_runtime::spawn(logging.run());
            tauri::async_runtime::spawn(async move {
                plugins.start_enabled().await;
            });
            let backup_project = std::sync::Arc::clone(&project);
            tauri::async_runtime::spawn(project.autosave_loop());
            tauri::async_runtime::spawn(backup_project.backup_loop());

            let cli_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                cli_runtime.start(cli_handle).await;
            });

            if std::env::var("DINGDONG_AUTOSTART_PROXY").ok().as_deref() == Some("1") {
                let port = std::env::var("DINGDONG_PROXY_PORT")
                    .ok()
                    .and_then(|value| value.parse::<u16>().ok());
                tauri::async_runtime::spawn(async move {
                    let result = match port {
                        Some(port) => proxy.start_single(port).await.map(|_| ()),
                        None => proxy.start_from_config().await.map(|_| ()),
                    };
                    if let Err(error) = result {
                        tracing::error!(%error, "failed to autostart proxy");
                    }
                });
            }
            let startup_mode = intercept.config().startup;
            if startup_mode == intercept::InterceptStartupMode::Enable
                || std::env::var("DINGDONG_AUTOSTART_INTERCEPT")
                    .ok()
                    .as_deref()
                    == Some("1")
            {
                intercept.set_enabled(true);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::system::get_app_version,
            commands::splash::finish_startup_splash,
            commands::splash::get_startup_init_state,
            commands::splash::notify_startup_init_state,
            commands::system::get_system_info,
            commands::system::open_url,
            commands::system::open_file_dialog,
            commands::system::save_file_dialog,
            commands::system::pick_directory,
            commands::system::write_binary_file,
            commands::system::stitch_png_chunks,
            text_shot::render_text_shot_file,
            text_shot::render_text_shot_clipboard,
            commands::system::read_clipboard_text,
            commands::system::read_text_file,
            commands::project::get_project_info,
            commands::project::get_project_settings,
            commands::project::save_project_settings,
            commands::project::clear_recent_projects,
            commands::project::preview_temp_project_name,
            commands::project::peek_project_file,
            commands::project::open_project,
            commands::project::create_project,
            commands::project::save_project,
            commands::project::save_project_as,
            commands::project::pin_project_configs,
            commands::project::get_repeater_state,
            commands::project::save_repeater_state,
            commands::project::get_highlights_state,
            commands::project::save_highlights_state,
            commands::project::get_bookmarks_state,
            commands::project::save_bookmarks_state,
            commands::filter::filter_requests,
            commands::filter::cancel_request_filter,
            commands::filter::validate_filter_match_config,
            commands::scope::get_scope,
            commands::scope::save_scope,
            commands::scope::scope_parse_rules_yaml,
            commands::filter_script::get_filter_script_library,
            commands::filter_script::upsert_filter_script,
            commands::filter_script::set_filter_script_enabled,
            commands::filter_script::delete_filter_script,
            commands::filter_script::load_filter_script_file,
            commands::requests::get_requests,
            commands::requests::get_request,
            commands::requests::delete_request,
            commands::requests::delete_requests,
            commands::requests::clear_requests,
            commands::requests::get_request_count,
            commands::requests::update_request_metadata,
            commands::requests::get_statistics,
            commands::cert::get_ca_certificate_info,
            commands::cert::install_ca_certificate,
            commands::proxy::start_proxy,
            commands::proxy::stop_proxy,
            commands::proxy::get_proxy_status,
            commands::proxy::restart_proxy,
            commands::proxy::get_proxy_config,
            commands::proxy::save_proxy_listeners,
            commands::proxy_auto::get_proxy_auto_config,
            commands::proxy_auto::set_proxy_auto_config,
            commands::proxy_auto::proxy_auto_test_rule,
            commands::proxy_auto::proxy_auto_load_file,
            commands::proxy_auto::proxy_auto_save_file,
            commands::intercept::enable_intercept,
            commands::intercept::disable_intercept,
            commands::intercept::get_intercept_status,
            commands::intercept::get_intercept_queue,
            commands::intercept::forward_intercepted_request,
            commands::intercept::drop_intercepted_request,
            commands::intercept::modify_intercepted_request,
            commands::intercept::get_intercept_config,
            commands::intercept::set_intercept_config,
            commands::mock::get_mock_config,
            commands::mock::save_mock_config,
            commands::mock::load_mock_script_file,
            commands::mock::test_mock_script,
            commands::replay::replay_request,
            commands::replay::get_replay_history,
            commands::intruder::intruder_run,
            commands::intruder::intruder_pause,
            commands::intruder::intruder_resume,
            commands::intruder::intruder_stop,
            commands::hammer::list_hammer_templates,
            commands::hammer::validate_hammer_script,
            commands::hammer::start_hammer,
            commands::hammer::stop_hammer,
            commands::hammer::hammer_status,
            commands::authz::authz_list_targets,
            commands::authz::authz_get_target,
            commands::authz::authz_list_all_results,
            commands::authz::authz_clear_runs,
            commands::authz::authz_save_target,
            commands::authz::authz_delete_target,
            commands::authz::authz_list_rules,
            commands::authz::authz_save_rule,
            commands::authz::authz_delete_rule,
            commands::authz::authz_get_config,
            commands::authz::authz_save_config,
            commands::authz::authz_start_run,
            commands::authz::authz_cancel_run,
            commands::authz::authz_list_runs,
            commands::authz::authz_list_results,
            commands::authz::authz_get_result_detail,
            commands::authz::authz_delete_run,
            commands::authz_ext::authz_list_scope_entries,
            commands::authz_ext::authz_save_scope_entry,
            commands::authz_ext::authz_delete_scope_entry,
            commands::authz_ext::authz_get_auto_state,
            commands::authz_ext::authz_clear_dedup_keys,
            commands::authz_ext::authz_export_scope_yaml,
            commands::authz_ext::authz_import_scope_yaml,
            commands::authz_ext::authz_list_dedup_configs,
            commands::authz_ext::authz_save_dedup_config,
            commands::authz_ext::authz_delete_dedup_config,
            commands::authz_ext::authz_export_dedup_yaml,
            commands::authz_ext::authz_import_dedup_yaml,
            commands::authz_ext::authz_list_api_rules,
            commands::authz_ext::authz_save_api_rule,
            commands::authz_ext::authz_delete_api_rule,
            commands::authz_ext::authz_test_api_rule,
            commands::authz_ext::authz_export_api_rules_yaml,
            commands::authz_ext::authz_import_api_rules_yaml,
            commands::authz_ext::authz_reextract_targets,
            commands::authz_ext::authz_export_rules_yaml,
            commands::authz_ext::authz_import_rules_yaml,
            commands::authz_ext::authz_get_test_info,
            commands::authz_ext::authz_save_test_info,
            commands::authz_ext::authz_clear_test_info,
            commands::authz_ext::authz_export_report,
            commands::authz_ext::authz_create_targets,
            commands::plugins::list_plugins,
            commands::plugins::add_plugin,
            commands::plugins::remove_plugin,
            commands::plugins::set_plugin_enabled,
            commands::plugins::set_plugin_priority,
            commands::plugins::reload_plugin,
            commands::plugins::get_plugin_output,
            commands::plugins::clear_plugin_output,
            commands::plugins::get_plugin_source,
            commands::plugins::get_plugin_config,
            commands::plugins::set_plugin_config,
            commands::plugins::call_plugin_action,
            commands::plugins::log_plugin_ui_message,
            commands::plugins::get_plugin_ui,
            commands::plugins::run_plugin_passive,
            commands::plugins_send::send_request_to_plugin,
            commands::sitemap::list_site_map,
            commands::sitemap::list_site_map_requests,
            commands::websocket::get_websocket_sessions,
            commands::websocket::get_websocket_frames,
            commands::websocket::list_websocket_frame_feed,
            commands::websocket::get_websocket_frame,
            commands::websocket::get_websocket_stats,
            commands::websocket::clear_websocket_history,
            commands::logs::get_log_settings,
            commands::logs::save_log_settings,
            commands::logs::set_log_recording,
            commands::logs::get_log_recording_status,
            commands::logs::get_logs,
            commands::logs::clear_logs,
            commands::mobile::get_lan_addresses,
            commands::mobile::get_proxy_qr_payload,
            commands::mobile::get_ca_pem,
            commands::mobile::mobile_adb_install_ca,
            commands::mobile::regenerate_mobile_nickname,
            commands::mobile::mobile_pairing_start,
            commands::mobile::mobile_pairing_status,
            commands::mobile::mobile_pairing_stop,
            commands::firewall::get_firewall_status,
            commands::firewall::ensure_firewall_rule,
            commands::traffic::get_traffic_config,
            commands::traffic::save_traffic_config,
            commands::traffic::set_traffic_recording,
            commands::traffic::get_traffic_requests,
            commands::traffic::remove_traffic_entries,
            commands::traffic::clear_traffic,
            commands::network::get_network_config,
            commands::network::save_network_connections,
            commands::network::save_network_http,
            commands::network::save_network_tls,
            commands::network::save_network_dns,
            commands::network::respond_network_credentials,
            commands::network::get_seen_server_certificates,
            commands::network::get_seen_server_certificate,
            commands::settings::get_ui_settings,
            commands::settings::save_ui_settings,
            commands::settings::get_shortcuts,
            commands::settings::save_shortcuts,
            commands::settings::get_scoped_settings,
            commands::settings::save_scoped_settings,
            commands::cli::get_cli_settings,
            commands::cli::save_cli_settings,
            commands::cli::generate_cli_token,
            commands::cli::get_cli_token,
            commands::settings::clear_scoped_project,
            commands::settings::export_settings,
            commands::settings::import_settings,
            commands::session::session_parse_message,
            commands::session::session_diff_message,
            commands::session::session_apply_to_request,
            commands::session::session_export_yaml,
            commands::session::session_import_yaml,
            commands::session::session_export_tab_yaml,
            commands::session::session_import_tab_yaml,
            commands::pipeline::pipeline_validate,
            commands::pipeline::pipeline_test_run,
            commands::pipeline::pipeline_compile_script,
            commands::pipeline::pipeline_go_available,
            commands::pipeline::pipeline_inject_run,
            commands::pipeline::pipeline_set_trace,
            commands::pipeline::pipeline_export_yaml,
            commands::pipeline::pipeline_import_yaml,
            commands::pipeline_manual::pipeline_manual_run,
            commands::environment::environment_export_yaml,
            commands::environment::environment_import_yaml,
            commands::environment::environment_test_script,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Dingdong");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::ExitRequested { api, code, .. } = event {
            if code == Some(tauri::RESTART_EXIT_CODE) {
                return;
            }
            let state = app_handle.state::<state::AppState>();
            state.cli_runtime.cleanup_sync();
            if !state.project.has_unsaved() {
                state.project.discard_work_dir_for_exit();
                return;
            }
            if EXIT_SAVE_STARTED.swap(true, Ordering::SeqCst) {
                return;
            }
            api.prevent_exit();
            let handle = app_handle.clone();
            std::thread::spawn(move || {
                let state = handle.state::<state::AppState>();
                if let Err(error) = state.project.flush_for_exit() {
                    tracing::error!(%error, "failed to save project before exit");
                }
                handle.exit(0);
            });
        }
    });
}

mod cert;
mod commands;
mod db;
mod dto;
mod error;
mod events;
mod state;
mod utils;

use tauri::Manager;
use tracing_subscriber::EnvFilter;

pub fn run() {
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    let _ = tracing_subscriber::fmt().with_env_filter(filter).try_init();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_state =
                state::AppState::initialize(app.handle()).map_err(std::io::Error::other)?;
            app.manage(app_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::system::get_app_version,
            commands::system::get_system_info,
            commands::system::open_url,
            commands::system::open_file_dialog,
            commands::system::save_file_dialog,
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running Goditing");
}

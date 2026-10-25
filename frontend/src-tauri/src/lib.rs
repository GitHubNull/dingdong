mod commands;
mod dto;
mod error;
mod events;
mod state;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(state::AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::system::get_app_version,
            commands::system::get_system_info,
            commands::system::open_url,
            commands::system::open_file_dialog,
            commands::system::save_file_dialog,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Goditing");
}

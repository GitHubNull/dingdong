//! 本地专属 UI 级能力 dispatch（弹窗/文件/长图/工程生命周期/系统副作用/CLI 自身设置）。
//! 远程调用由 server/policy 侧依据 `capabilities::is_local_only` 拒绝。

use serde_json::Value;
use tauri::{AppHandle, Manager, State};

use crate::commands;
use crate::state::AppState;

use super::super::support::{optional, parse, serialize};

pub(crate) fn supports_local(name: &str) -> bool {
    matches!(
        name,
        "open_url"
            | "read_clipboard_text"
            | "open_file_dialog"
            | "save_file_dialog"
            | "pick_directory"
            | "read_text_file"
            | "write_binary_file"
            | "stitch_png_chunks"
            | "render_text_shot_file"
            | "render_text_shot_clipboard"
            | "install_ca_certificate"
            | "ensure_firewall_rule"
            | "mobile_adb_install_ca"
            | "mobile_pairing_start"
            | "mobile_pairing_stop"
            | "regenerate_mobile_nickname"
            | "finish_startup_splash"
            | "get_startup_init_state"
            | "notify_startup_init_state"
            | "save_ui_settings"
            | "save_shortcuts"
            | "open_project"
            | "create_project"
            | "save_project"
            | "save_project_as"
            | "clear_recent_projects"
            | "preview_temp_project_name"
            | "peek_project_file"
            | "pin_project_configs"
            | "get_cli_settings"
            | "save_cli_settings"
            | "generate_cli_token"
            | "get_cli_token"
    )
}

pub(crate) async fn dispatch_local(
    state: State<'_, AppState>,
    app: AppHandle,
    name: &str,
    args: Value,
) -> Result<Value, String> {
    match name {
        "open_url" => {
            commands::system::open_url(app.clone(), parse(&args, "url")?)?;
            Ok(Value::Null)
        }
        "read_clipboard_text" => serialize(commands::system::read_clipboard_text(app.clone())?),
        "open_file_dialog" => serialize(
            commands::system::open_file_dialog(app.clone(), optional(&args, "filters")?).await?,
        ),
        "save_file_dialog" => serialize(
            commands::system::save_file_dialog(
                app.clone(),
                parse(&args, "default_filename")?,
                optional(&args, "filters")?,
            )
            .await?,
        ),
        "pick_directory" => serialize(commands::system::pick_directory(app.clone()).await?),
        "read_text_file" => serialize(commands::system::read_text_file(parse(&args, "path")?)?),
        "write_binary_file" => {
            commands::system::write_binary_file(
                parse(&args, "path")?,
                parse(&args, "data_base64")?,
            )?;
            Ok(Value::Null)
        }
        "stitch_png_chunks" => serialize(commands::system::stitch_png_chunks(parse(
            &args, "chunks",
        )?)?),
        "render_text_shot_file" => {
            crate::text_shot::render_text_shot_file(
                parse(&args, "path")?,
                parse(&args, "request")?,
            )
            .await?;
            Ok(Value::Null)
        }
        "render_text_shot_clipboard" => {
            crate::text_shot::render_text_shot_clipboard(app.clone(), parse(&args, "request")?)
                .await?;
            Ok(Value::Null)
        }
        "install_ca_certificate" => serialize(commands::cert::install_ca_certificate(state).await?),
        "ensure_firewall_rule" => serialize(
            commands::firewall::ensure_firewall_rule(
                state,
                optional(&args, "auto")?.unwrap_or(false),
            )
            .await?,
        ),
        "mobile_adb_install_ca" => serialize(commands::mobile::mobile_adb_install_ca(state).await?),
        "mobile_pairing_start" => serialize(commands::mobile::mobile_pairing_start(state).await?),
        "mobile_pairing_stop" => {
            commands::mobile::mobile_pairing_stop(state).await?;
            Ok(Value::Null)
        }
        "regenerate_mobile_nickname" => serialize(
            commands::mobile::regenerate_mobile_nickname(state, optional(&args, "style")?).await?,
        ),
        "finish_startup_splash" => {
            commands::splash::finish_startup_splash(
                app.clone(),
                parse(&args, "style")?,
                optional(&args, "muted")?.unwrap_or(false),
            );
            Ok(Value::Null)
        }
        "get_startup_init_state" => {
            let startup = app.state::<commands::splash::StartupState>();
            serialize(commands::splash::get_startup_init_state(startup))
        }
        "notify_startup_init_state" => {
            let startup = app.state::<commands::splash::StartupState>();
            commands::splash::notify_startup_init_state(
                app.clone(),
                startup,
                parse(&args, "payload")?,
            );
            Ok(Value::Null)
        }
        "save_ui_settings" => serialize(commands::settings::save_ui_settings(
            state,
            parse(&args, "settings")?,
        )?),
        "save_shortcuts" => serialize(commands::settings::save_shortcuts(
            state,
            parse(&args, "data")?,
        )?),
        "open_project" => {
            serialize(commands::project::open_project(state, parse(&args, "path")?).await?)
        }
        "create_project" => {
            serialize(commands::project::create_project(state, parse(&args, "input")?).await?)
        }
        "save_project" => serialize(commands::project::save_project(state).await?),
        "save_project_as" => {
            serialize(commands::project::save_project_as(state, parse(&args, "input")?).await?)
        }
        "clear_recent_projects" => serialize(commands::project::clear_recent_projects(state)?),
        "preview_temp_project_name" => serialize(commands::project::preview_temp_project_name(
            parse(&args, "template")?,
        )?),
        "peek_project_file" => {
            serialize(commands::project::peek_project_file(parse(&args, "path")?))
        }
        "pin_project_configs" => serialize(commands::project::pin_project_configs(state)?),
        "get_cli_settings" => serialize(commands::cli::get_cli_settings(state)),
        "save_cli_settings" => {
            let input: commands::cli::CliSettingsInput = parse(&args, "settings")?;
            let next = commands::cli::next_settings_from_input(&state, input);
            state.cli_runtime.update_settings_detached(app, next)?;
            serialize(commands::cli::build_view(&state))
        }
        "generate_cli_token" => {
            let token = state.cli_runtime.rotate_token_detached(app)?;
            serialize(commands::cli::GenerateCliTokenResult {
                token,
                settings: commands::cli::build_view(&state),
            })
        }
        "get_cli_token" => serialize(commands::cli::get_cli_token(state)),
        _ => Err(format!("unsupported local cli command: {name}")),
    }
}

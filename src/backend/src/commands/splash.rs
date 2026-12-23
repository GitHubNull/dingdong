use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::settings::UiSettings;

const EVENT_INIT_PROGRESS: &str = "startup:init-progress";
const EVENT_SPLASH_FINISHED: &str = "startup:splash-finished";

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupInitProgressPayload {
    pub progress: u8,
    pub current_task_id: Option<String>,
    pub done: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupSplashFinishedPayload {
    pub style: String,
    pub muted: bool,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupSnapshot {
    #[serde(flatten)]
    init: StartupInitProgressPayload,
    finished: bool,
    completion: Option<StartupSplashFinishedPayload>,
}

#[derive(Default)]
pub struct StartupState(Mutex<StartupSnapshot>);

#[tauri::command]
pub fn get_startup_init_state(state: State<'_, StartupState>) -> StartupSnapshot {
    state.0.lock().unwrap_or_else(|e| e.into_inner()).clone()
}

#[tauri::command]
pub fn finish_startup_splash(app: AppHandle, style: String, muted: bool) {
    let completion = StartupSplashFinishedPayload { style, muted };
    let state = app.state::<StartupState>();
    let mut snapshot = state.0.lock().unwrap_or_else(|e| e.into_inner());
    if snapshot.finished {
        return;
    }
    snapshot.finished = true;
    snapshot.completion = Some(completion.clone());
    drop(snapshot);
    let _ = app.emit(EVENT_SPLASH_FINISHED, completion);
    reveal_main_and_close_splash(&app);
}

#[tauri::command]
pub fn notify_startup_init_state(
    app: AppHandle,
    state: State<'_, StartupState>,
    payload: StartupInitProgressPayload,
) {
    state.0.lock().unwrap_or_else(|e| e.into_inner()).init = payload.clone();
    let _ = app.emit(EVENT_INIT_PROGRESS, payload);
}

pub fn reveal_main_and_close_splash(app: &AppHandle) {
    app.state::<StartupState>()
        .0
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .finished = true;
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.show();
        let _ = main_win.set_focus();
    }
    if let Some(splash_win) = app.get_webview_window("splash") {
        let _ = splash_win.close();
    }
}

pub fn create_windows(app: &tauri::App, settings: &UiSettings) -> tauri::Result<()> {
    app.manage(StartupState::default());
    let show_splash = settings.startup_animation.enabled
        && std::env::var("DINGDONG_NO_SPLASH").ok().as_deref() != Some("1");
    let main_url = if show_splash {
        "index.html?nativeSplash=1"
    } else {
        "index.html"
    };
    let builder =
        tauri::WebviewWindowBuilder::new(app, "main", tauri::WebviewUrl::App(main_url.into()))
            .title("叮咚")
            .inner_size(1400.0, 1000.0)
            .min_inner_size(1200.0, 900.0)
            .resizable(true)
            .visible(!show_splash);
    #[cfg(not(target_os = "macos"))]
    let builder = builder.decorations(false);
    #[cfg(target_os = "macos")]
    let builder = builder
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true);
    builder.center().build()?;
    if !show_splash {
        return Ok(());
    }

    let splash_url = format!(
        "index.html?splash=1&style={}&lang={}",
        settings.startup_animation.style, settings.language
    );
    let result =
        tauri::WebviewWindowBuilder::new(app, "splash", tauri::WebviewUrl::App(splash_url.into()))
            .title("叮咚")
            .inner_size(960.0, 580.0)
            .transparent(true)
            .decorations(false)
            .shadow(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .center()
            .build();
    match result {
        Ok(window) => {
            let handle = app.handle().clone();
            window.on_window_event(move |event| {
                if matches!(event, tauri::WindowEvent::Destroyed) {
                    reveal_main_and_close_splash(&handle);
                }
            });
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_millis(29_000)).await;
                if handle.get_webview_window("splash").is_some() {
                    reveal_main_and_close_splash(&handle);
                }
            });
        }
        Err(error) => {
            tracing::warn!(%error, "failed to create splash window; showing main");
            reveal_main_and_close_splash(app.handle());
        }
    }
    Ok(())
}

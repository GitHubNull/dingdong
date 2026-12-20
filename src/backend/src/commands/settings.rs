//! 设置命令：界面/快捷键持久化、五类分层配置读写、设置包导入导出。

use std::path::Path;

use serde_json::Value;
use tauri::{Emitter, State};

use crate::dto::{ScopedSettingsDto, SettingsExportResultDto, SettingsImportResultDto};
use crate::environment::EnvironmentConfig;
use crate::intercept::InterceptConfig;
use crate::mock::MockConfig;
use crate::proxy_auto::ProxyAutoConfig;
use crate::session::SessionConfig;
use crate::settings::{
    apply_bundle, clear_project_level, load_levels, normalize_level, parse_bytes, preferences,
    proxy_bundle, reload_kind, save_level, ExportScope, PluginConfigEntry, ProjectBundle,
    ScopedKind, ScopedPaths, SettingsBundle, SettingsScope, ShortcutsData, UiSettings, UserBundle,
    BUNDLE_VERSION, FORMAT_TAG, KINDS,
};
use crate::state::AppState;
use crate::traffic::TrafficConfig;
use crate::utils::config_io::MAX_CONFIG_BYTES;

pub(crate) fn scoped_paths(state: &AppState, kind: ScopedKind) -> ScopedPaths {
    ScopedPaths::new(
        &state.config_dir,
        &state.project.work_dir().join("config"),
        kind,
    )
}

fn default_level(kind: ScopedKind) -> Value {
    let value = match kind {
        ScopedKind::Scope => serde_json::to_value(crate::scope::ScopeConfig::default()),
        ScopedKind::Intercept => serde_json::to_value(InterceptConfig::default()),
        ScopedKind::Traffic => serde_json::to_value(TrafficConfig::default()),
        ScopedKind::Mock => serde_json::to_value(MockConfig::default()),
        ScopedKind::ProxyAuto => serde_json::to_value(ProxyAutoConfig::default()),
        ScopedKind::Session => serde_json::to_value(SessionConfig::default()),
        ScopedKind::Environment => serde_json::to_value(EnvironmentConfig::default()),
        ScopedKind::Pipeline => serde_json::to_value(crate::pipeline::PipelineConfig::default()),
    };
    value
        .ok()
        .and_then(|value| normalize_level(kind, value).ok())
        .unwrap_or(Value::Null)
}

pub(crate) fn scoped_dto(state: &AppState, kind: ScopedKind) -> ScopedSettingsDto {
    let levels = load_levels(kind, &scoped_paths(state, kind));
    let defaults = default_level(kind);
    let effective = levels
        .project
        .clone()
        .or_else(|| levels.user.clone())
        .unwrap_or_else(|| defaults.clone());
    ScopedSettingsDto {
        user: levels.user,
        project: levels.project,
        effective,
        defaults,
        warnings: levels.warnings,
    }
}

#[tauri::command]
pub fn get_ui_settings(state: State<'_, AppState>) -> UiSettings {
    state.ui_settings.snapshot()
}

#[tauri::command]
pub fn save_ui_settings(
    state: State<'_, AppState>,
    settings: UiSettings,
) -> Result<UiSettings, String> {
    state.ui_settings.replace(settings)
}

#[tauri::command]
pub fn get_shortcuts(state: State<'_, AppState>) -> ShortcutsData {
    state.shortcuts.snapshot()
}

#[tauri::command]
pub fn save_shortcuts(
    state: State<'_, AppState>,
    data: ShortcutsData,
) -> Result<ShortcutsData, String> {
    state.shortcuts.replace(data)
}

#[tauri::command]
pub fn get_scoped_settings(state: State<'_, AppState>, kind: ScopedKind) -> ScopedSettingsDto {
    scoped_dto(&state, kind)
}

#[tauri::command]
pub fn save_scoped_settings(
    state: State<'_, AppState>,
    kind: ScopedKind,
    scope: SettingsScope,
    config: Value,
) -> Result<ScopedSettingsDto, String> {
    let paths = scoped_paths(&state, kind);
    let dirty = state.project.dirty_tracker();
    save_level(kind, scope, &paths, config, Some(&dirty))?;
    if let Some(warning) = reload_kind(&state, kind) {
        tracing::warn!(%warning, "分层配置已保存但运行期快照刷新失败");
    }
    Ok(scoped_dto(&state, kind))
}

#[tauri::command]
pub fn clear_scoped_project(
    state: State<'_, AppState>,
    kind: ScopedKind,
) -> Result<ScopedSettingsDto, String> {
    let paths = scoped_paths(&state, kind);
    if clear_project_level(kind, &paths)? {
        state.project.dirty_tracker().mark();
        if let Some(warning) = reload_kind(&state, kind) {
            tracing::warn!(%warning, "分层配置已清除但运行期快照刷新失败");
        }
    }
    Ok(scoped_dto(&state, kind))
}

fn collect_user_bundle(state: &AppState, warnings: &mut Vec<String>) -> UserBundle {
    let mut bundle = UserBundle {
        proxy: Some(proxy_bundle(&state.proxy.config())),
        network: Some(state.network.store().snapshot()),
        logging: Some(state.logging.store_snapshot()),
        projects: Some(preferences(&state.project.settings_store().snapshot())),
        ui: Some(state.ui_settings.snapshot()),
        shortcuts: Some(state.shortcuts.snapshot()),
        ..UserBundle::default()
    };
    for info in state.plugins.list_info() {
        match state.plugins.get_config(&info.id) {
            Ok(config) => bundle.plugin_configs.push(PluginConfigEntry {
                id: info.id,
                name: info.name,
                config,
            }),
            Err(error) => warnings.push(format!("读取插件 {} 配置失败: {error}", info.name)),
        }
    }
    for kind in KINDS {
        let levels = load_levels(kind, &scoped_paths(state, kind));
        warnings.extend(levels.warnings);
        if let Some(value) = levels.user {
            *bundle.scoped_mut(kind) = Some(value);
        }
    }
    bundle
}

fn collect_project_bundle(state: &AppState, warnings: &mut Vec<String>) -> ProjectBundle {
    let mut bundle = ProjectBundle::default();
    for kind in KINDS {
        let levels = load_levels(kind, &scoped_paths(state, kind));
        warnings.extend(levels.warnings);
        if let Some(value) = levels.project {
            *bundle.scoped_mut(kind) = Some(value);
        }
    }
    bundle
}

#[tauri::command]
pub fn export_settings(
    state: State<'_, AppState>,
    path: String,
    scope: ExportScope,
) -> Result<SettingsExportResultDto, String> {
    let mut warnings = Vec::new();
    let user = (scope != ExportScope::Project).then(|| collect_user_bundle(&state, &mut warnings));
    let project =
        (scope != ExportScope::User).then(|| collect_project_bundle(&state, &mut warnings));
    let payload = SettingsBundle {
        format: FORMAT_TAG.to_string(),
        version: BUNDLE_VERSION,
        exported_at: Some(chrono::Local::now().to_rfc3339()),
        user,
        project,
    };
    let bytes =
        serde_yaml::to_string(&payload).map_err(|error| format!("序列化设置包失败: {error}"))?;
    crate::utils::config_io::write_bytes_atomic(Path::new(&path), bytes.as_bytes())
        .map_err(|error| format!("写入设置包失败: {error}"))?;
    Ok(SettingsExportResultDto { path, warnings })
}

#[tauri::command]
pub async fn import_settings(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<SettingsImportResultDto, String> {
    let bytes = std::fs::read(&path).map_err(|error| format!("读取设置包失败: {error}"))?;
    if bytes.len() as u64 > MAX_CONFIG_BYTES {
        return Err(format!(
            "设置包超过 {} MiB 上限",
            MAX_CONFIG_BYTES / (1024 * 1024)
        ));
    }
    let bundle = parse_bytes(&bytes)?;
    let emit = move |event: &'static str, payload: Value| {
        if let Err(error) = app.emit(event, payload) {
            tracing::warn!(%error, "failed to emit settings import event");
        }
    };
    let outcome = apply_bundle(&state, bundle, emit).await?;
    Ok(SettingsImportResultDto {
        applied: outcome.applied,
        warnings: outcome.warnings,
    })
}

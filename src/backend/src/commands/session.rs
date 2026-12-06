//! 会话命令：报文解析/差异/手动替换试算/导出与导入。
//! 配置的增删改仍走泛型 `save_scoped_settings`（kind=session），这里只做报文与文件流相关的专用命令。

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::Value;
use tauri::State;

use crate::dto::{
    SessionApplyResultDto, SessionDiffDto, SessionImportOutcomeDto, SessionParseResultDto,
    SessionTabImportOutcomeDto,
};
use crate::session::{parse_tab, SessionConfig};
use crate::settings::{load_levels, reload_kind, save_level, ScopedKind, SettingsScope};
use crate::state::AppState;

const MAX_RAW_MESSAGE_BYTES: usize = 8 * 1024 * 1024;
const MAX_IMPORT_BYTES: usize = 8 * 1024 * 1024;

fn decode_raw_message(raw_base64: &str) -> Result<String, String> {
    if raw_base64.len() > MAX_RAW_MESSAGE_BYTES / 3 * 4 + 4 {
        return Err(format!(
            "报文超过 {} MiB 上限",
            MAX_RAW_MESSAGE_BYTES / (1024 * 1024)
        ));
    }
    let bytes = STANDARD
        .decode(raw_base64)
        .map_err(|error| format!("报文 Base64 解码失败: {error}"))?;
    if bytes.len() > MAX_RAW_MESSAGE_BYTES {
        return Err(format!(
            "报文超过 {} MiB 上限",
            MAX_RAW_MESSAGE_BYTES / (1024 * 1024)
        ));
    }
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

#[tauri::command]
pub async fn session_parse_message(
    state: State<'_, AppState>,
    raw_base64: String,
) -> Result<SessionParseResultDto, String> {
    let raw = decode_raw_message(&raw_base64)?;
    Ok(SessionParseResultDto::new(
        state.session.parse_message(&raw)?,
    ))
}

#[tauri::command]
pub async fn session_diff_message(
    state: State<'_, AppState>,
    session_id: String,
    raw_base64: String,
) -> Result<SessionDiffDto, String> {
    let raw = decode_raw_message(&raw_base64)?;
    let (session_name, diffs) = state.session.diff_message(&session_id, &raw)?;
    Ok(SessionDiffDto::new(session_id, session_name, diffs))
}

#[tauri::command]
pub async fn session_apply_to_request(
    state: State<'_, AppState>,
    session_id: String,
    request_data: Value,
) -> Result<SessionApplyResultDto, String> {
    let applied = state.session.apply_to_request(&session_id, &request_data)?;
    Ok(SessionApplyResultDto {
        session_name: applied.session_name,
        applied: applied.applied,
        request: applied.request,
    })
}

#[tauri::command]
pub async fn session_export_yaml(state: State<'_, AppState>) -> Result<String, String> {
    state.session.export_yaml()
}

#[tauri::command]
pub async fn session_import_yaml(
    state: State<'_, AppState>,
    yaml: String,
    scope: SettingsScope,
) -> Result<SessionImportOutcomeDto, String> {
    if yaml.len() > MAX_IMPORT_BYTES {
        return Err(format!(
            "导入文件超过 {} MiB 上限",
            MAX_IMPORT_BYTES / (1024 * 1024)
        ));
    }
    let (sessions, skipped) = crate::session::import_yaml(&yaml)?;
    let paths = crate::commands::settings::scoped_paths(&state, ScopedKind::Session);
    let levels = load_levels(ScopedKind::Session, &paths);
    let base = match scope {
        SettingsScope::User => levels.user,
        SettingsScope::Project => levels.project.or(levels.user),
    };
    let mut config = match base {
        Some(value) => serde_json::from_value::<SessionConfig>(value)
            .map_err(|error| format!("读取现有会话配置失败: {error}"))?,
        None => SessionConfig::default(),
    };
    let mut imported = 0usize;
    let mut active_taken = config
        .sessions
        .iter()
        .any(|session| session.active && session.enabled);
    for mut session in sessions {
        if session.active && !session.enabled {
            session.active = false;
        }
        if session.active {
            if active_taken {
                session.active = false;
            } else {
                active_taken = true;
            }
        }
        config.sessions.push(session);
        imported += 1;
    }
    config.normalize();
    config.validate()?;
    let value =
        serde_json::to_value(&config).map_err(|error| format!("序列化会话配置失败: {error}"))?;
    let dirty = state.project.dirty_tracker();
    save_level(ScopedKind::Session, scope, &paths, value, Some(&dirty))?;
    if let Some(warning) = reload_kind(&state, ScopedKind::Session) {
        tracing::warn!(%warning, "会话配置已导入但运行期快照刷新失败");
    }
    Ok(SessionImportOutcomeDto {
        imported,
        skipped,
        config: crate::commands::settings::scoped_dto(&state, ScopedKind::Session),
    })
}

#[tauri::command]
pub async fn session_export_tab_yaml(
    state: State<'_, AppState>,
    tab: String,
) -> Result<String, String> {
    state.session.export_tab_yaml(parse_tab(&tab)?)
}

#[tauri::command]
pub async fn session_import_tab_yaml(
    state: State<'_, AppState>,
    tab: String,
    yaml: String,
    scope: SettingsScope,
) -> Result<SessionTabImportOutcomeDto, String> {
    let tab = parse_tab(&tab)?;
    if yaml.len() > MAX_IMPORT_BYTES {
        return Err(format!(
            "导入文件超过 {} MiB 上限",
            MAX_IMPORT_BYTES / (1024 * 1024)
        ));
    }
    let paths = crate::commands::settings::scoped_paths(&state, ScopedKind::Session);
    let levels = load_levels(ScopedKind::Session, &paths);
    let base = match scope {
        SettingsScope::User => levels.user,
        SettingsScope::Project => levels.project.or(levels.user),
    };
    let base = match base {
        Some(value) => serde_json::from_value::<SessionConfig>(value)
            .map_err(|error| format!("读取现有会话配置失败: {error}"))?,
        None => SessionConfig::default(),
    };
    let outcome = crate::session::import_tab(&yaml, tab, &base)?;
    let mut config = outcome.config;
    config.normalize();
    config.validate()?;
    let value =
        serde_json::to_value(&config).map_err(|error| format!("序列化会话配置失败: {error}"))?;
    let dirty = state.project.dirty_tracker();
    save_level(ScopedKind::Session, scope, &paths, value, Some(&dirty))?;
    if let Some(warning) = reload_kind(&state, ScopedKind::Session) {
        tracing::warn!(%warning, "会话配置已导入但运行期快照刷新失败");
    }
    Ok(SessionTabImportOutcomeDto {
        imported: outcome.imported,
        skipped: outcome.skipped,
        imported_field_defs: outcome.imported_field_defs,
    })
}

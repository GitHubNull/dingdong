use tauri::State;

use crate::db::queries::LogQuery;
use crate::dto::{
    LogEntryDto, LogPageDto, LogQueryInput, LogRecordingStatusDto, LogSettingsDto, LogSettingsInput,
};
use crate::logging::{format_log_time, LogSettings};
use crate::state::AppState;

fn settings_dto(settings: &LogSettings) -> LogSettingsDto {
    LogSettingsDto {
        file_enabled: settings.file_enabled,
        file_dir: settings.file_dir.clone(),
        file_prefix: settings.file_prefix.clone(),
        file_date_format: settings.file_date_format.clone(),
        file_rotation: settings.file_rotation.as_str().to_string(),
        time_format: settings.time_format.clone(),
        db_limit: settings.db_limit,
    }
}

#[tauri::command]
pub async fn get_log_settings(state: State<'_, AppState>) -> Result<LogSettingsDto, String> {
    let settings = state.logging.store_snapshot();
    Ok(settings_dto(&settings))
}

#[tauri::command]
pub async fn save_log_settings(
    state: State<'_, AppState>,
    input: LogSettingsInput,
) -> Result<LogSettingsDto, String> {
    let settings = state.logging.apply_settings(input)?;
    Ok(settings_dto(&settings))
}

#[tauri::command]
pub async fn set_log_recording(
    state: State<'_, AppState>,
    recording: bool,
    duration_minutes: Option<i64>,
) -> Result<LogRecordingStatusDto, String> {
    state.logging.set_recording(recording, duration_minutes)?;
    Ok(state.logging.status().await)
}

#[tauri::command]
pub async fn get_log_recording_status(
    state: State<'_, AppState>,
) -> Result<LogRecordingStatusDto, String> {
    Ok(state.logging.status().await)
}

#[tauri::command]
pub async fn get_logs(
    state: State<'_, AppState>,
    input: LogQueryInput,
) -> Result<LogPageDto, String> {
    let settings = state.logging.store_snapshot();
    let limit = input.limit.unwrap_or(500);
    if limit <= 0 || limit > 10_000 {
        return Err("limit 必须在 1-10000 之间".to_string());
    }
    let levels = input
        .levels
        .unwrap_or_default()
        .into_iter()
        .map(|level| level.trim().to_uppercase())
        .filter(|level| !level.is_empty())
        .collect();
    let query = LogQuery {
        after_id: input.after_id,
        limit,
        levels,
        from_ms: input.from_ms,
        to_ms: input.to_ms,
        search: input.query,
        case_sensitive: input.case_sensitive.unwrap_or(false),
        use_regex: input.use_regex.unwrap_or(false),
    };
    let page = state.db.query_logs(query).await?;
    let logs = page
        .logs
        .into_iter()
        .map(|row| LogEntryDto {
            id: row.id,
            ts_ms: row.ts_ms,
            time: format_log_time(row.ts_ms, &settings.time_format),
            level: row.level,
            target: row.target,
            message: row.message,
        })
        .collect();
    Ok(LogPageDto {
        logs,
        last_id: page.last_id,
        has_more: page.has_more,
        truncated: page.truncated,
    })
}

#[tauri::command]
pub async fn clear_logs(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    state.db.clear_logs().await?;
    Ok(serde_json::json!({ "cleared": true }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_dto_maps_rotation_to_string() {
        let dto = settings_dto(&LogSettings::default());
        assert_eq!(dto.file_rotation, "daily");
        assert!(!dto.file_enabled);
        assert_eq!(dto.db_limit, 640_000);
    }
}

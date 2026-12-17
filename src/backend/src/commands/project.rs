use std::path::{Path, PathBuf};

use chrono::Local;
use serde_json::Value;
use tauri::State;

use crate::dto::{
    CreateProjectInput, ProjectFilePeekDto, ProjectInfoDto, ProjectSettingsDto,
    ProjectSettingsInput, RecentProjectDto, SaveProjectAsInput,
};
use crate::intercept::InterceptConfigStore;
use crate::mock::MockStore;
use crate::project::bootstrap;
use crate::project::layout::{default_temp_dir, ensure_private_dir, temp_project_file_name};
use crate::project::lock::ProjectFileLock;
use crate::project::manager::ProjectSnapshot;
use crate::project::peek::peek_project_file as peek_file_metadata;
use crate::project::save::manifest_from_work_dir;
use crate::session::SessionStore;
use crate::state::AppState;
use crate::utils::config_io::write_yaml_atomic;

#[tauri::command]
pub fn get_project_info(state: State<'_, AppState>) -> ProjectInfoDto {
    info_dto(state.project.snapshot())
}

#[tauri::command]
pub fn get_project_settings(state: State<'_, AppState>) -> ProjectSettingsDto {
    settings_dto(&state)
}

#[tauri::command]
pub fn save_project_settings(
    state: State<'_, AppState>,
    input: ProjectSettingsInput,
) -> Result<ProjectSettingsDto, String> {
    let store = state.project.settings_store();
    let mut settings = store.snapshot();
    if let Some(dir) = input.temporary_project_dir {
        settings.temporary_project_dir = dir.trim().to_string();
        if !settings.temporary_project_dir.is_empty() {
            ensure_private_dir(&PathBuf::from(&settings.temporary_project_dir))?;
        }
    }
    if let Some(template) = input.temporary_project_name_template {
        settings.temporary_project_name_template = template.trim().to_string();
    }
    if let Some(enabled) = input.backup_enabled {
        settings.backup_enabled = enabled;
    }
    if let Some(seconds) = input.backup_interval_seconds {
        settings.backup_interval_seconds = seconds;
    }
    if let Some(limit) = input.recent_projects_display_limit {
        settings.recent_projects_display_limit = limit;
    }
    store.replace(settings)?;
    Ok(settings_dto(&state))
}

#[tauri::command]
pub fn clear_recent_projects(state: State<'_, AppState>) -> Result<ProjectSettingsDto, String> {
    state.project.settings_store().clear_recent()?;
    Ok(settings_dto(&state))
}

#[tauri::command]
pub fn preview_temp_project_name(template: String) -> Result<String, String> {
    temp_project_file_name(&template, Local::now())
}

#[tauri::command]
pub fn peek_project_file(path: String) -> ProjectFilePeekDto {
    peek_file_metadata(Path::new(&path))
}

#[tauri::command]
pub async fn open_project(
    state: State<'_, AppState>,
    path: String,
) -> Result<ProjectInfoDto, String> {
    let target = PathBuf::from(path);
    if target == state.project.path() {
        return Err("该工程已经是当前工程".to_string());
    }
    let work_root = state
        .project
        .work_dir()
        .parent()
        .map(PathBuf::from)
        .ok_or_else(|| "工程工作目录无效".to_string())?;
    state.project.emit_progress("open", "prepare", 5);
    let prepared =
        crate::project::open::prepare_open_with_progress(&target, &work_root, &|percent| {
            state
                .project
                .emit_progress("open", "extract", 10 + (percent as u16 * 30 / 100) as u8)
        })?;
    let lock = match ProjectFileLock::acquire(&target) {
        Ok(lock) => lock,
        Err(error) => {
            let _ = std::fs::remove_dir_all(&prepared.work_dir);
            return Err(error);
        }
    };
    let resume_proxy = state.proxy.status().await.running;
    let resume_intercept = state.intercept.is_enabled();
    state.project.emit_progress("open", "stopServices", 45);
    let _ = state.proxy.stop().await;
    state.intercept.set_enabled(false);
    state.intruder.stop_all();
    state.project.emit_progress("open", "saveCurrent", 48);
    if state.project.has_unsaved() {
        if let Err(error) = state.project.save_current_with_operation("open").await {
            restore_services(&state, resume_proxy, resume_intercept).await;
            drop(lock);
            let _ = std::fs::remove_dir_all(&prepared.work_dir);
            return Err(error);
        }
    }
    state.project.emit_progress("open", "switchDatabase", 68);
    if let Err(error) = state
        .project
        .switch_to(
            prepared.work_dir.clone(),
            target,
            prepared.manifest,
            lock,
            None,
        )
        .await
    {
        restore_services(&state, resume_proxy, resume_intercept).await;
        let _ = std::fs::remove_dir_all(&prepared.work_dir);
        return Err(error);
    }
    state.project.emit_progress("open", "switchConfig", 84);
    if let Some(warning) = switch_project_configs(&state, &prepared.work_dir) {
        state.project.add_warning(warning);
    }
    state.authz.on_project_switched().await;
    state.project.emit_progress("open", "resumeServices", 94);
    resume_services(&state, resume_proxy, resume_intercept).await;
    state.project.emit_progress("open", "done", 100);
    Ok(info_dto(state.project.snapshot()))
}

#[tauri::command]
pub async fn create_project(
    state: State<'_, AppState>,
    input: CreateProjectInput,
) -> Result<ProjectInfoDto, String> {
    let target = crate::project::manager::normalize_project_path(PathBuf::from(input.path));
    if target.exists() {
        return Err(format!("目标工程已存在: {}", target.display()));
    }
    state.project.emit_progress("create", "prepare", 5);
    let work_dir = bootstrap::create_project(
        &state.data_root,
        target.clone(),
        input.name,
        input.description,
        input.client,
        input.operator,
    )?;
    let manifest = match manifest_from_work_dir(&work_dir) {
        Ok(manifest) => manifest,
        Err(error) => {
            let _ = std::fs::remove_dir_all(&work_dir);
            return Err(error);
        }
    };
    let lock = match ProjectFileLock::acquire(&target) {
        Ok(lock) => lock,
        Err(error) => {
            let _ = std::fs::remove_dir_all(&work_dir);
            let _ = std::fs::remove_file(&target);
            return Err(error);
        }
    };
    let resume_proxy = state.proxy.status().await.running;
    let resume_intercept = state.intercept.is_enabled();
    state.project.emit_progress("create", "stopServices", 40);
    let _ = state.proxy.stop().await;
    state.intercept.set_enabled(false);
    state.intruder.stop_all();
    state.project.emit_progress("create", "saveCurrent", 48);
    if state.project.has_unsaved() {
        if let Err(error) = state.project.save_current_with_operation("create").await {
            restore_services(&state, resume_proxy, resume_intercept).await;
            drop(lock);
            let _ = std::fs::remove_dir_all(&work_dir);
            let _ = std::fs::remove_file(&target);
            return Err(error);
        }
    }
    state.project.emit_progress("create", "switchDatabase", 68);
    if let Err(error) = state
        .project
        .switch_to(work_dir.clone(), target.clone(), manifest, lock, None)
        .await
    {
        restore_services(&state, resume_proxy, resume_intercept).await;
        let _ = std::fs::remove_dir_all(&work_dir);
        let _ = std::fs::remove_file(&target);
        return Err(error);
    }
    state.project.emit_progress("create", "switchConfig", 84);
    if let Some(warning) = switch_project_configs(&state, &work_dir) {
        state.project.add_warning(warning);
    }
    state.authz.on_project_switched().await;
    state.project.emit_progress("create", "resumeServices", 94);
    resume_services(&state, resume_proxy, resume_intercept).await;
    state.project.emit_progress("create", "done", 100);
    Ok(info_dto(state.project.snapshot()))
}

fn switch_project_configs(state: &AppState, work_dir: &Path) -> Option<String> {
    let config_dir = work_dir.join("config");
    let scope_warning = state
        .scope
        .switch_project(Some(config_dir.join("scope.yaml")));
    let traffic_warning = state
        .traffic
        .switch_project(Some(config_dir.join("traffic.yaml")));
    let intercept_store = InterceptConfigStore::new(
        state.config_dir.join("intercept.yaml"),
        Some(config_dir.join("intercept.yaml")),
        Some(state.project.dirty_tracker()),
    );
    let intercept_warning = state.intercept.switch_project(Some(intercept_store));
    let mock_store = MockStore::new(
        state.config_dir.join("mock.yaml"),
        Some(config_dir.join("mock.yaml")),
        Some(state.project.dirty_tracker()),
    );
    let mock_warning = state.mock.switch_project(Some(mock_store));
    let session_warning = state.session.switch_project(Some(SessionStore::new(
        state.config_dir.join("session.yaml"),
        Some(config_dir.join("session.yaml")),
    )));
    let environment_warning =
        state
            .environment
            .switch_project(Some(crate::environment::EnvironmentStore::new(
                state.config_dir.join("environment.yaml"),
                Some(config_dir.join("environment.yaml")),
            )));
    let proxy_auto_warning = state
        .proxy_auto
        .switch_project(Some(config_dir.join("proxy_auto.yaml")));
    let warnings: Vec<String> = [
        scope_warning,
        traffic_warning,
        intercept_warning,
        mock_warning,
        session_warning,
        environment_warning,
        proxy_auto_warning,
    ]
    .into_iter()
    .flatten()
    .collect();
    (!warnings.is_empty()).then(|| warnings.join("; "))
}

async fn resume_services(state: &AppState, proxy: bool, intercept: bool) {
    if proxy {
        if let Err(error) = state.proxy.start_from_config().await {
            state
                .project
                .add_warning(format!("工程切换后代理恢复失败: {error}"));
        }
    }
    if intercept {
        state.intercept.set_enabled(true);
    }
}

async fn restore_services(state: &AppState, proxy: bool, intercept: bool) {
    if proxy {
        if let Err(error) = state.proxy.start_from_config().await {
            tracing::warn!(%error, "failed to restore proxy after project switch aborted");
        }
    }
    if intercept {
        state.intercept.set_enabled(true);
    }
}

#[tauri::command]
pub async fn save_project(state: State<'_, AppState>) -> Result<ProjectInfoDto, String> {
    state.project.save_current().await?;
    Ok(info_dto(state.project.snapshot()))
}

#[tauri::command]
pub async fn save_project_as(
    state: State<'_, AppState>,
    input: SaveProjectAsInput,
) -> Result<ProjectInfoDto, String> {
    state.project.save_as(PathBuf::from(input.path)).await?;
    Ok(info_dto(state.project.snapshot()))
}

#[tauri::command]
pub fn pin_project_configs(state: State<'_, AppState>) -> Result<ProjectInfoDto, String> {
    let config_dir = state.project.work_dir().join("config");
    ensure_private_dir(&config_dir)?;
    write_yaml_atomic(&config_dir.join("scope.yaml"), &state.scope.snapshot())?;
    write_yaml_atomic(&config_dir.join("traffic.yaml"), &state.traffic.config())?;
    let intercept_store = InterceptConfigStore::new(config_dir.join("intercept.yaml"), None, None);
    intercept_store.save(&state.intercept.config())?;
    MockStore::new(config_dir.join("mock.yaml"), None, None).save(&state.mock.config())?;
    write_yaml_atomic(&config_dir.join("session.yaml"), &*state.session.config())?;
    write_yaml_atomic(
        &config_dir.join("environment.yaml"),
        &*state.environment.config(),
    )?;
    write_yaml_atomic(
        &config_dir.join("proxy_auto.yaml"),
        &state.proxy_auto.config(),
    )?;
    state.project.dirty_tracker().mark();
    Ok(info_dto(state.project.snapshot()))
}

#[tauri::command]
pub fn get_repeater_state(state: State<'_, AppState>) -> Result<Option<Value>, String> {
    state.project.read_repeater_state()
}

#[tauri::command]
pub async fn save_repeater_state(state: State<'_, AppState>, data: Value) -> Result<(), String> {
    let project = state.project.clone();
    tokio::task::spawn_blocking(move || project.write_repeater_state(data))
        .await
        .map_err(|error| error.to_string())?
}

fn info_dto(snapshot: ProjectSnapshot) -> ProjectInfoDto {
    ProjectInfoDto {
        id: snapshot.manifest.project.id,
        name: snapshot.manifest.project.name,
        description: snapshot.manifest.project.description,
        client: snapshot.manifest.project.client,
        operator: snapshot.manifest.project.operator,
        tags: snapshot.manifest.project.tags,
        temporary: snapshot.manifest.project.temporary,
        path: snapshot.path.display().to_string(),
        format_version: snapshot.manifest.format_version,
        schema_version: snapshot.manifest.schema_version,
        app_version: snapshot.manifest.app_version,
        revision: snapshot.manifest.project.revision,
        start_time: snapshot.manifest.project.start_time,
        updated_at: snapshot.manifest.project.updated_at,
        last_opened_at: snapshot.manifest.project.last_opened_at,
        dirty: snapshot.dirty,
        saving: snapshot.saving,
        last_saved_at: snapshot.last_saved_at,
        warning: snapshot.warning,
        config_files: snapshot.config_files,
    }
}

fn settings_dto(state: &State<'_, AppState>) -> ProjectSettingsDto {
    let settings = state.project.settings_snapshot();
    let default_dir = default_temp_dir(&state.home_dir);
    let effective_dir = settings.effective_temp_dir(&state.home_dir);
    let preview_name = temp_project_file_name(settings.effective_template(), Local::now())
        .unwrap_or_else(|_| "invalid-template.ddproj".to_string());
    ProjectSettingsDto {
        temporary_project_dir: settings.temporary_project_dir,
        default_temporary_project_dir: default_dir.display().to_string(),
        effective_temporary_project_dir: effective_dir.display().to_string(),
        temporary_project_name_template: settings.temporary_project_name_template,
        preview_name,
        autosave_interval_seconds: settings.autosave_interval_seconds,
        backup_enabled: settings.backup_enabled,
        backup_interval_seconds: settings.backup_interval_seconds,
        recent_projects: settings
            .recent_projects
            .into_iter()
            .map(|recent| RecentProjectDto {
                path: recent.path,
                name: recent.name,
                temporary: recent.temporary,
                last_opened_at: recent.last_opened_at,
            })
            .collect(),
        recent_projects_display_limit: settings.recent_projects_display_limit,
    }
}

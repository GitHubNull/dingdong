//! 环境变量命令：YAML 导出/导入与 Go 脚本试算。
//! 配置的增删改走泛型 `save_scoped_settings`（kind=environment）。

use tauri::State;

use crate::dto::{EnvironmentImportOutcomeDto, EnvironmentScriptTestDto};
use crate::environment::{merge_import, parse_yaml, EnvVariable, EnvironmentConfig};
use crate::settings::{load_levels, reload_kind, save_level, ScopedKind, SettingsScope};
use crate::state::AppState;

const MAX_IMPORT_BYTES: usize = 8 * 1024 * 1024;

#[tauri::command]
pub async fn environment_export_yaml(state: State<'_, AppState>) -> Result<String, String> {
    state.environment.export_yaml()
}

#[tauri::command]
pub async fn environment_import_yaml(
    state: State<'_, AppState>,
    yaml: String,
    scope: SettingsScope,
    target_environment_id: Option<String>,
) -> Result<EnvironmentImportOutcomeDto, String> {
    if yaml.len() > MAX_IMPORT_BYTES {
        return Err(format!(
            "导入文件超过 {} MiB 上限",
            MAX_IMPORT_BYTES / (1024 * 1024)
        ));
    }
    let imported = parse_yaml(&yaml)?;
    let paths = crate::commands::settings::scoped_paths(&state, ScopedKind::Environment);
    let levels = load_levels(ScopedKind::Environment, &paths);
    let base = match scope {
        SettingsScope::User => levels.user,
        SettingsScope::Project => levels.project.or(levels.user),
    };
    let mut config = match base {
        Some(value) => serde_json::from_value::<EnvironmentConfig>(value)
            .map_err(|error| format!("读取现有环境变量配置失败: {error}"))?,
        None => EnvironmentConfig::default(),
    };
    let outcome = merge_import(&mut config, imported, target_environment_id.as_deref())?;
    config.normalize();
    config.validate()?;
    let value = serde_json::to_value(&config)
        .map_err(|error| format!("序列化环境变量配置失败: {error}"))?;
    let dirty = state.project.dirty_tracker();
    save_level(ScopedKind::Environment, scope, &paths, value, Some(&dirty))?;
    if let Some(warning) = reload_kind(&state, ScopedKind::Environment) {
        tracing::warn!(%warning, "环境变量配置已导入但运行期快照刷新失败");
    }
    Ok(EnvironmentImportOutcomeDto {
        imported_args: outcome.imported_args,
        skipped_args: outcome.skipped_args,
        imported_environments: outcome.imported_environments,
        skipped_environments: outcome.skipped_environments,
        config: crate::commands::settings::scoped_dto(&state, ScopedKind::Environment),
    })
}

#[tauri::command]
pub async fn environment_test_script(
    state: State<'_, AppState>,
    source: String,
    variable: EnvVariable,
) -> Result<EnvironmentScriptTestDto, String> {
    let output = state.environment.test_script(&source, &variable).await?;
    Ok(EnvironmentScriptTestDto {
        value: output.value,
        stderr: output.stderr,
        duration_ms: output.duration_ms,
    })
}

//! 导入失败的逆序回滚：记录已应用段落的原值，按相反顺序恢复。

use std::path::Path;

use serde_json::Value;

use crate::logging::LogSettings;
use crate::network::apply::apply_network_save;
use crate::network::settings::NetworkSettings;
use crate::project::settings::ProjectUserSettings;
use crate::proxy::ListenerInput;
use crate::settings::scoped::{self, ScopedKind, ScopedPaths, SettingsScope};
use crate::settings::shortcuts::ShortcutsData;
use crate::settings::ui::UiSettings;
use crate::state::AppState;

use super::reload_kind;

pub(super) enum Undo {
    Proxy(Vec<ListenerInput>),
    Network(Box<NetworkSettings>),
    Logging(LogSettings),
    Projects(ProjectUserSettings),
    Ui(UiSettings),
    Shortcuts(ShortcutsData),
    PluginConfig {
        id: String,
        previous: Value,
    },
    Level {
        kind: ScopedKind,
        scope: SettingsScope,
        previous: Option<Value>,
    },
}

pub(super) async fn abort<E>(
    state: &AppState,
    user_dir: &Path,
    project_dir: &Path,
    undo: &mut Vec<Undo>,
    emit: &E,
    label: &str,
    error: String,
) -> String
where
    E: Fn(&'static str, Value),
{
    let errors = rollback(state, user_dir, project_dir, undo, emit).await;
    if errors.is_empty() {
        format!("应用{label}失败: {error}")
    } else {
        format!("应用{label}失败: {error}；回滚异常: {}", errors.join("; "))
    }
}

async fn rollback<E>(
    state: &AppState,
    user_dir: &Path,
    project_dir: &Path,
    undo: &mut Vec<Undo>,
    emit: &E,
) -> Vec<String>
where
    E: Fn(&'static str, Value),
{
    let mut errors = Vec::new();
    let mut reloaded: Vec<ScopedKind> = Vec::new();
    for item in undo.drain(..).rev() {
        let result = match item {
            Undo::Proxy(inputs) => state.proxy.save_listeners(inputs).await.map(|_| ()),
            Undo::Network(previous) => {
                let current = state.network.store().snapshot();
                let persist_value = (*previous).clone();
                apply_network_save(
                    &state.network,
                    &state.proxy,
                    &state.replay,
                    "all",
                    current,
                    *previous,
                    move || state.network.store().replace_all(persist_value.clone()),
                    emit,
                )
                .await
                .map(|_| ())
            }
            Undo::Logging(settings) => state.logging.replace_settings(&settings).map(|_| ()),
            Undo::Projects(settings) => state.project.settings_store().replace(settings),
            Undo::Ui(settings) => state.ui_settings.replace(settings).map(|_| ()),
            Undo::Shortcuts(data) => state.shortcuts.replace(data).map(|_| ()),
            Undo::PluginConfig { id, previous } => state.plugins.set_config(&id, &previous).await,
            Undo::Level {
                kind,
                scope,
                previous,
            } => {
                let paths = ScopedPaths::new(user_dir, project_dir, kind);
                let restored = match previous {
                    Some(value) => scoped::save_level(kind, scope, &paths, value, None).map(|_| ()),
                    None => scoped::clear_level(kind, scope, &paths).map(|_| ()),
                };
                if !reloaded.contains(&kind) {
                    reloaded.push(kind);
                }
                restored
            }
        };
        if let Err(error) = result {
            errors.push(error);
        }
    }
    for kind in reloaded {
        if let Some(warning) = reload_kind(state, kind) {
            errors.push(warning);
        }
    }
    errors
}

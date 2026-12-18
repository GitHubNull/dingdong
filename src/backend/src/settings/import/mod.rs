//! 设置包导入：预校验全部段落（零改动）→ 逐段应用并记录撤销信息 →
//! 任一失败逆序回滚；工程级写入标记工程 dirty，成功后刷新五类分层配置运行期快照。

use serde_json::Value;

use crate::network::apply::apply_network_save;
use crate::proxy::ListenerInput;
use crate::settings::bundle::{self, PluginConfigEntry, SettingsBundle, UserBundle};
use crate::settings::scoped::{self, ScopedKind, ScopedPaths, SettingsScope};
use crate::state::AppState;

mod undo;
use undo::{abort, Undo};

pub const KINDS: [ScopedKind; 5] = [
    ScopedKind::Scope,
    ScopedKind::Intercept,
    ScopedKind::Traffic,
    ScopedKind::Mock,
    ScopedKind::ProxyAuto,
];

pub struct ImportOutcome {
    pub applied: Vec<String>,
    pub warnings: Vec<String>,
}

pub fn reload_kind(state: &AppState, kind: ScopedKind) -> Option<String> {
    match kind {
        ScopedKind::Scope => state.scope.reload(),
        ScopedKind::Intercept => state.intercept.reload(),
        ScopedKind::Traffic => state.traffic.reload(),
        ScopedKind::Mock => state.mock.reload(),
        ScopedKind::ProxyAuto => state.proxy_auto.reload(),
        ScopedKind::Session => state.session.reload(),
        ScopedKind::Environment => state.environment.reload(),
        ScopedKind::Pipeline => state.pipeline.reload(),
    }
}

fn kind_key(kind: ScopedKind) -> &'static str {
    match kind {
        ScopedKind::Scope => "scope",
        ScopedKind::Intercept => "intercept",
        ScopedKind::Traffic => "traffic",
        ScopedKind::Mock => "mock",
        ScopedKind::ProxyAuto => "proxyAuto",
        ScopedKind::Session => "session",
        ScopedKind::Environment => "environment",
        ScopedKind::Pipeline => "pipeline",
    }
}

fn listener_inputs(config: &crate::proxy::config::ProxyConfig) -> Vec<ListenerInput> {
    config
        .listeners
        .iter()
        .map(|listener| ListenerInput {
            host: listener.host.to_string(),
            port: u32::from(listener.port),
        })
        .collect()
}

fn resolve_plugin(state: &AppState, entry: &PluginConfigEntry) -> Option<String> {
    let plugins = state.plugins.list_info();
    if let Some(info) = plugins.iter().find(|info| info.id == entry.id) {
        return Some(info.id.clone());
    }
    plugins
        .iter()
        .find(|info| info.name == entry.name)
        .map(|info| info.id.clone())
}

pub async fn apply_bundle<E>(
    state: &AppState,
    bundle: SettingsBundle,
    emit: E,
) -> Result<ImportOutcome, String>
where
    E: Fn(&'static str, Value),
{
    let user = bundle.user.unwrap_or_default();
    let project = bundle.project.unwrap_or_default();
    let user_dir = state.config_dir.clone();
    let project_dir = state.project.work_dir().join("config");

    // ---- 预校验：任何一段失败都在写入前整体拒绝 ----
    let mut user_scoped: Vec<(ScopedKind, Value)> = Vec::new();
    for kind in KINDS {
        if let Some(value) = user.scoped(kind) {
            user_scoped.push((kind, bundle::decode_scoped(kind, value.clone())?));
        }
    }
    let mut project_scoped: Vec<(ScopedKind, Value)> = Vec::new();
    for kind in KINDS {
        if let Some(value) = project.scoped(kind) {
            project_scoped.push((kind, bundle::decode_scoped(kind, value.clone())?));
        }
    }
    let UserBundle {
        proxy,
        network,
        logging,
        projects,
        ui,
        shortcuts,
        plugin_configs,
        ..
    } = user;

    let proxy_inputs = proxy.as_ref().map(bundle::validate_proxy).transpose()?;
    let network_candidate = match network {
        Some(settings) => {
            let settings = bundle::decode_network(settings)?;
            crate::network::validate::ensure_client_cert_files_exist(&settings.tls)?;
            state.network.build_runtime(&settings)?;
            Some(settings)
        }
        None => None,
    };
    let logging_candidate = logging.map(bundle::decode_logging).transpose()?;
    let projects_candidate = match projects {
        Some(prefs) => {
            let merged =
                bundle::merge_preferences(&state.project.settings_store().snapshot(), &prefs);
            merged.validate()?;
            Some(merged)
        }
        None => None,
    };
    let ui_candidate = ui.map(bundle::decode_ui).transpose()?;
    let shortcuts_candidate = shortcuts.map(bundle::decode_shortcuts).transpose()?;

    let mut warnings = Vec::new();
    let mut plugin_targets: Vec<(String, Value, Value)> = Vec::new();
    for entry in &plugin_configs {
        match resolve_plugin(state, entry) {
            Some(id) => {
                let previous = state.plugins.get_config(&id).unwrap_or(Value::Null);
                plugin_targets.push((id, entry.config.clone(), previous));
            }
            None => warnings.push(format!(
                "未找到插件 {}（{}），已跳过其配置",
                entry.name, entry.id
            )),
        }
    }

    // ---- 应用：每段成功后记录撤销信息，失败时逆序回滚 ----
    let mut applied: Vec<String> = Vec::new();
    let mut undo: Vec<Undo> = Vec::new();

    if let Some(inputs) = proxy_inputs {
        let previous = listener_inputs(&state.proxy.config());
        if let Err(error) = state.proxy.save_listeners(inputs).await {
            let message = abort(
                state,
                &user_dir,
                &project_dir,
                &mut undo,
                &emit,
                "代理监听",
                error,
            )
            .await;
            return Err(message);
        }
        undo.push(Undo::Proxy(previous));
        applied.push("proxy".to_string());
    }

    if let Some(candidate) = network_candidate {
        let previous = state.network.store().snapshot();
        let persist_value = candidate.clone();
        let result = apply_network_save(
            &state.network,
            &state.proxy,
            &state.replay,
            "all",
            previous.clone(),
            candidate,
            move || state.network.store().replace_all(persist_value.clone()),
            &emit,
        )
        .await;
        if let Err(error) = result {
            let message = abort(
                state,
                &user_dir,
                &project_dir,
                &mut undo,
                &emit,
                "网络设置",
                error,
            )
            .await;
            return Err(message);
        }
        undo.push(Undo::Network(Box::new(previous)));
        applied.push("network".to_string());
    }

    if let Some(settings) = logging_candidate {
        let previous = state.logging.store_snapshot();
        if let Err(error) = state.logging.replace_settings(&settings).map(|_| ()) {
            let message = abort(
                state,
                &user_dir,
                &project_dir,
                &mut undo,
                &emit,
                "日志设置",
                error,
            )
            .await;
            return Err(message);
        }
        undo.push(Undo::Logging(previous));
        applied.push("logging".to_string());
    }

    if let Some(settings) = projects_candidate {
        let store = state.project.settings_store();
        let previous = store.snapshot();
        if let Err(error) = store.replace(settings) {
            let message = abort(
                state,
                &user_dir,
                &project_dir,
                &mut undo,
                &emit,
                "工程偏好",
                error,
            )
            .await;
            return Err(message);
        }
        undo.push(Undo::Projects(previous));
        applied.push("projects".to_string());
    }

    if let Some(settings) = ui_candidate {
        let previous = state.ui_settings.snapshot();
        if let Err(error) = state.ui_settings.replace(settings).map(|_| ()) {
            let message = abort(
                state,
                &user_dir,
                &project_dir,
                &mut undo,
                &emit,
                "界面设置",
                error,
            )
            .await;
            return Err(message);
        }
        undo.push(Undo::Ui(previous));
        applied.push("ui".to_string());
    }

    if let Some(data) = shortcuts_candidate {
        let previous = state.shortcuts.snapshot();
        if let Err(error) = state.shortcuts.replace(data).map(|_| ()) {
            let message = abort(
                state,
                &user_dir,
                &project_dir,
                &mut undo,
                &emit,
                "快捷键",
                error,
            )
            .await;
            return Err(message);
        }
        undo.push(Undo::Shortcuts(previous));
        applied.push("shortcuts".to_string());
    }

    if !plugin_targets.is_empty() {
        for (id, config, previous) in plugin_targets {
            if let Err(error) = state.plugins.set_config(&id, &config).await {
                let label = format!("插件 {id} 配置");
                let message = abort(
                    state,
                    &user_dir,
                    &project_dir,
                    &mut undo,
                    &emit,
                    &label,
                    error,
                )
                .await;
                return Err(message);
            }
            undo.push(Undo::PluginConfig { id, previous });
        }
        applied.push("plugins".to_string());
    }

    let dirty = state.project.dirty_tracker();
    let mut touched: Vec<ScopedKind> = Vec::new();
    for (kind, value) in user_scoped {
        let paths = ScopedPaths::new(&user_dir, &project_dir, kind);
        let previous = scoped::load_levels(kind, &paths).user;
        if let Err(error) = scoped::save_level(kind, SettingsScope::User, &paths, value, None) {
            let message = abort(
                state,
                &user_dir,
                &project_dir,
                &mut undo,
                &emit,
                kind.label(),
                error,
            )
            .await;
            return Err(message);
        }
        undo.push(Undo::Level {
            kind,
            scope: SettingsScope::User,
            previous,
        });
        if !touched.contains(&kind) {
            touched.push(kind);
        }
    }
    for (kind, value) in project_scoped {
        let paths = ScopedPaths::new(&user_dir, &project_dir, kind);
        let previous = scoped::load_levels(kind, &paths).project;
        if let Err(error) =
            scoped::save_level(kind, SettingsScope::Project, &paths, value, Some(&dirty))
        {
            let message = abort(
                state,
                &user_dir,
                &project_dir,
                &mut undo,
                &emit,
                kind.label(),
                error,
            )
            .await;
            return Err(message);
        }
        undo.push(Undo::Level {
            kind,
            scope: SettingsScope::Project,
            previous,
        });
        if !touched.contains(&kind) {
            touched.push(kind);
        }
    }
    for kind in &touched {
        if let Some(warning) = reload_kind(state, *kind) {
            warnings.push(warning);
        }
        applied.push(kind_key(*kind).to_string());
    }

    Ok(ImportOutcome { applied, warnings })
}

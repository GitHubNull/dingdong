//! 工程切换时的分层配置刷新与服务恢复（保持 project.rs 体量）。

use std::path::Path;

use crate::intercept::InterceptConfigStore;
use crate::mock::MockStore;
use crate::session::SessionStore;
use crate::state::AppState;

pub(super) fn switch_project_configs(state: &AppState, work_dir: &Path) -> Option<String> {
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
    let pipeline_warning =
        state
            .pipeline
            .switch_project(Some(crate::pipeline::PipelineStore::new(
                state.config_dir.join("pipeline.yaml"),
                Some(config_dir.join("pipeline.yaml")),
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
        pipeline_warning,
        proxy_auto_warning,
    ]
    .into_iter()
    .flatten()
    .collect();
    (!warnings.is_empty()).then(|| warnings.join("; "))
}

pub(super) async fn resume_services(state: &AppState, proxy: bool, intercept: bool) {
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

pub(super) async fn restore_services(state: &AppState, proxy: bool, intercept: bool) {
    if proxy {
        if let Err(error) = state.proxy.start_from_config().await {
            tracing::warn!(%error, "failed to restore proxy after project switch aborted");
        }
    }
    if intercept {
        state.intercept.set_enabled(true);
    }
}

use std::path::PathBuf;
use std::sync::Arc;

use tauri::{AppHandle, Manager};

use crate::authz::AuthzService;
use crate::cert::CertManager;
use crate::db::{Db, StorageLayout};
use crate::environment::{EnvironmentService, EnvironmentStore};
use crate::events;
use crate::filter::FilterService;
use crate::filter_script::{GoScriptRunner, ScriptLibraryStore};
use crate::hammer::HammerService;
use crate::intercept::{InterceptConfigStore, InterceptState};
use crate::intruder::IntruderRunner;
use crate::logging::{LogConfigStore, LogService};
use crate::mobile::MobileService;
use crate::mock::{MockService, MockStore};
use crate::network::{NetworkConfigStore, NetworkState};
use crate::pipeline::{PipelineService, PipelineStore};
use crate::plugin::PluginRuntime;
use crate::project::bootstrap;
use crate::project::manager::ProjectService;
use crate::project::settings::ProjectSettingsStore;
use crate::proxy::{ProxyConfigStore, ProxyManager};
use crate::proxy_auto::ProxyAutoState;
use crate::replay::ReplayService;
use crate::scope::{ScopeEvaluator, ScopeStore};
use crate::session::SessionService;
use crate::settings::{CliSettingsStore, ShortcutsStore, UiSettingsStore};
use crate::traffic::TrafficService;
use crate::web_debug::CliRuntime;

pub struct AppState {
    pub db: Db,
    pub cert: Arc<CertManager>,
    pub proxy: ProxyManager,
    pub intercept: Arc<InterceptState>,
    pub replay: Arc<ReplayService>,
    pub intruder: Arc<IntruderRunner>,
    pub hammer: Arc<HammerService>,
    pub authz: Arc<AuthzService>,
    pub scope: Arc<ScopeStore>,
    pub session: Arc<SessionService>,
    pub environment: Arc<EnvironmentService>,
    pub pipeline: Arc<PipelineService>,
    pub filter: Arc<FilterService>,
    pub scripts: Arc<ScriptLibraryStore>,
    pub plugins: Arc<PluginRuntime>,
    pub scope_evaluator: Arc<ScopeEvaluator>,
    pub logging: Arc<LogService>,
    pub traffic: Arc<TrafficService>,
    pub network: Arc<NetworkState>,
    pub mock: Arc<MockService>,
    pub proxy_auto: Arc<ProxyAutoState>,
    pub ui_settings: Arc<UiSettingsStore>,
    pub shortcuts: Arc<ShortcutsStore>,
    pub cli_settings: Arc<CliSettingsStore>,
    pub cli_runtime: Arc<CliRuntime>,
    pub mobile: MobileService,
    pub project: Arc<ProjectService>,
    pub data_root: PathBuf,
    pub config_dir: PathBuf,
    pub home_dir: PathBuf,
}

impl AppState {
    pub fn initialize(app: &AppHandle) -> Result<Self, String> {
        let app_data_dir = app
            .path()
            .app_data_dir()
            .map_err(|error| format!("failed to resolve app data directory: {error}"))?;
        let layout = StorageLayout::resolve(&app_data_dir)?;

        let home = app
            .path()
            .home_dir()
            .unwrap_or_else(|_| layout.root.clone());
        let settings = Arc::new(ProjectSettingsStore::load(
            layout.config_dir.join("projects.yaml"),
        ));
        let bootstrap = bootstrap::bootstrap(&layout.root, &home, &settings)?;
        let project_config_dir = bootstrap.work_dir.join("config");
        let mut warning = bootstrap.warning;
        if let Some(settings_warning) = settings.warning() {
            warning = Some(match warning {
                Some(existing) => format!("{existing}; {settings_warning}"),
                None => settings_warning,
            });
        }

        let db = Db::new(crate::project::save::db_path(&bootstrap.work_dir))?;
        let project = ProjectService::new(
            db.clone(),
            bootstrap.work_dir.clone(),
            bootstrap.project_path,
            bootstrap.manifest,
            Arc::clone(&settings),
            events::app_event_sink(app.clone()),
            warning,
        )?;
        if bootstrap.new_temporary {
            if let Err(error) = project.save_blocking() {
                tracing::warn!(%error, "failed to create initial temporary project file");
                project.add_warning(format!("临时工程文件创建失败，可稍后另存为: {error}"));
            }
        }
        let dirty = project.dirty_tracker();

        let cert = Arc::new(CertManager::load_or_create(&layout.cert_dir)?);
        let plugins = Arc::new(PluginRuntime::new(
            &layout.config_dir,
            events::app_event_sink(app.clone()),
        )?);
        let traffic = Arc::new(TrafficService::load_layered(
            layout.config_dir.join("traffic.yaml"),
            Some(project_config_dir.join("traffic.yaml")),
            Some(Arc::clone(&dirty)),
        ));
        let network = Arc::new(NetworkState::new(
            NetworkConfigStore::load(layout.config_dir.join("network.yaml")),
            events::app_event_sink(app.clone()),
        )?);
        let scope = Arc::new(ScopeStore::load_layered(
            layout.config_dir.join("scope.yaml"),
            Some(project_config_dir.join("scope.yaml")),
            Some(Arc::clone(&dirty)),
        ));
        let intercept_store = InterceptConfigStore::new(
            layout.config_dir.join("intercept.yaml"),
            Some(project_config_dir.join("intercept.yaml")),
            Some(Arc::clone(&dirty)),
        );
        let intercept = Arc::new(InterceptState::new_with_store(
            app.clone(),
            intercept_store,
            Some(Arc::clone(&scope)),
        ));
        let mock = Arc::new(MockService::new(
            Some(MockStore::new(
                layout.config_dir.join("mock.yaml"),
                Some(project_config_dir.join("mock.yaml")),
                Some(Arc::clone(&dirty)),
            )),
            layout.config_dir.join("mock-script-cache"),
        ));
        let proxy_auto = ProxyAutoState::load_layered(
            layout.config_dir.join("proxy_auto.yaml"),
            Some(project_config_dir.join("proxy_auto.yaml")),
            Some(Arc::clone(&dirty)),
        );
        let session = Arc::new(SessionService::load_layered(
            layout.config_dir.join("session.yaml"),
            Some(project_config_dir.join("session.yaml")),
        ));
        let environment = Arc::new(EnvironmentService::new(
            Some(EnvironmentStore::new(
                layout.config_dir.join("environment.yaml"),
                Some(project_config_dir.join("environment.yaml")),
            )),
            layout.config_dir.join("environment-script-cache"),
            Some(Arc::clone(&dirty)),
        ));
        let pipeline = Arc::new(
            PipelineService::new(
                Some(PipelineStore::new(
                    layout.config_dir.join("pipeline.yaml"),
                    Some(project_config_dir.join("pipeline.yaml")),
                )),
                layout.config_dir.join("pipeline-script-cache"),
                Some(Arc::clone(&dirty)),
            )
            .with_emitter(events::app_event_sink(app.clone())),
        );
        let replay = Arc::new(ReplayService::new(
            db.clone(),
            Arc::clone(&plugins),
            Arc::clone(&traffic),
            Arc::clone(&network),
            Arc::clone(&scope),
            Arc::clone(&session),
            Arc::clone(&environment),
            Arc::clone(&pipeline),
            events::app_event_sink(app.clone()),
        ));
        let authz = Arc::new(AuthzService::new(
            db.clone(),
            Arc::clone(&replay),
            Arc::clone(&session),
            Arc::clone(&scope),
            events::app_event_sink(app.clone()),
            layout.config_dir.clone(),
        ));
        // 启动时装载全局 YAML（规则组/去重/API 规则）并刷新自动测试缓存
        {
            let authz_boot = Arc::clone(&authz);
            tauri::async_runtime::spawn(async move {
                authz_boot.on_project_switched().await;
            });
        }
        let proxy = ProxyManager::new(crate::proxy::ProxyManagerDeps {
            db: db.clone(),
            cert: Arc::clone(&cert),
            emit: events::app_event_sink(app.clone()),
            intercept: Arc::clone(&intercept),
            plugins: Arc::clone(&plugins),
            traffic: Arc::clone(&traffic),
            network: Arc::clone(&network),
            scope: Arc::clone(&scope),
            session: Arc::clone(&session),
            environment: Arc::clone(&environment),
            pipeline: Arc::clone(&pipeline),
            mock: Arc::clone(&mock),
            proxy_auto: Arc::clone(&proxy_auto),
            authz: Some(Arc::clone(&authz)),
            config: Arc::new(ProxyConfigStore::load(layout.config_dir.join("proxy.yaml"))),
        });
        let intruder = Arc::new(IntruderRunner::new(
            Arc::clone(&replay),
            Arc::clone(&scope),
            events::app_event_sink(app.clone()),
        ));
        let hammer = HammerService::new(
            layout.config_dir.join("hammer-script-cache"),
            events::app_event_sink(app.clone()),
        );
        let scope_evaluator = Arc::new(ScopeEvaluator::new());
        let mobile = MobileService::new(Arc::clone(&cert), &layout.config_dir);
        let go_runner = Arc::new(GoScriptRunner::new(
            layout.config_dir.join("filter-script-cache"),
        ));
        let filter = Arc::new(FilterService::new(
            db.clone(),
            Arc::clone(&scope),
            Arc::clone(&scope_evaluator),
            go_runner,
        ));
        let scripts = Arc::new(ScriptLibraryStore::new(&layout.config_dir)?);
        let ui_settings = Arc::new(UiSettingsStore::load(layout.config_dir.join("ui.yaml")));
        let shortcuts = Arc::new(ShortcutsStore::load(
            layout.config_dir.join("shortcuts.yaml"),
        ));
        let cli_settings = Arc::new(CliSettingsStore::load(layout.config_dir.join("cli.yaml")));
        let cli_runtime = Arc::new(CliRuntime::new(
            Arc::clone(&cli_settings),
            layout.config_dir.clone(),
        ));
        let log_store = Arc::new(LogConfigStore::load(
            layout.config_dir.join("log-settings.yaml"),
        ));
        let logging = Arc::new(LogService::new(
            db.clone(),
            log_store,
            layout.log_dir.clone(),
            layout.config_dir.join("log-recording.yaml"),
            crate::logging::init(),
        ));

        Ok(Self {
            db,
            cert,
            proxy,
            intercept,
            replay,
            intruder,
            hammer,
            authz,
            scope,
            filter,
            scripts,
            plugins,
            scope_evaluator,
            logging,
            traffic,
            network,
            mock,
            proxy_auto,
            session,
            environment,
            pipeline,
            ui_settings,
            shortcuts,
            cli_settings,
            cli_runtime,
            mobile,
            project,
            data_root: layout.root.clone(),
            config_dir: layout.config_dir.clone(),
            home_dir: home,
        })
    }
}

use std::sync::Arc;

use tauri::{AppHandle, Manager};

use crate::cert::CertManager;
use crate::db::{Db, StorageLayout};
use crate::events;
use crate::filter::FilterService;
use crate::filter_script::{GoScriptRunner, ScriptLibraryStore};
use crate::intercept::InterceptState;
use crate::intruder::IntruderRunner;
use crate::logging::{LogConfigStore, LogService};
use crate::mobile::MobileService;
use crate::network::{NetworkConfigStore, NetworkState};
use crate::plugin::PluginRuntime;
use crate::proxy::{ProxyConfigStore, ProxyManager};
use crate::replay::ReplayService;
use crate::scope::{ScopeEvaluator, ScopeStore};
use crate::traffic::TrafficService;

pub struct AppState {
    pub db: Db,
    pub cert: Arc<CertManager>,
    pub proxy: ProxyManager,
    pub intercept: Arc<InterceptState>,
    pub replay: Arc<ReplayService>,
    pub intruder: Arc<IntruderRunner>,
    pub scope: Arc<ScopeStore>,
    pub filter: Arc<FilterService>,
    pub scripts: Arc<ScriptLibraryStore>,
    pub plugins: Arc<PluginRuntime>,
    pub scope_evaluator: Arc<ScopeEvaluator>,
    pub logging: Arc<LogService>,
    pub traffic: Arc<TrafficService>,
    pub network: Arc<NetworkState>,
    pub mobile: MobileService,
}

impl AppState {
    pub fn initialize(app: &AppHandle) -> Result<Self, String> {
        let app_data_dir = app
            .path()
            .app_data_dir()
            .map_err(|error| format!("failed to resolve app data directory: {error}"))?;
        let layout = StorageLayout::resolve(&app_data_dir)?;
        layout.import_legacy(&app_data_dir)?;

        let db = Db::new(layout.db_path.clone())?;
        let cert = Arc::new(CertManager::load_or_create(&layout.cert_dir)?);
        let intercept = Arc::new(InterceptState::new(app.clone()));
        let plugins = Arc::new(PluginRuntime::new(
            &layout.config_dir,
            events::app_event_sink(app.clone()),
        )?);
        let traffic = Arc::new(TrafficService::load(layout.config_dir.join("traffic.json")));
        let network = Arc::new(NetworkState::new(
            NetworkConfigStore::load(layout.config_dir.join("network.json")),
            events::app_event_sink(app.clone()),
        )?);
        let scope = Arc::new(ScopeStore::load(layout.config_dir.join("scope.json")));
        let proxy = ProxyManager::new(crate::proxy::ProxyManagerDeps {
            db: db.clone(),
            cert: Arc::clone(&cert),
            emit: events::app_event_sink(app.clone()),
            intercept: Arc::clone(&intercept),
            plugins: Arc::clone(&plugins),
            traffic: Arc::clone(&traffic),
            network: Arc::clone(&network),
            scope: Arc::clone(&scope),
            config: Arc::new(ProxyConfigStore::load(layout.config_dir.join("proxy.json"))),
        });
        let replay = Arc::new(ReplayService::new(
            db.clone(),
            Arc::clone(&plugins),
            Arc::clone(&traffic),
            Arc::clone(&network),
            Arc::clone(&scope),
            events::app_event_sink(app.clone()),
        ));
        let intruder = Arc::new(IntruderRunner::new(
            Arc::clone(&replay),
            Arc::clone(&scope),
            events::app_event_sink(app.clone()),
        ));
        let scope_evaluator = Arc::new(ScopeEvaluator::new());
        let mobile = MobileService::new(Arc::clone(&cert));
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
        let log_store = Arc::new(LogConfigStore::load(
            layout.config_dir.join("log-settings.json"),
        ));
        let logging = Arc::new(LogService::new(
            db.clone(),
            log_store,
            layout.log_dir.clone(),
            layout.config_dir.join("log-recording.json"),
            crate::logging::init(),
        ));

        Ok(Self {
            db,
            cert,
            proxy,
            intercept,
            replay,
            intruder,
            scope,
            filter,
            scripts,
            plugins,
            scope_evaluator,
            logging,
            traffic,
            network,
            mobile,
        })
    }
}

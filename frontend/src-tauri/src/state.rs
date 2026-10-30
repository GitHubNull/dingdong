use std::sync::Arc;

use tauri::{AppHandle, Manager};

use crate::cert::CertManager;
use crate::db::{Db, StorageLayout};
use crate::events;
use crate::intercept::InterceptState;
use crate::proxy::{ProxyConfigStore, ProxyManager};
use crate::replay::ReplayService;

pub struct AppState {
    pub db: Db,
    pub cert: Arc<CertManager>,
    pub proxy: ProxyManager,
    pub intercept: Arc<InterceptState>,
    pub replay: Arc<ReplayService>,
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
        let proxy = ProxyManager::new(
            db.clone(),
            Arc::clone(&cert),
            events::app_event_sink(app.clone()),
            Arc::clone(&intercept),
            Arc::new(ProxyConfigStore::load(layout.config_dir.join("proxy.json"))),
        );
        let replay = Arc::new(ReplayService::new(db.clone()));

        Ok(Self {
            db,
            cert,
            proxy,
            intercept,
            replay,
        })
    }
}

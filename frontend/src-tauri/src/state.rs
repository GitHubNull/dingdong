use std::sync::Arc;

use tauri::{AppHandle, Manager};

use crate::cert::CertManager;
use crate::db::{Db, StorageLayout};
use crate::proxy::ProxyManager;

pub struct AppState {
    pub db: Db,
    pub cert: Arc<CertManager>,
    pub proxy: ProxyManager,
}

impl AppState {
    pub fn initialize(app: &AppHandle) -> Result<Self, String> {
        let app_data_dir = app
            .path()
            .app_data_dir()
            .map_err(|error| format!("failed to resolve app data directory: {error}"))?;
        let layout = StorageLayout::resolve(&app_data_dir)?;
        layout.import_legacy()?;

        let db = Db::new(layout.db_path.clone())?;
        let cert = Arc::new(CertManager::load_or_create(&layout.cert_dir)?);
        let proxy = ProxyManager::new(db.clone(), Arc::clone(&cert), app.clone());

        Ok(Self { db, cert, proxy })
    }
}

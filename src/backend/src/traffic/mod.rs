mod config;
mod evaluate;
#[cfg(test)]
#[path = "layering_tests.rs"]
mod layering_tests;
mod store;
#[cfg(test)]
mod tests;

use std::path::PathBuf;
use std::sync::Arc;

use crate::project::manager::ProjectDirty;

pub use config::{TrafficConfig, TRAFFIC_CONFIG_VERSION};
pub use evaluate::{CaptureDecision, CaptureFilterSnapshot, RequestFacts, ResponseFacts};

use evaluate::{request_matches, response_matches};

pub struct TrafficService {
    store: store::TrafficStore,
}

impl TrafficService {
    #[cfg(test)]
    pub fn load(path: impl Into<PathBuf>) -> Self {
        Self {
            store: store::TrafficStore::load(path),
        }
    }

    pub fn load_layered(
        user_path: impl Into<PathBuf>,
        project_path: Option<PathBuf>,
        dirty: Option<Arc<ProjectDirty>>,
    ) -> Self {
        Self {
            store: store::TrafficStore::load_layered(user_path, project_path, dirty),
        }
    }

    pub fn config(&self) -> TrafficConfig {
        self.store.config()
    }

    pub fn switch_project(&self, project_path: Option<PathBuf>) -> Option<String> {
        self.store.switch_project(project_path)
    }

    pub fn reload(&self) -> Option<String> {
        self.store.reload()
    }

    pub fn save_config(&self, config: TrafficConfig) -> Result<TrafficConfig, String> {
        self.store.replace(config.clone())?;
        Ok(self.store.config())
    }

    pub fn set_recording(&self, recording: bool) -> Result<TrafficConfig, String> {
        let mut config = self.store.config();
        config.recording = recording;
        self.store.replace(config)?;
        Ok(self.store.config())
    }

    pub fn evaluate_request(&self, request: &RequestFacts<'_>) -> CaptureDecision {
        let config = self.store.config();
        if !config.recording || !request_matches(&config.filter, request) {
            return CaptureDecision::Discard;
        }
        if config.filter.needs_response() {
            CaptureDecision::Pending(Box::new(CaptureFilterSnapshot {
                filter: config.filter,
                source: request.source.to_string(),
                request_content_type: request.content_type.map(str::to_string),
            }))
        } else {
            CaptureDecision::IncludeNow
        }
    }

    pub fn evaluate_response(
        snapshot: &CaptureFilterSnapshot,
        response: &ResponseFacts<'_>,
    ) -> bool {
        response_matches(snapshot, response)
    }
}

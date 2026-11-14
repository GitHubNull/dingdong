use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};

use super::format::ProjectManifest;

#[derive(Default)]
pub struct ProjectDirty {
    flag: AtomicBool,
}

impl ProjectDirty {
    pub fn mark(&self) {
        self.flag.store(true, Ordering::SeqCst);
    }

    pub(super) fn take(&self) -> bool {
        self.flag.swap(false, Ordering::SeqCst)
    }

    pub(super) fn restore(&self, value: bool) {
        if value {
            self.flag.store(true, Ordering::SeqCst);
        }
    }

    pub(super) fn is_dirty(&self) -> bool {
        self.flag.load(Ordering::SeqCst)
    }
}

#[derive(Clone)]
pub struct ProjectSnapshot {
    pub manifest: ProjectManifest,
    pub path: PathBuf,
    pub dirty: bool,
    pub saving: bool,
    pub last_saved_at: Option<String>,
    pub warning: Option<String>,
    pub config_files: Vec<String>,
}

use std::path::PathBuf;
use std::sync::atomic::Ordering;

use chrono::Local;

use crate::project::format::{format_local, ProjectManifest};
use crate::project::lock::ProjectFileLock;
use crate::project::save::{pack_work_dir_with_progress, SaveProgress};

use super::ProjectService;

impl ProjectService {
    pub(super) fn save_impl(
        &self,
        target: PathBuf,
        mark_permanent: bool,
        switch_current: bool,
        operation: Option<&'static str>,
    ) -> Result<ProjectManifest, String> {
        let _save_guard = self
            .inner
            .save_lock
            .lock()
            .unwrap_or_else(|p| p.into_inner());
        let current = self.path();
        let is_current = target == current;
        let new_lock = if is_current {
            None
        } else {
            Some(ProjectFileLock::acquire(&target)?)
        };
        self.inner.saving.store(true, Ordering::SeqCst);
        self.emit_status(None);
        let dirty_before = self.inner.dirty.take();
        let epoch = self.inner.db.mutation_epoch();
        let manifest = self.manifest();
        let (base, span): (u8, u8) = if matches!(operation, Some("open") | Some("create")) {
            (50, 15)
        } else {
            (0, 100)
        };
        let report = |stage: &'static str, percent: u8| {
            if let Some(operation) = operation {
                let percent = base + (percent as u16 * span as u16 / 100) as u8;
                self.emit_progress(operation, stage, percent);
            }
        };
        let report_ref: SaveProgress<'_> = &report;
        let result = pack_work_dir_with_progress(
            &self.work_dir(),
            &manifest,
            &target,
            mark_permanent,
            Some(report_ref),
        );
        match result {
            Ok(saved) => {
                if switch_current {
                    *self.inner.path.lock().unwrap_or_else(|p| p.into_inner()) = target.clone();
                    if let Some(lock) = new_lock {
                        *self.inner.lock.lock().unwrap_or_else(|p| p.into_inner()) = Some(lock);
                    }
                }
                *self
                    .inner
                    .manifest
                    .lock()
                    .unwrap_or_else(|p| p.into_inner()) = saved.clone();
                self.inner.last_db_epoch.store(epoch, Ordering::SeqCst);
                let saved_at = format_local(Local::now());
                *self
                    .inner
                    .last_saved_at
                    .lock()
                    .unwrap_or_else(|p| p.into_inner()) = Some(saved_at);
                if let Err(error) = self.write_session_now() {
                    tracing::warn!(%error, "failed to update project session after save");
                }
                self.record_recent();
                self.inner.saving.store(false, Ordering::SeqCst);
                if let Some(operation) = operation {
                    self.emit_progress(operation, "done", base + span);
                } else {
                    self.emit_status(None);
                }
                Ok(saved)
            }
            Err(error) => {
                self.inner.dirty.restore(dirty_before);
                self.inner.saving.store(false, Ordering::SeqCst);
                self.emit_status(Some(error.clone()));
                Err(error)
            }
        }
    }
}

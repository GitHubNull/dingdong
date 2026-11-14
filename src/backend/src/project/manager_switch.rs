use std::fs;
use std::path::PathBuf;
use std::sync::atomic::Ordering;

use chrono::Local;

use crate::project::format::ProjectManifest;
use crate::project::layout::{write_session, SessionFile};
use crate::project::lock::ProjectFileLock;
use crate::project::save::file_mtime_ms;

use super::ProjectService;

impl ProjectService {
    pub async fn switch_to(
        &self,
        work_dir: PathBuf,
        project_path: PathBuf,
        mut manifest: ProjectManifest,
        lock: ProjectFileLock,
        warning: Option<String>,
    ) -> Result<ProjectManifest, String> {
        let _operation = self.inner.operation_lock.lock().await;
        if self.inner.switching.swap(true, Ordering::SeqCst) {
            return Err("工程正在切换中".to_string());
        }
        let old_work_dir = self.work_dir();
        let result = async {
            if work_dir == old_work_dir {
                return Err("目标工程工作目录与当前相同".to_string());
            }
            manifest.mark_opened(Local::now());
            manifest.validate()?;
            let last_saved_at = Some(manifest.project.updated_at.clone());
            let session = SessionFile {
                version: 1,
                project_path: project_path.display().to_string(),
                temporary: manifest.project.temporary,
                started_at: manifest.project.start_time.clone(),
                last_saved_at: last_saved_at.clone(),
                last_saved_mtime_ms: file_mtime_ms(&project_path),
            };
            write_session(&work_dir, &session)?;
            self.inner
                .db
                .switch_to(crate::project::save::db_path(&work_dir))
                .await?;

            *self
                .inner
                .work_dir
                .lock()
                .unwrap_or_else(|p| p.into_inner()) = work_dir;
            *self.inner.path.lock().unwrap_or_else(|p| p.into_inner()) = project_path;
            *self
                .inner
                .manifest
                .lock()
                .unwrap_or_else(|p| p.into_inner()) = manifest.clone();
            let old_lock = self
                .inner
                .lock
                .lock()
                .unwrap_or_else(|p| p.into_inner())
                .replace(lock);
            *self
                .inner
                .last_saved_at
                .lock()
                .unwrap_or_else(|p| p.into_inner()) = last_saved_at;
            *self.inner.warning.lock().unwrap_or_else(|p| p.into_inner()) = warning;
            self.inner.dirty.take();
            self.inner
                .last_db_epoch
                .store(self.inner.db.mutation_epoch(), Ordering::SeqCst);
            drop(old_lock);
            if let Err(error) = fs::remove_dir_all(&old_work_dir) {
                tracing::warn!(
                    path = %old_work_dir.display(),
                    %error,
                    "failed to remove previous project work directory"
                );
            }
            self.record_recent();
            Ok(manifest)
        }
        .await;
        self.inner.switching.store(false, Ordering::SeqCst);
        match &result {
            Ok(_) => self.emit_status(None),
            Err(error) => self.emit_status(Some(error.clone())),
        }
        result
    }
}

use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::Local;
use serde_json::{json, Value};

use crate::db::Db;
use crate::events::{EventSink, PROJECT_STATUS_CHANGED};

use super::format::{format_local, ProjectManifest};
use super::layout::{write_session, SessionFile};
use super::lock::ProjectFileLock;
use super::save::file_mtime_ms;
use super::settings::{ProjectSettingsStore, ProjectUserSettings, RecentProject};
use super::state_file::{HighlightsStateFile, RepeaterStateFile};

#[path = "manager_backup.rs"]
mod manager_backup;
#[path = "manager_save.rs"]
mod manager_save;
#[path = "manager_switch.rs"]
mod manager_switch;

pub use super::manager_types::{ProjectDirty, ProjectSnapshot};

struct Inner {
    db: Db,
    work_dir: Mutex<PathBuf>,
    path: Mutex<PathBuf>,
    manifest: Mutex<ProjectManifest>,
    lock: Mutex<Option<ProjectFileLock>>,
    settings: Arc<ProjectSettingsStore>,
    dirty: Arc<ProjectDirty>,
    saving: AtomicBool,
    switching: AtomicBool,
    last_saved_at: Mutex<Option<String>>,
    warning: Mutex<Option<String>>,
    last_db_epoch: AtomicU64,
    save_lock: Mutex<()>,
    operation_lock: tokio::sync::Mutex<()>,
    emit: EventSink,
}

pub struct ProjectService {
    inner: Arc<Inner>,
}

impl ProjectService {
    pub fn new(
        db: Db,
        work_dir: PathBuf,
        project_path: PathBuf,
        mut manifest: ProjectManifest,
        settings: Arc<ProjectSettingsStore>,
        emit: EventSink,
        warning: Option<String>,
    ) -> Result<Arc<Self>, String> {
        let lock = ProjectFileLock::acquire(&project_path)?;
        manifest.mark_opened(Local::now());
        manifest.project.validate()?;
        let dirty = Arc::new(ProjectDirty::default());
        dirty.mark();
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
        let last_db_epoch = db.mutation_epoch();
        let inner = Inner {
            db,
            work_dir: Mutex::new(work_dir),
            path: Mutex::new(project_path),
            manifest: Mutex::new(manifest),
            lock: Mutex::new(Some(lock)),
            settings,
            dirty,
            saving: AtomicBool::new(false),
            switching: AtomicBool::new(false),
            last_saved_at: Mutex::new(last_saved_at),
            warning: Mutex::new(warning),
            last_db_epoch: AtomicU64::new(last_db_epoch),
            save_lock: Mutex::new(()),
            operation_lock: tokio::sync::Mutex::new(()),
            emit,
        };
        let service = Arc::new(Self {
            inner: Arc::new(inner),
        });
        service.record_recent();
        service.emit_status(None);
        Ok(service)
    }

    pub fn work_dir(&self) -> PathBuf {
        self.inner
            .work_dir
            .lock()
            .unwrap_or_else(|p| p.into_inner())
            .clone()
    }

    pub fn path(&self) -> PathBuf {
        self.inner
            .path
            .lock()
            .unwrap_or_else(|p| p.into_inner())
            .clone()
    }

    pub fn manifest(&self) -> ProjectManifest {
        self.inner
            .manifest
            .lock()
            .unwrap_or_else(|p| p.into_inner())
            .clone()
    }

    pub fn settings_snapshot(&self) -> ProjectUserSettings {
        self.inner.settings.snapshot()
    }

    pub fn settings_store(&self) -> Arc<ProjectSettingsStore> {
        Arc::clone(&self.inner.settings)
    }

    pub fn add_warning(&self, warning: String) {
        let mut guard = self.inner.warning.lock().unwrap_or_else(|p| p.into_inner());
        *guard = Some(match guard.take() {
            Some(existing) => format!("{existing}; {warning}"),
            None => warning,
        });
        self.emit_status(None);
    }

    pub fn dirty_tracker(&self) -> Arc<ProjectDirty> {
        Arc::clone(&self.inner.dirty)
    }

    pub fn has_unsaved(&self) -> bool {
        self.inner.dirty.is_dirty()
            || self.inner.db.mutation_epoch() != self.inner.last_db_epoch.load(Ordering::SeqCst)
    }

    pub fn snapshot(&self) -> ProjectSnapshot {
        ProjectSnapshot {
            manifest: self.manifest(),
            path: self.path(),
            dirty: self.has_unsaved(),
            saving: self.inner.saving.load(Ordering::SeqCst),
            last_saved_at: self
                .inner
                .last_saved_at
                .lock()
                .unwrap_or_else(|p| p.into_inner())
                .clone(),
            warning: self
                .inner
                .warning
                .lock()
                .unwrap_or_else(|p| p.into_inner())
                .clone(),
            config_files: self.config_files(),
        }
    }

    pub fn config_files(&self) -> Vec<String> {
        let config_dir = self.work_dir().join("config");
        let Ok(entries) = fs::read_dir(&config_dir) else {
            return Vec::new();
        };
        let mut files: Vec<String> = entries
            .flatten()
            .filter(|entry| entry.path().is_file())
            .filter_map(|entry| entry.file_name().to_str().map(str::to_string))
            .collect();
        files.sort();
        files
    }

    pub fn repeater_state_path(&self) -> PathBuf {
        self.work_dir().join(super::state_file::REPEATER_STATE_FILE)
    }

    pub fn read_repeater_state(&self) -> Result<Option<Value>, String> {
        RepeaterStateFile::read(&self.repeater_state_path())
            .map(|state| state.map(|state| state.data))
    }

    pub fn write_repeater_state(&self, data: Value) -> Result<(), String> {
        RepeaterStateFile::write(&self.repeater_state_path(), data)?;
        self.inner.dirty.mark();
        Ok(())
    }

    pub fn highlights_state_path(&self) -> PathBuf {
        self.work_dir()
            .join(super::state_file::HIGHLIGHTS_STATE_FILE)
    }

    pub fn read_highlights_state(&self) -> Result<Option<Value>, String> {
        HighlightsStateFile::read(&self.highlights_state_path())
            .map(|state| state.map(|state| state.data))
    }

    pub fn write_highlights_state(&self, data: Value) -> Result<(), String> {
        HighlightsStateFile::write(&self.highlights_state_path(), data)?;
        self.inner.dirty.mark();
        Ok(())
    }

    pub async fn save_current(&self) -> Result<ProjectManifest, String> {
        self.save_current_with_operation("save").await
    }

    pub async fn save_current_with_operation(
        &self,
        operation: &'static str,
    ) -> Result<ProjectManifest, String> {
        let _operation = self.inner.operation_lock.lock().await;
        if self.inner.switching.load(Ordering::SeqCst) {
            return Err("工程切换中，暂不能保存".to_string());
        }
        let service = self.clone_arc();
        let target = self.path();
        tokio::task::spawn_blocking(move || {
            service.save_impl(target, false, false, Some(operation))
        })
        .await
        .map_err(|error| error.to_string())?
    }

    pub async fn save_as(&self, target: PathBuf) -> Result<ProjectManifest, String> {
        let _operation = self.inner.operation_lock.lock().await;
        if self.inner.switching.load(Ordering::SeqCst) {
            return Err("工程切换中，暂不能另存为".to_string());
        }
        let service = self.clone_arc();
        let target = normalize_project_path(target);
        tokio::task::spawn_blocking(move || service.save_impl(target, true, true, Some("saveAs")))
            .await
            .map_err(|error| error.to_string())?
    }

    pub fn save_blocking(&self) -> Result<ProjectManifest, String> {
        let target = self.path();
        self.save_impl(target, false, false, None)
    }

    pub fn flush_for_exit(&self) -> Result<(), String> {
        if self.has_unsaved() {
            self.save_blocking()?;
        }
        self.write_session_now()?;
        let _ = fs::remove_dir_all(self.work_dir());
        Ok(())
    }

    /// 干净退出（无未保存变更，工作目录内容与磁盘 .ddproj 一致）时的尽力清理：
    /// 不写盘、不更新 session，仅尝试删除工作目录；失败无害，由启动恢复兜底。
    pub fn discard_work_dir_for_exit(&self) {
        let _ = fs::remove_dir_all(self.work_dir());
    }

    pub async fn autosave_loop(self: Arc<Self>) {
        loop {
            let seconds = self
                .inner
                .settings
                .snapshot()
                .autosave_interval_seconds
                .clamp(5, 600);
            tokio::time::sleep(Duration::from_secs(seconds)).await;
            let _operation = self.inner.operation_lock.lock().await;
            if self.inner.switching.load(Ordering::SeqCst) || !self.has_unsaved() {
                continue;
            }
            let service = Arc::clone(&self);
            let target = service.path();
            if let Err(error) =
                tokio::task::spawn_blocking(move || service.save_impl(target, false, false, None))
                    .await
                    .map_err(|error| error.to_string())
                    .and_then(|result| result)
            {
                tracing::warn!(%error, "project autosave failed");
            }
        }
    }

    fn write_session_now(&self) -> Result<(), String> {
        let manifest = self.manifest();
        let path = self.path();
        let session = SessionFile {
            version: 1,
            project_path: path.display().to_string(),
            temporary: manifest.project.temporary,
            started_at: manifest.project.start_time.clone(),
            last_saved_at: self
                .inner
                .last_saved_at
                .lock()
                .unwrap_or_else(|p| p.into_inner())
                .clone(),
            last_saved_mtime_ms: file_mtime_ms(&path),
        };
        write_session(&self.work_dir(), &session)
    }

    fn record_recent(&self) {
        let manifest = self.manifest();
        let path = self.path();
        let recent = RecentProject {
            path: path.display().to_string(),
            name: manifest.project.name.clone(),
            temporary: manifest.project.temporary,
            last_opened_at: format_local(Local::now()),
        };
        if let Err(error) = self.inner.settings.add_recent(recent) {
            tracing::warn!(%error, "failed to update recent projects");
        }
    }

    pub fn emit_progress(&self, operation: &str, stage: &str, progress: u8) {
        self.emit_payload(None, Some((operation, stage, progress)));
    }

    fn emit_status(&self, error: Option<String>) {
        self.emit_payload(error, None);
    }

    fn emit_payload(&self, error: Option<String>, progress: Option<(&str, &str, u8)>) {
        let manifest = self.manifest();
        let path = self.path();
        let mut payload = json!({
            "dirty": self.has_unsaved(),
            "saving": self.inner.saving.load(Ordering::SeqCst),
            "lastSavedAt": self
                .inner
                .last_saved_at
                .lock()
                .unwrap_or_else(|p| p.into_inner())
                .clone(),
            "revision": manifest.project.revision,
            "updatedAt": manifest.project.updated_at,
            "path": path.display().to_string(),
            "temporary": manifest.project.temporary,
            "error": error,
        });
        if let Some((operation, stage, percent)) = progress {
            payload["operation"] = json!(operation);
            payload["stage"] = json!(stage);
            payload["progress"] = json!(percent);
        }
        (self.inner.emit)(PROJECT_STATUS_CHANGED, payload);
    }

    fn clone_arc(&self) -> Arc<Self> {
        let inner = Arc::clone(&self.inner);
        // SAFETY-free clone: ProjectService is always created inside an Arc by new().
        // Reuse the Arc via a custom shallow clone of the inner pointer.
        Arc::new(Self { inner })
    }
}

pub fn normalize_project_path(mut path: PathBuf) -> PathBuf {
    if path
        .to_string_lossy()
        .to_ascii_lowercase()
        .ends_with(".ddproj.ddproj")
    {
        path.set_extension("");
    }
    let has_extension = path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.eq_ignore_ascii_case("ddproj"))
        .unwrap_or(false);
    if has_extension {
        path
    } else {
        path.with_extension("ddproj")
    }
}

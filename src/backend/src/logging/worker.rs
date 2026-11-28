use std::future::pending;
use std::path::{Path, PathBuf};
use std::pin::Pin;
use std::sync::{Arc, Mutex, RwLock};

use serde::{Deserialize, Serialize};
use tokio::sync::mpsc;
use tokio::time::{sleep_until, Instant};

use crate::db::{Db, LogInsert};
use crate::dto::{LogRecordingStatusDto, LogSettingsInput};
use crate::logging::file_sink::RollingFileSink;
use crate::logging::layer::{self, RawLogEvent};
use crate::logging::settings::{format_log_time, LogConfigStore, LogSettings};
use crate::utils::config_io::{load_yaml, write_yaml_atomic, MAX_CONFIG_BYTES};

const BATCH_CAP: usize = 512;
const FLUSH_INTERVAL: std::time::Duration = std::time::Duration::from_millis(250);
const MAX_DURATION_MINUTES: i64 = 24 * 60;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordingState {
    pub recording: bool,
    pub started_at_ms: Option<i64>,
    pub duration_minutes: Option<i64>,
}

pub struct LogService {
    db: Db,
    store: Arc<LogConfigStore>,
    default_log_dir: PathBuf,
    receiver: Mutex<Option<mpsc::Receiver<RawLogEvent>>>,
    recording: RwLock<RecordingState>,
    state_path: PathBuf,
}

impl LogService {
    pub fn new(
        db: Db,
        store: Arc<LogConfigStore>,
        default_log_dir: PathBuf,
        state_path: PathBuf,
        receiver: mpsc::Receiver<RawLogEvent>,
    ) -> Self {
        Self {
            db,
            store,
            default_log_dir,
            receiver: Mutex::new(Some(receiver)),
            recording: RwLock::new(load_recording(&state_path)),
            state_path,
        }
    }

    pub async fn run(self: Arc<Self>) {
        let Some(mut receiver) = self.take_receiver() else {
            return;
        };

        let mut batch: Vec<RawLogEvent> = Vec::with_capacity(BATCH_CAP);
        let mut flush_timer = tokio::time::interval(FLUSH_INTERVAL);
        flush_timer.tick().await;

        loop {
            let deadline = self.recording_deadline();
            let mut deadline_sleep: Option<Pin<Box<tokio::time::Sleep>>> =
                deadline.map(|target| Box::pin(sleep_until(target)));
            tokio::select! {
                biased;
                _ = async {
                    match &mut deadline_sleep {
                        Some(sleep) => sleep.await,
                        None => pending::<()>().await,
                    }
                } => {
                    self.stop_recording();
                }
                maybe_event = receiver.recv() => {
                    let Some(event) = maybe_event else { break; };
                    if !self.is_recording() {
                        continue;
                    }
                    batch.push(event);
                    if batch.len() >= BATCH_CAP {
                        self.flush(&mut batch).await;
                    }
                }
                _ = flush_timer.tick() => {
                    if !batch.is_empty() {
                        self.flush(&mut batch).await;
                    }
                }
            }
        }
        if !batch.is_empty() {
            self.flush(&mut batch).await;
        }
    }

    pub fn set_recording(&self, on: bool, duration_minutes: Option<i64>) -> Result<(), String> {
        if let Some(duration) = duration_minutes {
            if !(0..=MAX_DURATION_MINUTES).contains(&duration) {
                return Err(format!(
                    "记录时长必须在 0-{MAX_DURATION_MINUTES} 分钟之间: {duration}"
                ));
            }
        }
        let state = if on {
            RecordingState {
                recording: true,
                started_at_ms: Some(now_ms()),
                duration_minutes: duration_minutes.filter(|duration| *duration > 0),
            }
        } else {
            RecordingState::default()
        };
        *self.write_lock() = state.clone();
        persist_recording(&self.state_path, &state);
        Ok(())
    }

    pub async fn status(&self) -> LogRecordingStatusDto {
        let state = self.recording_state();
        let remaining_ms = if state.recording {
            match (state.started_at_ms, state.duration_minutes) {
                (Some(started), Some(duration)) => {
                    Some((started + duration * 60_000 - now_ms()).max(0))
                }
                _ => None,
            }
        } else {
            None
        };
        LogRecordingStatusDto {
            recording: state.recording,
            started_at_ms: state.started_at_ms,
            duration_minutes: state.duration_minutes,
            remaining_ms,
            dropped: layer::dropped_count(),
            last_log_id: self.db.last_log_id().await.unwrap_or(0),
        }
    }

    pub fn apply_settings(&self, input: LogSettingsInput) -> Result<LogSettings, String> {
        let mut settings = self.store.snapshot();
        if let Some(value) = input.file_enabled {
            settings.file_enabled = value;
        }
        if let Some(value) = input.file_dir {
            settings.file_dir = value;
        }
        if let Some(value) = input.file_prefix {
            settings.file_prefix = value;
        }
        if let Some(value) = input.file_date_format {
            settings.file_date_format = value;
        }
        if let Some(value) = input.file_rotation {
            settings.file_rotation = crate::logging::settings::Rotation::parse(&value)
                .ok_or_else(|| format!("未知的滚动方式: {value}"))?;
        }
        if let Some(value) = input.time_format {
            settings.time_format = value;
        }
        if let Some(value) = input.db_limit {
            settings.db_limit = value;
        }
        settings.version = crate::logging::settings::CONFIG_VERSION;
        self.store.replace(settings.clone())?;
        Ok(settings)
    }

    pub fn store_snapshot(&self) -> LogSettings {
        self.store.snapshot()
    }

    /// 整份替换（设置包导入）；校验与持久化由配置仓负责。
    pub fn replace_settings(&self, settings: &LogSettings) -> Result<LogSettings, String> {
        let mut settings = settings.clone();
        settings.version = crate::logging::settings::CONFIG_VERSION;
        self.store.replace(settings.clone())?;
        Ok(settings)
    }

    fn is_recording(&self) -> bool {
        self.recording_state().recording
    }

    fn take_receiver(&self) -> Option<mpsc::Receiver<RawLogEvent>> {
        self.receiver
            .lock()
            .map(|mut guard| guard.take())
            .unwrap_or(None)
    }

    fn recording_state(&self) -> RecordingState {
        self.recording
            .read()
            .map(|state| state.clone())
            .unwrap_or_default()
    }

    fn write_lock(&self) -> std::sync::RwLockWriteGuard<'_, RecordingState> {
        self.recording
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn recording_deadline(&self) -> Option<Instant> {
        let state = self.recording_state();
        if !state.recording {
            return None;
        }
        let (Some(started), Some(duration)) = (state.started_at_ms, state.duration_minutes) else {
            return None;
        };
        let delay = ((started + duration * 60_000 - now_ms()).max(0)) as u64;
        Some(Instant::now() + std::time::Duration::from_millis(delay))
    }

    fn stop_recording(&self) {
        let state = RecordingState::default();
        *self.write_lock() = state.clone();
        persist_recording(&self.state_path, &state);
    }

    async fn flush(&self, batch: &mut Vec<RawLogEvent>) {
        if batch.is_empty() {
            return;
        }
        let settings = self.store.snapshot();
        let mut lines = Vec::with_capacity(batch.len());
        let mut inserts = Vec::with_capacity(batch.len());
        for event in batch.drain(..) {
            let time = format_log_time(event.ts_ms, &settings.time_format);
            lines.push(format!(
                "{} {:<5} [{}] {}",
                time, event.level, event.target, event.message
            ));
            inserts.push(LogInsert {
                ts_ms: event.ts_ms,
                level: event.level.to_string(),
                target: event.target,
                message: event.message,
            });
        }
        if settings.file_enabled {
            let _ = RollingFileSink::write_batch(&settings, &self.default_log_dir, &lines);
        }
        let _ = self.db.submit_logs(inserts, settings.db_limit);
    }
}

fn now_ms() -> i64 {
    chrono::Local::now().timestamp_millis()
}

fn load_recording(path: &Path) -> RecordingState {
    let loaded = load_yaml::<RecordingState>(path, MAX_CONFIG_BYTES);
    loaded.value.unwrap_or_default()
}

fn persist_recording(path: &Path, state: &RecordingState) {
    if let Err(error) = write_yaml_atomic(path, state) {
        tracing::warn!(path = %path.display(), %error, "failed to persist log recording state");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn service(temp: &tempfile::TempDir) -> LogService {
        let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
        let store = Arc::new(LogConfigStore::load(
            temp.path().join("config").join("log-settings.yaml"),
        ));
        LogService::new(
            db,
            store,
            temp.path().join("logs"),
            temp.path().join("config").join("log-recording.yaml"),
            layer::init(),
        )
    }

    #[test]
    fn set_recording_validates_duration() {
        let temp = tempfile::tempdir().unwrap();
        let service = service(&temp);
        assert!(service.set_recording(true, Some(-1)).is_err());
        assert!(service.set_recording(true, Some(60 * 25)).is_err());
        assert!(service.set_recording(true, Some(10)).is_ok());
        assert!(service.is_recording());
    }

    #[test]
    fn recording_state_persists_across_instances() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("config").join("log-recording.yaml");
        let first = service(&temp);
        first.set_recording(true, Some(30)).unwrap();
        drop(first);

        let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
        let store = Arc::new(LogConfigStore::load(
            temp.path().join("config").join("log-settings.yaml"),
        ));
        let second = LogService::new(db, store, temp.path().join("logs"), path, layer::init());
        let state = second.recording_state();
        assert!(state.recording);
        assert_eq!(state.duration_minutes, Some(30));
        assert!(state.started_at_ms.is_some());
    }

    #[tokio::test]
    async fn status_reports_remaining_time() {
        let temp = tempfile::tempdir().unwrap();
        let service = service(&temp);

        let idle = service.status().await;
        assert!(!idle.recording);
        assert!(idle.remaining_ms.is_none());

        service.set_recording(true, Some(10)).unwrap();
        let active = service.status().await;
        assert!(active.recording);
        let remaining = active.remaining_ms.unwrap();
        assert!((590_000..=600_000).contains(&remaining));
    }

    #[tokio::test]
    async fn status_reports_last_log_id() {
        let temp = tempfile::tempdir().unwrap();
        let service = service(&temp);
        service
            .db
            .submit_logs(
                vec![LogInsert {
                    ts_ms: now_ms(),
                    level: "INFO".to_string(),
                    target: "test".to_string(),
                    message: "hello".to_string(),
                }],
                640_000,
            )
            .unwrap();
        // submit_logs 只入队单写线程，固定 sleep 在高并发测试负载下不稳定，改为轮询等待。
        let mut last_log_id = 0;
        for _ in 0..100 {
            tokio::time::sleep(std::time::Duration::from_millis(50)).await;
            last_log_id = service.status().await.last_log_id;
            if last_log_id == 1 {
                break;
            }
        }
        assert_eq!(last_log_id, 1);
    }

    #[test]
    fn apply_settings_merges_and_validates() {
        let temp = tempfile::tempdir().unwrap();
        let service = service(&temp);
        let updated = service
            .apply_settings(LogSettingsInput {
                file_enabled: Some(true),
                file_dir: Some(temp.path().to_string_lossy().to_string()),
                file_prefix: Some("dingdong".to_string()),
                file_date_format: Some("%Y-%m-%d".to_string()),
                file_rotation: Some("hourly".to_string()),
                time_format: Some("%Y-%m-%d %H:%M:%S%.3f".to_string()),
                db_limit: Some(100_000),
            })
            .unwrap();
        assert!(updated.file_enabled);
        assert_eq!(updated.db_limit, 100_000);

        let result = service.apply_settings(LogSettingsInput {
            file_rotation: Some("weekly".to_string()),
            ..Default::default()
        });
        assert!(result.is_err());
    }
}

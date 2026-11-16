use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;

use tokio::time::Instant;

use crate::project::backup::{backup_path, copy_to_backup, BackupOutcome};
use crate::project::settings::{MAX_BACKUP_INTERVAL_SECONDS, MIN_BACKUP_INTERVAL_SECONDS};

use super::ProjectService;

const BACKUP_TICK: Duration = Duration::from_secs(15);

impl ProjectService {
    pub async fn backup_loop(self: Arc<Self>) {
        let mut last_attempt = Instant::now();
        let mut tracked_path = self.path();
        loop {
            tokio::time::sleep(BACKUP_TICK).await;
            let path = self.path();
            if path != tracked_path {
                tracked_path = path;
                last_attempt = Instant::now();
            }
            let settings = self.inner.settings.snapshot();
            let interval = settings
                .backup_interval_seconds
                .clamp(MIN_BACKUP_INTERVAL_SECONDS, MAX_BACKUP_INTERVAL_SECONDS);
            if !settings.backup_enabled || self.manifest().project.temporary {
                // 关闭/临时工程期间重置锚点，重新启用后先等一个完整间隔。
                last_attempt = Instant::now();
                continue;
            }
            if last_attempt.elapsed() < Duration::from_secs(interval) {
                continue;
            }
            last_attempt = Instant::now();
            match self.backup_now().await {
                Ok(BackupOutcome::Written) => {
                    tracing::info!(
                        path = %backup_path(&self.path()).display(),
                        "project auto backup completed"
                    );
                }
                Ok(_) => {}
                Err(error) => tracing::warn!(%error, "project auto backup failed"),
            }
        }
    }

    /// 立即执行一次备份（保存未落盘变更后复制工程文件），供备份循环与测试共用。
    pub(crate) async fn backup_now(&self) -> Result<BackupOutcome, String> {
        let _operation = self.inner.operation_lock.lock().await;
        if self.inner.switching.load(Ordering::SeqCst) {
            return Ok(BackupOutcome::SkippedSwitching);
        }
        if self.manifest().project.temporary {
            return Ok(BackupOutcome::SkippedTemporary);
        }
        if self.has_unsaved() {
            let service = self.clone_arc();
            let target = self.path();
            tokio::task::spawn_blocking(move || service.save_impl(target, false, false, None))
                .await
                .map_err(|error| error.to_string())??;
        }
        let source = self.path();
        let target = backup_path(&source);
        tokio::task::spawn_blocking(move || copy_to_backup(&source, &target))
            .await
            .map_err(|error| error.to_string())??;
        Ok(BackupOutcome::Written)
    }
}

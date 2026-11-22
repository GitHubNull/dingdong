use std::fs::{self, File, OpenOptions};
use std::path::{Path, PathBuf};

use fs2::FileExt;

use super::layout::set_private_file;

pub struct ProjectFileLock {
    file: File,
}

impl ProjectFileLock {
    pub fn acquire(project_path: &Path) -> Result<Self, String> {
        let lock_path = lock_path(project_path);
        if let Some(parent) = lock_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("创建锁目录 {} 失败: {error}", parent.display()))?;
        }
        let file = OpenOptions::new()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .open(&lock_path)
            .map_err(|error| format!("打开工程锁 {} 失败: {error}", lock_path.display()))?;
        set_private_file(&lock_path)?;
        FileExt::try_lock_exclusive(&file)
            .map_err(|_| format!("工程正在另一个叮咚实例中使用: {}", project_path.display()))?;
        Ok(Self { file })
    }
}

impl Drop for ProjectFileLock {
    fn drop(&mut self) {
        let _ = FileExt::unlock(&self.file);
    }
}

pub fn lock_path(project_path: &Path) -> PathBuf {
    let file_name = project_path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("project");
    project_path.with_file_name(format!("{file_name}.lock"))
}

/// 清理目录下无主的 *.lock 文件：fs2 排他锁随进程退出由内核释放，因此能用
/// try_lock 拿到的锁必然没有存活持有者，删除是安全的；拿不到的（活跃实例正在
/// 持有）一律跳过。只扫描给定目录，不递归、不触碰用户自选工程目录外的位置。
pub fn sweep_stale_locks(dir: &Path) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() || path.extension().and_then(|ext| ext.to_str()) != Some("lock") {
            continue;
        }
        let Ok(file) = OpenOptions::new().read(true).write(true).open(&path) else {
            continue;
        };
        if FileExt::try_lock_exclusive(&file).is_ok() {
            let _ = FileExt::unlock(&file);
            let _ = fs::remove_file(&path);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sweep_removes_orphan_lock_but_keeps_live_lock() {
        let temp = tempfile::tempdir().unwrap();
        let dir = temp.path();
        let orphan = dir.join("dead.ddproj.lock");
        fs::write(&orphan, b"").unwrap();

        let live_project = dir.join("live.ddproj");
        let _live = ProjectFileLock::acquire(&live_project).unwrap();
        let live_lock = lock_path(&live_project);
        assert!(live_lock.is_file());

        sweep_stale_locks(dir);

        assert!(!orphan.exists());
        assert!(live_lock.exists());
    }
}

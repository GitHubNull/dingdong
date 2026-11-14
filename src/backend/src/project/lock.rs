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

use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};

/// 周期备份文件与工程文件同目录：`foo.ddproj` -> `foo.ddproj.backup`。
pub fn backup_path(project_path: &Path) -> PathBuf {
    let mut name = project_path
        .file_name()
        .map(|name| name.to_os_string())
        .unwrap_or_else(|| OsString::from("project.ddproj"));
    name.push(".backup");
    project_path.with_file_name(name)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BackupOutcome {
    Written,
    SkippedTemporary,
    SkippedSwitching,
}

/// 先复制到同目录临时文件再改名覆盖，崩溃/断电时不留下半份备份。
pub fn copy_to_backup(source: &Path, target: &Path) -> Result<(), String> {
    let Some(file_name) = target.file_name() else {
        return Err(format!("备份路径无效: {}", target.display()));
    };
    let mut temp_name = file_name.to_os_string();
    temp_name.push(".tmp");
    let temp = target.with_file_name(temp_name);
    let _ = fs::remove_file(&temp);
    fs::copy(source, &temp).map_err(|error| format!("写入工程备份失败: {error}"))?;
    #[cfg(windows)]
    if target.exists() {
        if let Err(error) = fs::remove_file(target) {
            let _ = fs::remove_file(&temp);
            return Err(format!("替换工程备份失败: {error}"));
        }
    }
    if let Err(error) = fs::rename(&temp, target) {
        let _ = fs::remove_file(&temp);
        return Err(format!("替换工程备份失败: {error}"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn backup_path_appends_suffix() {
        assert_eq!(
            backup_path(Path::new("/tmp/case.ddproj")),
            PathBuf::from("/tmp/case.ddproj.backup")
        );
    }

    #[test]
    fn copy_overwrites_existing_backup() {
        let temp = tempfile::tempdir().unwrap();
        let source = temp.path().join("case.ddproj");
        let target = backup_path(&source);
        fs::write(&source, b"first").unwrap();
        copy_to_backup(&source, &target).unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"first");

        fs::write(&source, b"second").unwrap();
        copy_to_backup(&source, &target).unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"second");
        assert!(!temp.path().join("case.ddproj.backup.tmp").exists());
    }
}

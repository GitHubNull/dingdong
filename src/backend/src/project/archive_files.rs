use std::fs;
use std::path::Path;

use super::archive::{PackFile, DB_ENTRY};
use super::format::validate_project_path;

pub(super) const MAX_CONFIG_BYTES: u64 = 8 * 1024 * 1024;
pub(super) const MAX_CONFIG_TOTAL: u64 = 32 * 1024 * 1024;
pub(super) const MAX_STATE_BYTES: u64 = 64 * 1024 * 1024;
pub(super) const MAX_OTHER_BYTES: u64 = 8 * 1024 * 1024;
pub(super) const MAX_OTHER_TOTAL: u64 = 32 * 1024 * 1024;
pub(super) const MAX_DB_BYTES: u64 = 32 * 1024 * 1024 * 1024;
pub(super) const MAX_ENTRIES: usize = 10_000;
const MANIFEST_ENTRY: &str = "project.yaml";

pub fn collect_work_files(work_dir: &Path) -> Result<Vec<PackFile>, String> {
    let mut files = Vec::new();
    let mut config_total = 0_u64;
    let mut other_total = 0_u64;
    collect_dir(
        work_dir,
        work_dir,
        &mut files,
        &mut config_total,
        &mut other_total,
    )?;
    files.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(files)
}

fn collect_dir(
    root: &Path,
    current: &Path,
    files: &mut Vec<PackFile>,
    config_total: &mut u64,
    other_total: &mut u64,
) -> Result<(), String> {
    let entries = fs::read_dir(current)
        .map_err(|error| format!("读取工作目录 {} 失败: {error}", current.display()))?;
    for entry in entries {
        let entry = entry.map_err(|error| error.to_string())?;
        let path = entry.path();
        let metadata = entry.metadata().map_err(|error| error.to_string())?;
        if metadata.file_type().is_symlink() {
            return Err(format!("工作目录不允许符号链接: {}", path.display()));
        }
        if metadata.is_dir() {
            collect_dir(root, &path, files, config_total, other_total)?;
            continue;
        }
        let relative = path
            .strip_prefix(root)
            .map_err(|_| format!("无法计算相对路径: {}", path.display()))?
            .to_string_lossy()
            .replace('\\', "/");
        if is_internal_file(&relative) {
            continue;
        }
        validate_project_path(&relative)?;
        let cap = file_limit(&relative)?;
        if metadata.len() > cap {
            return Err(format!("工程文件 {relative} 超过 {} 字节上限", cap));
        }
        let bytes = fs::read(&path)
            .map_err(|error| format!("读取工程文件 {} 失败: {error}", path.display()))?;
        if relative.starts_with("config/") {
            *config_total += bytes.len() as u64;
            if *config_total > MAX_CONFIG_TOTAL {
                return Err("工程配置合计超过 32 MiB".to_string());
            }
        } else if !relative.starts_with("state/") {
            *other_total += bytes.len() as u64;
            if *other_total > MAX_OTHER_TOTAL {
                return Err("工程附加文件合计超过 32 MiB".to_string());
            }
        }
        files.push(PackFile {
            path: relative,
            bytes,
        });
        if files.len() > MAX_ENTRIES {
            return Err(format!("工程文件条目超过 {MAX_ENTRIES} 个"));
        }
    }
    Ok(())
}

fn is_internal_file(relative: &str) -> bool {
    relative == MANIFEST_ENTRY
        || relative == "session.yaml"
        || relative == DB_ENTRY
        || relative.ends_with(".tmp")
        || relative.ends_with("-wal")
        || relative.ends_with("-shm")
        || relative.starts_with("data/.snapshot")
}

pub(super) fn file_limit(relative: &str) -> Result<u64, String> {
    if relative == DB_ENTRY {
        Ok(MAX_DB_BYTES)
    } else if relative == "state/repeater.yaml" {
        Ok(MAX_STATE_BYTES)
    } else if relative.starts_with("config/") {
        Ok(MAX_CONFIG_BYTES)
    } else {
        Ok(MAX_OTHER_BYTES)
    }
}

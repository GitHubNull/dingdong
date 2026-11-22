use std::fs;
use std::path::{Path, PathBuf};

use chrono::Local;

use super::layout::{ensure_private_dir, load_session};
use super::lock::ProjectFileLock;
use super::save::{file_mtime_ms, manifest_for_recovery, pack_work_dir};

pub fn recover_orphans(
    work_root: &Path,
    skip: Option<&Path>,
    recovered_parent: &Path,
) -> Vec<String> {
    let mut warnings = Vec::new();
    let entries = match fs::read_dir(work_root) {
        Ok(entries) => entries,
        Err(_) => return warnings,
    };
    for entry in entries.flatten() {
        let work_dir = entry.path();
        if !work_dir.is_dir() {
            continue;
        }
        if let Some(skip) = skip {
            if same_path(&work_dir, skip) {
                continue;
            }
        }
        match recover_one(&work_dir, recovered_parent) {
            Ok(Some(warning)) => warnings.push(warning),
            Ok(None) => {}
            Err(error) => warnings.push(format!(
                "崩溃恢复 {} 未完成，保留工作目录: {error}",
                work_dir.display()
            )),
        }
    }
    warnings
}

fn recover_one(work_dir: &Path, recovered_parent: &Path) -> Result<Option<String>, String> {
    let Some(session) = load_session(work_dir)? else {
        return clean_unidentifiable(work_dir);
    };
    let original = PathBuf::from(&session.project_path);
    let externally_modified = file_mtime_ms(&original)
        .zip(session.last_saved_mtime_ms)
        .map(|(mtime, saved)| mtime > saved)
        .unwrap_or(false);
    let target = if externally_modified || !original.is_absolute() {
        ensure_private_dir(recovered_parent)?;
        recovered_path(recovered_parent)
    } else {
        original
    };
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("创建恢复目标目录 {} 失败: {error}", parent.display()))?;
    }
    let _lock = match ProjectFileLock::acquire(&target) {
        Ok(lock) => lock,
        Err(error) => return Ok(Some(format!("跳过恢复，目标工程忙碌: {error}"))),
    };
    let manifest = manifest_for_recovery(work_dir)?;
    pack_work_dir(work_dir, &manifest, &target, false)?;
    fs::remove_dir_all(work_dir)
        .map_err(|error| format!("清理恢复工作目录 {} 失败: {error}", work_dir.display()))?;
    Ok(Some(format!("已从崩溃会话恢复工程: {}", target.display())))
}

/// 无 session.yaml 的目录：仅当可证明不含任何用户数据（空目录树、仅原子写残留
/// 的 *.tmp / -wal / -shm 等内部文件）时静默清理，任何数据库或常规文件都保留。
fn clean_unidentifiable(work_dir: &Path) -> Result<Option<String>, String> {
    if contains_user_data(work_dir, work_dir)? {
        return Ok(Some(format!(
            "发现无法识别的工作目录（缺少 session.yaml），已保留: {}",
            work_dir.display()
        )));
    }
    fs::remove_dir_all(work_dir)
        .map_err(|error| format!("清理空工作目录 {} 失败: {error}", work_dir.display()))?;
    Ok(None)
}

fn contains_user_data(root: &Path, current: &Path) -> Result<bool, String> {
    let entries = fs::read_dir(current)
        .map_err(|error| format!("读取工作目录 {} 失败: {error}", current.display()))?;
    for entry in entries {
        let entry = entry.map_err(|error| error.to_string())?;
        let path = entry.path();
        let file_type = entry.file_type().map_err(|error| error.to_string())?;
        if file_type.is_symlink() {
            return Ok(true);
        }
        if file_type.is_dir() {
            if contains_user_data(root, &path)? {
                return Ok(true);
            }
            continue;
        }
        let relative = path
            .strip_prefix(root)
            .map_err(|_| format!("无法计算相对路径: {}", path.display()))?
            .to_string_lossy()
            .replace('\\', "/");
        if relative == "data/dingdong.db" {
            return Ok(true);
        }
        if is_internal_leftover(&relative) {
            continue;
        }
        return Ok(true);
    }
    Ok(false)
}

fn is_internal_leftover(relative: &str) -> bool {
    relative == "project.yaml"
        || relative == "session.yaml"
        || relative.ends_with(".tmp")
        || relative.ends_with("-wal")
        || relative.ends_with("-shm")
        || relative.starts_with("data/.snapshot")
}

fn recovered_path(parent: &Path) -> PathBuf {
    let stamp = Local::now().format("%Y%m%d-%H%M%S");
    for suffix in 0..1000 {
        let name = if suffix == 0 {
            format!("recovered-{stamp}.ddproj")
        } else {
            format!("recovered-{stamp}-{suffix}.ddproj")
        };
        let candidate = parent.join(name);
        if !candidate.exists() {
            return candidate;
        }
    }
    parent.join(format!("recovered-{stamp}-fallback.ddproj"))
}

fn same_path(a: &Path, b: &Path) -> bool {
    a == b
        || match (a.canonicalize(), b.canonicalize()) {
            (Ok(a), Ok(b)) => a == b,
            _ => false,
        }
}

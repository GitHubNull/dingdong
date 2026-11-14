use std::fs;
use std::path::{Path, PathBuf};

use chrono::Local;

use super::layout::{ensure_private_dir, load_session};
use super::lock::ProjectFileLock;
use super::save::{file_mtime_ms, manifest_from_work_dir, pack_work_dir};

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
        return Ok(Some(format!(
            "发现无法识别的工作目录（缺少 session.yaml），已保留: {}",
            work_dir.display()
        )));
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
    let manifest = manifest_from_work_dir(work_dir)?;
    pack_work_dir(work_dir, &manifest, &target, false)?;
    fs::remove_dir_all(work_dir)
        .map_err(|error| format!("清理恢复工作目录 {} 失败: {error}", work_dir.display()))?;
    Ok(Some(format!("已从崩溃会话恢复工程: {}", target.display())))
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

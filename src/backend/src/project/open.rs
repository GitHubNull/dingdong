use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use chrono::Local;
use rusqlite::{Connection, OpenFlags};

use crate::db::schema::SCHEMA_VERSION;

use super::archive::{extract_project_with_progress, read_manifest_from_zip};
use super::format::{format_local, ProjectManifest};
use super::layout::{ensure_private_dir, write_session, SessionFile};
use super::lock::ProjectFileLock;
use super::save::{db_path, manifest_from_work_dir};

pub struct PreparedProject {
    pub work_dir: PathBuf,
    pub manifest: ProjectManifest,
}

pub fn prepare_open(project_path: &Path, work_root: &Path) -> Result<PreparedProject, String> {
    let noop = |_: u8| {};
    prepare_open_with_progress(project_path, work_root, &noop)
}

pub fn prepare_open_with_progress(
    project_path: &Path,
    work_root: &Path,
    progress: &dyn Fn(u8),
) -> Result<PreparedProject, String> {
    progress(0);
    ensure_private_dir(work_root)?;
    let _lock = ProjectFileLock::acquire(project_path)?;
    let (manifest, manifest_bytes) = read_with_backup(project_path)?;
    progress(5);
    let work_dir = work_root.join(uuid::Uuid::new_v4().to_string());
    ensure_private_dir(&work_dir)?;
    let result = (|| -> Result<PreparedProject, String> {
        let extract_progress = |percent: u8| progress(5 + (percent as u16 * 85 / 100) as u8);
        extract_project_with_progress(
            project_path,
            &work_dir,
            &manifest,
            &manifest_bytes,
            &extract_progress,
        )?;
        progress(92);
        validate_database(&db_path(&work_dir))?;
        let session = SessionFile::new(
            project_path,
            manifest.project.temporary,
            manifest.project.start_time.clone(),
        );
        write_session(&work_dir, &session)?;
        progress(100);
        Ok(PreparedProject {
            work_dir: work_dir.clone(),
            manifest,
        })
    })();
    if result.is_err() {
        let _ = std::fs::remove_dir_all(&work_dir);
    }
    result
}

fn read_with_backup(path: &Path) -> Result<(ProjectManifest, Vec<u8>), String> {
    match read_manifest_from_zip(path) {
        Ok(value) => Ok(value),
        Err(main_error) => {
            let backup = backup_path(path);
            if !backup.is_file() {
                return Err(main_error);
            }
            tracing::warn!(
                path = %path.display(),
                backup = %backup.display(),
                error = %main_error,
                "project file is corrupt; trying backup"
            );
            let (manifest, bytes) = read_manifest_from_zip(&backup)?;
            let corrupt = corrupt_path(path);
            fs::rename(path, &corrupt)
                .map_err(|error| format!("保留损坏工程 {} 失败: {error}", path.display()))?;
            if let Err(error) = fs::copy(&backup, path) {
                let _ = fs::rename(&corrupt, path);
                return Err(format!("从备份恢复工程失败: {error}"));
            }
            tracing::warn!(path = %path.display(), corrupt = %corrupt.display(), "project restored from backup");
            Ok((manifest, bytes))
        }
    }
}

fn backup_path(path: &Path) -> PathBuf {
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("project");
    path.with_file_name(format!("{file_name}.bak"))
}

fn corrupt_path(path: &Path) -> PathBuf {
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("project");
    let stamp = Local::now().format("%Y%m%d-%H%M%S");
    path.with_file_name(format!("{file_name}.corrupt-{stamp}"))
}

pub fn load_prepared(work_dir: &Path, project_path: &Path) -> Result<ProjectManifest, String> {
    let manifest = manifest_from_work_dir(work_dir)?;
    validate_database(&db_path(work_dir))?;
    let session = SessionFile {
        version: 1,
        project_path: project_path.display().to_string(),
        temporary: manifest.project.temporary,
        started_at: manifest.project.start_time.clone(),
        last_saved_at: Some(format_local(Local::now())),
        last_saved_mtime_ms: None,
    };
    write_session(work_dir, &session)?;
    Ok(manifest)
}

pub fn validate_database(path: &Path) -> Result<(), String> {
    if !path.is_file() {
        return Err(format!("工程数据库不存在: {}", path.display()));
    }
    let connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|error| format!("打开工程数据库失败: {error}"))?;
    connection
        .busy_timeout(Duration::from_secs(5))
        .map_err(|error| error.to_string())?;
    let check: String = connection
        .query_row("PRAGMA quick_check", [], |row| row.get(0))
        .map_err(|error| format!("检查工程数据库失败: {error}"))?;
    if check != "ok" {
        return Err(format!("工程数据库完整性检查失败: {check}"));
    }
    let version: i32 = connection
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(|error| format!("读取工程数据库结构版本失败: {error}"))?;
    if version > SCHEMA_VERSION {
        return Err(format!(
            "工程数据库结构版本 {version} 高于应用支持的 {SCHEMA_VERSION}，请升级叮咚"
        ));
    }
    Ok(())
}

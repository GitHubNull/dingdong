use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, UNIX_EPOCH};

use chrono::Local;
use rusqlite::backup::Backup;
use rusqlite::{Connection, OpenFlags};

use crate::utils::config_io::{read_yaml_file, write_yaml_atomic, MAX_CONFIG_BYTES};

use super::archive::{self, build_manifest_files, sha256_file};
use super::format::ProjectManifest;

const DB_RELATIVE: &str = "data/dingdong.db";

pub type SaveProgress<'a> = &'a dyn Fn(&'static str, u8);

pub fn db_path(work_dir: &Path) -> PathBuf {
    work_dir.join(DB_RELATIVE)
}

pub fn manifest_path(work_dir: &Path) -> PathBuf {
    work_dir.join("project.yaml")
}

pub fn manifest_from_work_dir(work_dir: &Path) -> Result<ProjectManifest, String> {
    let manifest = read_yaml_file::<ProjectManifest>(&manifest_path(work_dir), MAX_CONFIG_BYTES)?
        .ok_or_else(|| "工程工作目录缺少 project.yaml".to_string())?;
    manifest.validate()?;
    Ok(manifest)
}

/// 崩溃恢复专用：正常读取工作目录清单；仅当清单 files 列表残缺（如进程死于
/// 首次保存之前、files 仍为空）但磁盘上数据库实际存在时，以磁盘事实重建 files。
/// project.yaml 损坏/缺失、结构版本过高等硬错误仍返回 Err，由恢复逻辑保留现场。
pub fn manifest_for_recovery(work_dir: &Path) -> Result<ProjectManifest, String> {
    match manifest_from_work_dir(work_dir) {
        Ok(manifest) => Ok(manifest),
        Err(load_error) => rebuild_manifest_for_recovery(work_dir)
            .map_err(|rebuild_error| format!("{load_error}; {rebuild_error}")),
    }
}

fn rebuild_manifest_for_recovery(work_dir: &Path) -> Result<ProjectManifest, String> {
    let db = db_path(work_dir);
    if !db.is_file() {
        return Err("工程清单无效且工作目录缺少 data/dingdong.db，无法恢复".to_string());
    }
    let mut manifest =
        read_yaml_file::<ProjectManifest>(&manifest_path(work_dir), MAX_CONFIG_BYTES)?
            .ok_or_else(|| "工程工作目录缺少 project.yaml".to_string())?;
    let snapshot = snapshot_path(work_dir);
    let result = (|| -> Result<ProjectManifest, String> {
        if let Err(first_error) = snapshot_database(&db, &snapshot) {
            // 进程死于 DELETE 模式事务中间会留下热 -journal，只读快照打开被拒；
            // 以读写方式打开触发 SQLite 自动回滚后重试（此时 db 已无存活持有者）。
            recover_stale_journal(&db).map_err(|error| format!("{first_error}; {error}"))?;
            snapshot_database(&db, &snapshot)?;
        }
        let (db_hash, db_size) = sha256_file(&snapshot)?;
        let files = archive::collect_work_files(work_dir)?;
        manifest.files = build_manifest_files(&files, db_hash, db_size);
        manifest.validate()?;
        Ok(manifest)
    })();
    let _ = fs::remove_file(&snapshot);
    result
}

pub fn pack_work_dir(
    work_dir: &Path,
    manifest: &ProjectManifest,
    target: &Path,
    mark_permanent: bool,
) -> Result<ProjectManifest, String> {
    pack_work_dir_with_progress(work_dir, manifest, target, mark_permanent, None)
}

pub fn pack_work_dir_with_progress(
    work_dir: &Path,
    manifest: &ProjectManifest,
    target: &Path,
    mark_permanent: bool,
    progress: Option<SaveProgress<'_>>,
) -> Result<ProjectManifest, String> {
    let report = |stage, percent| {
        if let Some(progress) = progress {
            progress(stage, percent);
        }
    };
    let work_db = db_path(work_dir);
    if !work_db.is_file() {
        return Err(format!("工程数据库不存在: {}", work_db.display()));
    }
    let snapshot = snapshot_path(work_dir);
    let result = (|| -> Result<ProjectManifest, String> {
        report("snapshot", 5);
        snapshot_database(&work_db, &snapshot)?;
        report("snapshot", 25);
        let (db_hash, db_size) = sha256_file(&snapshot)?;
        report("hash", 40);
        let files = archive::collect_work_files(work_dir)?;
        report("hash", 50);
        let mut saved = manifest.clone();
        if mark_permanent {
            saved.project.temporary = false;
        }
        saved.touch_for_save(Local::now());
        saved.files = build_manifest_files(&files, db_hash, db_size);
        saved.validate()?;
        write_manifest(work_dir, &saved)?;
        let pack_progress = |percent: u8| {
            report("pack", 55 + (percent as u16 * 35 / 100) as u8);
        };
        archive::pack_project_with_progress(&saved, &files, &snapshot, target, &pack_progress)?;
        report("replace", 95);
        Ok(saved)
    })();
    let _ = fs::remove_file(&snapshot);
    result
}

fn write_manifest(work_dir: &Path, manifest: &ProjectManifest) -> Result<(), String> {
    write_yaml_atomic(&manifest_path(work_dir), manifest)
        .map_err(|error| format!("写入 project.yaml 失败: {error}"))
}

fn snapshot_path(work_dir: &Path) -> PathBuf {
    work_dir.join(format!("data/.snapshot-{}.db", std::process::id()))
}

fn snapshot_database(source: &Path, target: &Path) -> Result<(), String> {
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let _ = fs::remove_file(target);
    let source_connection =
        Connection::open_with_flags(source, OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|error| format!("打开工程数据库 {} 失败: {error}", source.display()))?;
    source_connection
        .busy_timeout(Duration::from_secs(5))
        .map_err(|error| error.to_string())?;
    let mut target_connection = Connection::open(target)
        .map_err(|error| format!("创建数据库快照 {} 失败: {error}", target.display()))?;
    let backup = Backup::new(&source_connection, &mut target_connection)
        .map_err(|error| format!("启动数据库快照失败: {error}"))?;
    backup
        .run_to_completion(10, Duration::from_millis(5), None)
        .map_err(|error| format!("数据库快照失败: {error}"))?;
    drop(backup);
    target_connection
        .execute_batch("PRAGMA journal_mode = DELETE;")
        .map_err(|error| format!("完成数据库快照失败: {error}"))?;
    Ok(())
}

fn recover_stale_journal(db: &Path) -> Result<(), String> {
    let connection = Connection::open(db)
        .map_err(|error| format!("打开工程数据库 {} 失败: {error}", db.display()))?;
    connection
        .execute_batch("SELECT 1;")
        .map_err(|error| format!("回滚中断事务失败: {error}"))?;
    Ok(())
}

pub fn file_mtime_ms(path: &Path) -> Option<u64> {
    fs::metadata(path)
        .ok()
        .and_then(|metadata| metadata.modified().ok())
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis() as u64)
}

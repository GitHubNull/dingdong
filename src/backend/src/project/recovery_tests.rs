use std::fs;
use std::path::Path;

use chrono::Local;

use crate::db::Db;
use crate::utils::config_io::write_yaml_atomic;

use super::archive::read_manifest_from_zip;
use super::format::{ProjectManifest, ProjectMetadata};
use super::layout::{write_session, SessionFile};
use super::lock::ProjectFileLock;
use super::{recovery, save};

fn new_manifest(name: &str) -> ProjectManifest {
    ProjectManifest::new(ProjectMetadata::new(
        name.to_string(),
        String::new(),
        String::new(),
        String::new(),
        true,
        Local::now(),
    ))
}

/// 模拟「首次保存完成前被杀」的残体：真实 db + files 为空的 project.yaml + session.yaml。
fn residual_work_dir(root: &Path, id: &str, target: &Path) -> std::path::PathBuf {
    let work = root.join(id);
    fs::create_dir_all(work.join("data")).unwrap();
    let db = Db::new(save::db_path(&work)).unwrap();
    drop(db);
    let manifest = new_manifest("residual");
    write_yaml_atomic(&work.join("project.yaml"), &manifest).unwrap();
    let session = SessionFile::new(target, true, manifest.project.start_time.clone());
    write_session(&work, &session).unwrap();
    work
}

#[test]
fn recovery_rebuilds_manifest_when_files_empty_but_db_exists() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let work_root = root.join("work");
    fs::create_dir_all(&work_root).unwrap();
    let target = root.join("recovered-target.ddproj");
    let work = residual_work_dir(&work_root, "uuid-never-saved", &target);

    let warnings = recovery::recover_orphans(&work_root, None, &root.join("recovered"));

    assert_eq!(warnings.len(), 1, "{warnings:?}");
    assert!(
        warnings[0].contains("已从崩溃会话恢复工程"),
        "{}",
        warnings[0]
    );
    assert!(!work.exists(), "工作目录应在恢复后删除");
    assert!(target.is_file());
    let (manifest, _) = read_manifest_from_zip(&target).unwrap();
    assert!(
        manifest
            .files
            .iter()
            .any(|file| file.path == "data/dingdong.db"),
        "{:?}",
        manifest.files
    );
}

#[test]
fn recovery_cleans_empty_dir_without_session() {
    let temp = tempfile::tempdir().unwrap();
    let work_root = temp.path().join("work");
    let work = work_root.join("uuid-empty");
    fs::create_dir_all(work.join("data")).unwrap();
    fs::write(work.join("session.yaml.tmp"), b"version: 1").unwrap();

    let warnings = recovery::recover_orphans(&work_root, None, temp.path());

    assert!(warnings.is_empty(), "{warnings:?}");
    assert!(!work.exists(), "可证明为空的残体应被静默清理");
}

#[test]
fn recovery_keeps_dir_with_db_but_no_session() {
    let temp = tempfile::tempdir().unwrap();
    let work_root = temp.path().join("work");
    let work = work_root.join("uuid-db-only");
    fs::create_dir_all(work.join("data")).unwrap();
    let db = Db::new(save::db_path(&work)).unwrap();
    drop(db);

    let warnings = recovery::recover_orphans(&work_root, None, temp.path());

    assert_eq!(warnings.len(), 1, "{warnings:?}");
    assert!(warnings[0].contains("已保留"), "{}", warnings[0]);
    assert!(work.exists());
}

#[test]
fn recovery_keeps_dir_when_manifest_corrupt() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let work_root = root.join("work");
    fs::create_dir_all(&work_root).unwrap();
    let target = root.join("corrupt.ddproj");
    let work = residual_work_dir(&work_root, "uuid-corrupt", &target);
    fs::write(work.join("project.yaml"), b"formatVersion: [").unwrap();

    let warnings = recovery::recover_orphans(&work_root, None, &root.join("recovered"));

    assert_eq!(warnings.len(), 1, "{warnings:?}");
    assert!(
        warnings[0].contains("未完成，保留工作目录"),
        "{}",
        warnings[0]
    );
    assert!(work.exists());
}

#[test]
fn recovery_recovers_stale_delete_journal() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let work_root = root.join("work");
    fs::create_dir_all(&work_root).unwrap();
    let target = root.join("journaled.ddproj");
    let work = residual_work_dir(&work_root, "uuid-journal", &target);
    let db_path = save::db_path(&work);

    // 制造热 -journal：DELETE 模式事务开始后备份 journal，回滚后再放回去，
    // 得到无进程持有、但 SQLite 认为需要回滚的残体（模拟进程死于事务中间）。
    let journal_path = db_path.with_file_name(format!(
        "{}-journal",
        db_path.file_name().unwrap().to_string_lossy()
    ));
    {
        let conn = rusqlite::Connection::open(&db_path).unwrap();
        conn.execute_batch("PRAGMA journal_mode=DELETE; CREATE TABLE t(x);")
            .unwrap();
        conn.execute_batch("BEGIN; INSERT INTO t VALUES (1);")
            .unwrap();
        assert!(journal_path.is_file());
        fs::copy(&journal_path, work.join("journal.bak")).unwrap();
        conn.execute_batch("ROLLBACK;").unwrap();
        assert!(!journal_path.exists());
    }
    fs::copy(work.join("journal.bak"), &journal_path).unwrap();

    let warnings = recovery::recover_orphans(&work_root, None, &root.join("recovered"));

    assert_eq!(warnings.len(), 1, "{warnings:?}");
    assert!(
        warnings[0].contains("已从崩溃会话恢复工程"),
        "{}",
        warnings[0]
    );
    assert!(!work.exists(), "工作目录应在恢复后删除");
    assert!(target.is_file());
}

#[test]
fn recovery_skips_when_target_locked() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let work_root = root.join("work");
    fs::create_dir_all(&work_root).unwrap();
    let target = root.join("busy.ddproj");
    let work = residual_work_dir(&work_root, "uuid-busy", &target);
    let _lock = ProjectFileLock::acquire(&target).unwrap();

    let warnings = recovery::recover_orphans(&work_root, None, &root.join("recovered"));

    assert_eq!(warnings.len(), 1, "{warnings:?}");
    assert!(warnings[0].contains("目标工程忙碌"), "{}", warnings[0]);
    assert!(work.exists());
}

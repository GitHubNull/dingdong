use std::path::Path;
use std::sync::Arc;

use chrono::Local;
use serde_json::json;

use crate::db::Db;
use crate::events::EventSink;

use super::backup::BackupOutcome;
use super::bootstrap;
use super::format::{ProjectManifest, ProjectMetadata};
use super::layout::{default_temp_dir, work_root};
use super::manager::ProjectService;
use super::open;
use super::settings::ProjectSettingsStore;
use super::state_file::RepeaterStateFile;

fn sink() -> EventSink {
    Arc::new(|_: &'static str, _: serde_json::Value| {})
}

fn settings_store(root: &Path) -> Arc<ProjectSettingsStore> {
    Arc::new(ProjectSettingsStore::load(
        root.join("config").join("projects.yaml"),
    ))
}

fn new_manifest(name: &str, temporary: bool) -> ProjectManifest {
    ProjectManifest::new(ProjectMetadata::new(
        name.to_string(),
        String::new(),
        String::new(),
        String::new(),
        temporary,
        Local::now(),
    ))
}

#[test]
fn bootstrap_creates_temporary_project_in_home_directory() {
    let temp = tempfile::tempdir().unwrap();
    let app_data = temp.path().join("data-root");
    let home = temp.path().join("home");
    let config = temp.path().join("config");
    let settings = settings_store(temp.path());
    let result = bootstrap::bootstrap(&app_data, &home, &config, &settings, None).unwrap();
    assert!(result.new_temporary);
    assert!(result.work_dir.is_dir());
    assert_eq!(
        result.project_path.parent().unwrap(),
        default_temp_dir(&home).as_path()
    );
    let name = result.project_path.file_name().unwrap().to_string_lossy();
    assert!(name.ends_with(".ddproj"), "{name}");
    let expected_prefix = Local::now().format("%Y-%m%d-").to_string();
    assert!(name.starts_with(&expected_prefix), "{name}");
    assert!(result.manifest.project.temporary);
}

#[test]
fn save_reopen_and_repeater_state_round_trip() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let work = work_root(root).join("session");
    std::fs::create_dir_all(work.join("data")).unwrap();
    let db = Db::new(super::save::db_path(&work)).unwrap();
    let project_path = root.join("case.ddproj");
    let settings = settings_store(root);
    let service = ProjectService::new(
        db,
        work.clone(),
        project_path.clone(),
        new_manifest("case", false),
        Arc::clone(&settings),
        sink(),
        None,
    )
    .unwrap();

    service.save_blocking().unwrap();
    assert!(project_path.is_file());
    assert!(!project_path.with_file_name("case.ddproj.bak").exists());

    service
        .write_repeater_state(json!({"originalRequests": [], "selectedOriginalId": "1"}))
        .unwrap();
    service.save_blocking().unwrap();
    drop(service);

    let staging_root = root.join("staging");
    let prepared = open::prepare_open(&project_path, &staging_root).unwrap();
    assert_eq!(prepared.manifest.project.name, "case");
    let state = RepeaterStateFile::read(
        &prepared
            .work_dir
            .join(super::state_file::REPEATER_STATE_FILE),
    )
    .unwrap()
    .unwrap();
    assert_eq!(state.data["selectedOriginalId"], "1");
    assert!(open::validate_database(&super::save::db_path(&prepared.work_dir)).is_ok());
}

#[test]
fn normalize_project_path_collapses_repeated_extension() {
    assert_eq!(
        super::manager::normalize_project_path(std::path::PathBuf::from("/tmp/a.ddproj.ddproj")),
        std::path::PathBuf::from("/tmp/a.ddproj")
    );
    assert_eq!(
        super::manager::normalize_project_path(std::path::PathBuf::from("/tmp/a")),
        std::path::PathBuf::from("/tmp/a.ddproj")
    );
}

#[tokio::test]
async fn switch_to_replaces_database_work_dir_and_lock() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let work_a = work_root(root).join("a");
    std::fs::create_dir_all(work_a.join("data")).unwrap();
    let db_a = Db::new(super::save::db_path(&work_a)).unwrap();
    let path_a = root.join("a.ddproj");
    let service = ProjectService::new(
        db_a,
        work_a.clone(),
        path_a.clone(),
        new_manifest("a", false),
        settings_store(root),
        sink(),
        None,
    )
    .unwrap();
    service.save_blocking().unwrap();

    let path_b = root.join("b.ddproj");
    let work_b = bootstrap::create_project(
        root,
        path_b.clone(),
        "b".to_string(),
        String::new(),
        String::new(),
        String::new(),
    )
    .unwrap();
    let manifest_b = super::save::manifest_from_work_dir(&work_b).unwrap();
    let lock = super::lock::ProjectFileLock::acquire(&path_b).unwrap();
    service
        .switch_to(work_b.clone(), path_b.clone(), manifest_b, lock, None)
        .await
        .unwrap();

    assert_eq!(service.path(), path_b);
    assert_eq!(service.work_dir(), work_b);
    assert!(!work_a.exists());
    assert!(work_b.join("session.yaml").is_file());
    service.save_blocking().unwrap();
    assert!(path_b.is_file());
    assert!(path_a.is_file());
}

#[test]
fn corrupt_project_restores_from_backup() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let work = work_root(root).join("session");
    std::fs::create_dir_all(work.join("data")).unwrap();
    let db = Db::new(super::save::db_path(&work)).unwrap();
    let project_path = root.join("backup-case.ddproj");
    let settings = settings_store(root);
    let service = ProjectService::new(
        db,
        work,
        project_path.clone(),
        new_manifest("backup", false),
        settings,
        sink(),
        None,
    )
    .unwrap();
    service.save_blocking().unwrap();
    service.save_blocking().unwrap();
    drop(service);
    assert!(root.join("backup-case.ddproj.bak").is_file());
    std::fs::write(&project_path, b"not a zip").unwrap();

    let prepared = open::prepare_open(&project_path, &root.join("staging")).unwrap();
    assert_eq!(prepared.manifest.project.name, "backup");
    assert!(std::fs::read(&project_path)
        .map(|bytes| bytes.starts_with(b"PK"))
        .unwrap_or(false));
    assert!(std::fs::read_dir(root)
        .unwrap()
        .flatten()
        .any(|entry| entry.file_name().to_string_lossy().contains(".corrupt-")));
}

#[tokio::test]
async fn backup_writes_single_backup_file() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let work = work_root(root).join("session");
    std::fs::create_dir_all(work.join("data")).unwrap();
    let db = Db::new(super::save::db_path(&work)).unwrap();
    let project_path = root.join("auto-backup.ddproj");
    let service = ProjectService::new(
        db,
        work,
        project_path.clone(),
        new_manifest("auto-backup", false),
        settings_store(root),
        sink(),
        None,
    )
    .unwrap();
    service.save_blocking().unwrap();

    assert_eq!(service.backup_now().await.unwrap(), BackupOutcome::Written);
    let backup_path = root.join("auto-backup.ddproj.backup");
    assert!(backup_path.is_file());
    assert_eq!(
        std::fs::read(&backup_path).unwrap(),
        std::fs::read(&project_path).unwrap()
    );

    service
        .write_repeater_state(json!({"backupMarker": 1}))
        .unwrap();
    assert!(service.has_unsaved());
    service.backup_now().await.unwrap();
    assert!(!service.has_unsaved());
    assert_eq!(
        std::fs::read(&backup_path).unwrap(),
        std::fs::read(&project_path).unwrap()
    );
}

#[tokio::test]
async fn backup_skips_temporary_project() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let work = work_root(root).join("session");
    std::fs::create_dir_all(work.join("data")).unwrap();
    let db = Db::new(super::save::db_path(&work)).unwrap();
    let project_path = root.join("temp-case.ddproj");
    let service = ProjectService::new(
        db,
        work,
        project_path.clone(),
        new_manifest("temp-case", true),
        settings_store(root),
        sink(),
        None,
    )
    .unwrap();

    assert_eq!(
        service.backup_now().await.unwrap(),
        BackupOutcome::SkippedTemporary
    );
    assert!(!root.join("temp-case.ddproj.backup").exists());
}

#[tokio::test]
#[ignore = "manual smoke: waits ~75s for the backup tick loop"]
async fn backup_loop_smoke_runs_periodically() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    std::fs::create_dir_all(root.join("config")).unwrap();
    let project_path = root.join("smoke.ddproj");
    let work = bootstrap::create_project(
        root,
        project_path.clone(),
        "smoke".to_string(),
        String::new(),
        String::new(),
        String::new(),
    )
    .unwrap();
    let db = Db::new(super::save::db_path(&work)).unwrap();
    let manifest = super::save::manifest_from_work_dir(&work).unwrap();
    let settings = settings_store(root);
    let mut user = settings.snapshot();
    user.backup_enabled = true;
    user.backup_interval_seconds = super::settings::MIN_BACKUP_INTERVAL_SECONDS;
    settings.replace(user).unwrap();
    let service = ProjectService::new(
        db,
        work,
        project_path.clone(),
        manifest,
        Arc::clone(&settings),
        sink(),
        None,
    )
    .unwrap();
    service.save_blocking().unwrap();
    let backup = root.join("smoke.ddproj.backup");
    assert!(!backup.exists());
    let handle = Arc::clone(&service);
    let loop_task = tokio::spawn(handle.backup_loop());
    tokio::time::sleep(std::time::Duration::from_secs(75)).await;
    loop_task.abort();
    assert!(backup.is_file(), "backup was not created by the tick loop");
    assert_eq!(
        std::fs::read(&backup).unwrap(),
        std::fs::read(&project_path).unwrap()
    );
}

#[test]
fn project_lock_rejects_second_instance() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let work = work_root(root).join("session");
    std::fs::create_dir_all(work.join("data")).unwrap();
    let db = Db::new(super::save::db_path(&work)).unwrap();
    let project_path = root.join("locked.ddproj");
    let settings = settings_store(root);
    let _first = ProjectService::new(
        db,
        work,
        project_path.clone(),
        new_manifest("locked", false),
        settings,
        sink(),
        None,
    )
    .unwrap();
    let error = match ProjectService::new(
        Db::new(root.join("second").join("dingdong.db")).unwrap(),
        root.join("second"),
        project_path,
        new_manifest("locked", false),
        settings_store(root),
        sink(),
        None,
    ) {
        Ok(_) => panic!("second project service must fail to acquire the lock"),
        Err(error) => error,
    };
    assert!(error.contains("另一个叮咚实例"), "{error}");
}

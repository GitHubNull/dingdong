use std::fs;
use std::path::{Path, PathBuf};

use chrono::Local;

use crate::db::Db;
use crate::utils::config_io::write_yaml_atomic;

use super::format::{ProjectManifest, ProjectMetadata};
use super::layout::{
    ensure_private_dir, fallback_temp_dir, render_temp_project_name, session_path,
    unique_temp_project_path, work_dir, work_root, write_session, SessionFile,
    DEFAULT_TEMP_NAME_TEMPLATE,
};
use super::lock;
use super::open;
use super::pending;
use super::recovery;
use super::save;
use super::settings::ProjectSettingsStore;

pub struct BootstrapResult {
    pub work_dir: PathBuf,
    pub project_path: PathBuf,
    pub manifest: ProjectManifest,
    pub warning: Option<String>,
    pub resume_proxy: bool,
    pub resume_intercept: bool,
    pub new_temporary: bool,
}

pub fn bootstrap(
    app_data: &Path,
    home: &Path,
    config_dir: &Path,
    settings: &ProjectSettingsStore,
    legacy_db: Option<&Path>,
) -> Result<BootstrapResult, String> {
    let work_root = work_root(app_data);
    ensure_private_dir(&work_root)?;
    lock::sweep_stale_locks(&settings.effective_temp_dir(home));
    let mut warnings = Vec::new();
    let pending = match pending::load(config_dir) {
        Ok(pending) => pending,
        Err(error) => {
            pending::remove(config_dir);
            warnings.push(format!("待打开工程记录损坏: {error}"));
            None
        }
    };
    let mut skip_work_dir = None;
    if let Some(pending) = pending {
        let target = pending.project_path();
        let prepared = pending.prepared_work_dir();
        let opened = match prepared
            .as_ref()
            .filter(|work_dir| session_path(work_dir).is_file())
        {
            Some(work_dir) => {
                open::load_prepared(work_dir, &target).map(|manifest| (work_dir.clone(), manifest))
            }
            None => open::prepare_open(&target, &work_root)
                .map(|prepared| (prepared.work_dir, prepared.manifest)),
        };
        match opened {
            Ok((work_dir, manifest)) => {
                pending::remove(config_dir);
                let recovered = recovery::recover_orphans(
                    &work_root,
                    Some(&work_dir),
                    &settings.effective_temp_dir(home),
                );
                warnings.extend(recovered);
                return Ok(BootstrapResult {
                    work_dir,
                    project_path: target,
                    manifest,
                    warning: join_warnings(warnings),
                    resume_proxy: pending.resume_proxy,
                    resume_intercept: pending.resume_intercept,
                    new_temporary: false,
                });
            }
            Err(error) => {
                pending::remove(config_dir);
                warnings.push(format!("打开待处理工程失败，已回到临时工程: {error}"));
                skip_work_dir = prepared;
            }
        }
    }
    let recovered = recovery::recover_orphans(
        &work_root,
        skip_work_dir.as_deref(),
        &settings.effective_temp_dir(home),
    );
    warnings.extend(recovered);
    let (work_dir, project_path, manifest) =
        create_temporary(app_data, home, settings, legacy_db, &mut warnings)?;
    Ok(BootstrapResult {
        work_dir,
        project_path,
        manifest,
        warning: join_warnings(warnings),
        resume_proxy: false,
        resume_intercept: false,
        new_temporary: true,
    })
}

fn create_temporary(
    app_data: &Path,
    home: &Path,
    settings: &ProjectSettingsStore,
    legacy_db: Option<&Path>,
    warnings: &mut Vec<String>,
) -> Result<(PathBuf, PathBuf, ProjectManifest), String> {
    let snapshot = settings.snapshot();
    let configured_dir = snapshot.effective_temp_dir(home);
    let temp_dir = match ensure_private_dir(&configured_dir) {
        Ok(()) => configured_dir,
        Err(error) => {
            let fallback = fallback_temp_dir(app_data);
            ensure_private_dir(&fallback)?;
            warnings.push(format!(
                "临时工程目录不可用，已回退 {}: {error}",
                fallback.display()
            ));
            fallback
        }
    };
    let template = snapshot.effective_template();
    let now = Local::now();
    let rendered = render_temp_project_name(template, now).unwrap_or_else(|error| {
        warnings.push(format!("文件名模板无效，已使用默认模板: {error}"));
        render_temp_project_name(DEFAULT_TEMP_NAME_TEMPLATE, now)
            .expect("default temporary project template must be valid")
    });
    let project_path = unique_temp_project_path(&temp_dir, template, now)
        .or_else(|_| unique_temp_project_path(&temp_dir, DEFAULT_TEMP_NAME_TEMPLATE, now))?;
    let id = uuid::Uuid::new_v4().to_string();
    let work = work_dir(app_data, &id);
    ensure_private_dir(&work)?;
    fs::create_dir_all(work.join("data"))
        .map_err(|error| format!("创建工程数据目录失败: {error}"))?;
    if let Some(legacy) = legacy_db.filter(|path| path.is_file()) {
        if !snapshot.legacy_database_imported {
            let target = work.join("data").join("dingdong.db");
            match crate::db::import::copy_database(legacy, &target) {
                Ok(()) => {
                    if let Err(error) = settings.mark_legacy_imported() {
                        warnings.push(format!("旧数据库已导入，但记录迁移状态失败: {error}"));
                    }
                }
                Err(error) => warnings.push(format!("旧数据库导入失败，已创建空工程: {error}")),
            }
        }
    }
    let manifest = ProjectManifest::new(ProjectMetadata::new(
        rendered,
        String::new(),
        String::new(),
        String::new(),
        true,
        now,
    ));
    write_manifest(&work, &manifest)?;
    let session = SessionFile::new(&project_path, true, manifest.project.start_time.clone());
    write_session(&work, &session)?;
    Ok((work, project_path, manifest))
}

pub fn create_project(
    app_data: &Path,
    project_path: PathBuf,
    name: String,
    description: String,
    client: String,
    operator: String,
) -> Result<PathBuf, String> {
    let project_path = super::manager::normalize_project_path(project_path);
    if project_path.exists() {
        return Err(format!("目标工程已存在: {}", project_path.display()));
    }
    if let Some(parent) = project_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("创建工程目录 {} 失败: {error}", parent.display()))?;
    }
    let work_root = work_root(app_data);
    ensure_private_dir(&work_root)?;
    let id = uuid::Uuid::new_v4().to_string();
    let work = work_root.join(&id);
    ensure_private_dir(&work)?;
    fs::create_dir_all(work.join("data"))
        .map_err(|error| format!("创建工程数据目录失败: {error}"))?;
    let result = (|| -> Result<PathBuf, String> {
        let db = Db::new(save::db_path(&work))?;
        drop(db);
        let manifest = ProjectManifest::new(ProjectMetadata::new(
            name,
            description,
            client,
            operator,
            false,
            Local::now(),
        ));
        manifest.project.validate()?;
        write_manifest(&work, &manifest)?;
        let session = SessionFile::new(&project_path, false, manifest.project.start_time.clone());
        write_session(&work, &session)?;
        let _saved = save::pack_work_dir(&work, &manifest, &project_path, false)?;
        Ok(work.clone())
    })();
    if result.is_err() {
        let _ = fs::remove_dir_all(&work);
    }
    result
}

fn write_manifest(work_dir: &Path, manifest: &ProjectManifest) -> Result<(), String> {
    write_yaml_atomic(&work_dir.join("project.yaml"), manifest)
        .map_err(|error| format!("写入 project.yaml 失败: {error}"))
}

fn join_warnings(warnings: Vec<String>) -> Option<String> {
    if warnings.is_empty() {
        None
    } else {
        Some(warnings.join("; "))
    }
}

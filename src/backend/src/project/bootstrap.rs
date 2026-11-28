use std::fs;
use std::path::{Path, PathBuf};

use chrono::Local;

use crate::db::Db;
use crate::utils::config_io::write_yaml_atomic;

use super::format::{ProjectManifest, ProjectMetadata};
use super::layout::{
    ensure_private_dir, fallback_temp_dir, render_temp_project_name, unique_temp_project_path,
    work_dir, work_root, write_session, SessionFile, DEFAULT_TEMP_NAME_TEMPLATE,
};
use super::lock;
use super::recovery;
use super::save;
use super::settings::ProjectSettingsStore;

pub struct BootstrapResult {
    pub work_dir: PathBuf,
    pub project_path: PathBuf,
    pub manifest: ProjectManifest,
    pub warning: Option<String>,
    pub new_temporary: bool,
}

pub fn bootstrap(
    app_data: &Path,
    home: &Path,
    settings: &ProjectSettingsStore,
) -> Result<BootstrapResult, String> {
    let work_root = work_root(app_data);
    ensure_private_dir(&work_root)?;
    lock::sweep_stale_locks(&settings.effective_temp_dir(home));
    let mut warnings = Vec::new();
    let recovered = recovery::recover_orphans(&work_root, None, &settings.effective_temp_dir(home));
    warnings.extend(recovered);
    let (work_dir, project_path, manifest) =
        create_temporary(app_data, home, settings, &mut warnings)?;
    Ok(BootstrapResult {
        work_dir,
        project_path,
        manifest,
        warning: join_warnings(warnings),
        new_temporary: true,
    })
}

fn create_temporary(
    app_data: &Path,
    home: &Path,
    settings: &ProjectSettingsStore,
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

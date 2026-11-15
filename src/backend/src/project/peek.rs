use std::fs;
use std::path::Path;

use chrono::{DateTime, Local};

use crate::dto::ProjectFilePeekDto;

use super::archive::read_manifest_from_zip;
use super::format::format_local;

/// 只读预览工程文件元数据：任何失败都不抛出，错误放 `error` 字段并保留已得到的文件信息。
pub fn peek_project_file(path: &Path) -> ProjectFilePeekDto {
    let mut dto = ProjectFilePeekDto {
        path: path.to_string_lossy().to_string(),
        name: String::new(),
        description: String::new(),
        client: String::new(),
        operator: String::new(),
        tags: Vec::new(),
        temporary: false,
        start_time: String::new(),
        updated_at: String::new(),
        last_opened_at: None,
        revision: 0,
        format_version: 0,
        schema_version: 0,
        app_version: String::new(),
        file_size_bytes: None,
        file_modified_at: None,
        error: None,
    };
    match fs::metadata(path) {
        Ok(metadata) => {
            dto.file_size_bytes = Some(metadata.len());
            if let Ok(modified) = metadata.modified() {
                dto.file_modified_at = Some(format_local(DateTime::<Local>::from(modified)));
            }
        }
        Err(error) => {
            dto.error = Some(format!("读取工程文件失败: {error}"));
            return dto;
        }
    }
    match read_manifest_from_zip(path) {
        Ok((manifest, _)) => {
            let project = manifest.project;
            dto.name = project.name;
            dto.description = project.description;
            dto.client = project.client;
            dto.operator = project.operator;
            dto.tags = project.tags;
            dto.temporary = project.temporary;
            dto.start_time = project.start_time;
            dto.updated_at = project.updated_at;
            dto.last_opened_at = project.last_opened_at;
            dto.revision = project.revision;
            dto.format_version = manifest.format_version;
            dto.schema_version = manifest.schema_version;
            dto.app_version = manifest.app_version;
        }
        Err(error) => {
            dto.error = Some(error);
        }
    }
    dto
}

#[cfg(test)]
mod tests {
    use super::super::archive::{
        build_manifest_files, pack_project_with_progress, sha256_hex, PackFile,
    };
    use super::super::format::ProjectManifest;
    use super::super::format::ProjectMetadata;
    use super::*;
    use chrono::Local;

    fn sample_manifest(name: &str, temporary: bool) -> ProjectManifest {
        let mut manifest = ProjectManifest::new(ProjectMetadata::new(
            name.to_string(),
            "desc".to_string(),
            "client".to_string(),
            "op".to_string(),
            temporary,
            Local::now(),
        ));
        manifest.files = build_manifest_files(&[], sha256_hex(b"sqlite"), 7);
        manifest
    }

    fn pack(manifest: &ProjectManifest, target: &Path) {
        let db = target.with_extension("db");
        fs::write(&db, b"sqlite").unwrap();
        pack_project_with_progress(manifest, &[] as &[PackFile], &db, target, &|_| {}).unwrap();
    }

    #[test]
    fn peek_valid_project_returns_manifest_and_file_stats() {
        let temp = tempfile::tempdir().unwrap();
        let target = temp.path().join("demo.ddproj");
        pack(&sample_manifest("demo", true), &target);
        let dto = peek_project_file(&target);
        assert_eq!(dto.name, "demo", "error={:?}", dto.error);
        assert_eq!(dto.description, "desc");
        assert_eq!(dto.client, "client");
        assert_eq!(dto.operator, "op");
        assert!(dto.temporary);
        assert!(!dto.start_time.is_empty());
        assert!(!dto.updated_at.is_empty());
        assert_eq!(dto.revision, 1);
        assert_eq!(dto.format_version, 1);
        assert!(dto.app_version.contains('.'));
        assert!(dto.file_size_bytes.unwrap() > 0);
        assert!(dto.file_modified_at.is_some());
        assert!(dto.error.is_none());
    }

    #[test]
    fn peek_missing_file_reports_error_without_stats() {
        let temp = tempfile::tempdir().unwrap();
        let dto = peek_project_file(&temp.path().join("missing.ddproj"));
        assert!(dto.error.is_some());
        assert!(dto.file_size_bytes.is_none());
        assert!(dto.file_modified_at.is_none());
        assert_eq!(dto.name, "");
    }

    #[test]
    fn peek_non_zip_keeps_file_stats_and_reports_error() {
        let temp = tempfile::tempdir().unwrap();
        let target = temp.path().join("broken.ddproj");
        fs::write(&target, b"not a zip").unwrap();
        let dto = peek_project_file(&target);
        assert!(dto.error.is_some());
        assert_eq!(dto.file_size_bytes, Some(9));
        assert!(dto.file_modified_at.is_some());
        assert_eq!(dto.name, "");
    }
}

use std::collections::{BTreeMap, HashSet};

use chrono::{DateTime, FixedOffset, Local, SecondsFormat};
use serde::{Deserialize, Serialize};

use crate::db::schema::SCHEMA_VERSION;

pub const FORMAT_NAME: &str = "dingdong-project";
pub const FORMAT_VERSION: u32 = 1;
pub const FILE_EXTENSION: &str = "ddproj";
pub const CHECKSUM_ALGORITHM: &str = "sha256";
const MAX_NAME_BYTES: usize = 200;
const MAX_DESCRIPTION_BYTES: usize = 4096;
const MAX_PARTY_BYTES: usize = 256;
const MAX_TAG_BYTES: usize = 64;
const MAX_TAGS: usize = 32;
const MAX_PATH_BYTES: usize = 512;
const MAX_REVISION: u64 = 1_000_000_000;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectManifest {
    pub format: String,
    pub format_version: u32,
    pub schema_version: u32,
    pub app_version: String,
    pub checksum_algorithm: String,
    pub project: ProjectMetadata,
    #[serde(default)]
    pub files: Vec<PackedFile>,
    #[serde(flatten)]
    pub extra: BTreeMap<String, serde_yaml::Value>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectMetadata {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub client: String,
    #[serde(default)]
    pub operator: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub temporary: bool,
    pub start_time: String,
    pub updated_at: String,
    #[serde(default)]
    pub last_opened_at: Option<String>,
    #[serde(default = "default_revision")]
    pub revision: u64,
    #[serde(flatten)]
    pub extra: BTreeMap<String, serde_yaml::Value>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackedFile {
    pub path: String,
    pub sha256: String,
    pub size: u64,
}

impl ProjectManifest {
    pub fn new(project: ProjectMetadata) -> Self {
        Self {
            format: FORMAT_NAME.to_string(),
            format_version: FORMAT_VERSION,
            schema_version: SCHEMA_VERSION as u32,
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            checksum_algorithm: CHECKSUM_ALGORITHM.to_string(),
            project,
            files: Vec::new(),
            extra: BTreeMap::new(),
        }
    }

    pub fn parse(bytes: &[u8]) -> Result<Self, String> {
        let manifest: Self =
            serde_yaml::from_slice(bytes).map_err(|error| format!("解析工程清单失败: {error}"))?;
        manifest.validate()?;
        Ok(manifest)
    }

    pub fn serialize(&self) -> Result<String, String> {
        serde_yaml::to_string(self).map_err(|error| format!("序列化工程清单失败: {error}"))
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.format != FORMAT_NAME {
            return Err(format!("不是叮咚工程文件（format={}）", self.format));
        }
        if self.format_version > FORMAT_VERSION {
            return Err(format!(
                "工程文件格式版本 {} 高于应用支持的 {}，请升级叮咚",
                self.format_version, FORMAT_VERSION
            ));
        }
        if self.format_version == 0 {
            return Err("工程文件格式版本无效".to_string());
        }
        if self.schema_version > SCHEMA_VERSION as u32 {
            return Err(format!(
                "工程数据库结构版本 {} 高于应用支持的 {}，请升级叮咚",
                self.schema_version, SCHEMA_VERSION
            ));
        }
        if !self
            .checksum_algorithm
            .eq_ignore_ascii_case(CHECKSUM_ALGORITHM)
        {
            return Err(format!("不支持的校验算法: {}", self.checksum_algorithm));
        }
        if self.app_version.trim().is_empty() {
            return Err("工程清单缺少 appVersion".to_string());
        }
        self.project.validate()?;
        let mut paths = HashSet::with_capacity(self.files.len());
        for file in &self.files {
            validate_project_path(&file.path)?;
            if !paths.insert(file.path.as_str()) {
                return Err(format!("工程清单包含重复文件: {}", file.path));
            }
            if file.sha256.len() != 64 || !file.sha256.chars().all(|ch| ch.is_ascii_hexdigit()) {
                return Err(format!("工程清单校验和无效: {}", file.path));
            }
        }
        if !paths.contains("data/dingdong.db") {
            return Err("工程清单缺少 data/dingdong.db".to_string());
        }
        Ok(())
    }

    pub fn touch_for_save(&mut self, now: DateTime<Local>) {
        self.project.revision = self.project.revision.saturating_add(1).min(MAX_REVISION);
        self.project.updated_at = format_local(now);
        self.app_version = env!("CARGO_PKG_VERSION").to_string();
        self.schema_version = SCHEMA_VERSION as u32;
    }

    pub fn mark_opened(&mut self, now: DateTime<Local>) {
        self.project.last_opened_at = Some(format_local(now));
    }
}

impl ProjectMetadata {
    pub fn new(
        name: String,
        description: String,
        client: String,
        operator: String,
        temporary: bool,
        now: DateTime<Local>,
    ) -> Self {
        let timestamp = format_local(now);
        Self {
            id: uuid::Uuid::new_v4().to_string(),
            name,
            description,
            client,
            operator,
            tags: Vec::new(),
            temporary,
            start_time: timestamp.clone(),
            updated_at: timestamp.clone(),
            last_opened_at: Some(timestamp),
            revision: 1,
            extra: BTreeMap::new(),
        }
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.id.trim().is_empty() || self.id.len() > 128 {
            return Err("工程 id 无效".to_string());
        }
        let name = self.name.trim();
        if name.is_empty() {
            return Err("工程名称不能为空".to_string());
        }
        if name.len() > MAX_NAME_BYTES {
            return Err(format!("工程名称超过 {MAX_NAME_BYTES} 字节"));
        }
        if self.description.len() > MAX_DESCRIPTION_BYTES {
            return Err(format!("工程描述超过 {MAX_DESCRIPTION_BYTES} 字节"));
        }
        if self.client.len() > MAX_PARTY_BYTES || self.operator.len() > MAX_PARTY_BYTES {
            return Err(format!("委托方/测试人员名称超过 {MAX_PARTY_BYTES} 字节"));
        }
        if self.tags.len() > MAX_TAGS {
            return Err(format!("工程标签超过 {MAX_TAGS} 项"));
        }
        for tag in &self.tags {
            if tag.trim().is_empty() || tag.len() > MAX_TAG_BYTES {
                return Err("工程标签为空或过长".to_string());
            }
        }
        parse_time(&self.start_time, "开始时间")?;
        parse_time(&self.updated_at, "更新时间")?;
        if let Some(value) = &self.last_opened_at {
            parse_time(value, "最近打开时间")?;
        }
        if self.revision == 0 || self.revision > MAX_REVISION {
            return Err("工程版本号无效".to_string());
        }
        Ok(())
    }
}

pub fn validate_project_path(path: &str) -> Result<(), String> {
    if path.is_empty() || path.len() > MAX_PATH_BYTES {
        return Err("工程内文件路径为空或过长".to_string());
    }
    if path == "project.yaml" {
        return Err("project.yaml 不能出现在 files 列表".to_string());
    }
    if path.starts_with('/') || path.contains('\\') || path.contains('\0') {
        return Err(format!("工程内文件路径无效: {path}"));
    }
    for segment in path.split('/') {
        if segment.is_empty() || segment == "." || segment == ".." {
            return Err(format!("工程内文件路径无效: {path}"));
        }
        if segment
            .chars()
            .any(|ch| ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '|' | '?' | '*'))
            || segment.ends_with(' ')
            || segment.ends_with('.')
        {
            return Err(format!("工程内文件路径包含跨平台非法字符: {path}"));
        }
    }
    Ok(())
}

pub fn format_local(now: DateTime<Local>) -> String {
    now.to_rfc3339_opts(SecondsFormat::Secs, false)
}

fn parse_time(value: &str, label: &str) -> Result<DateTime<FixedOffset>, String> {
    DateTime::parse_from_rfc3339(value)
        .map_err(|error| format!("{label}不是有效 RFC3339 时间: {error}"))
}

fn default_revision() -> u64 {
    1
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn now() -> DateTime<Local> {
        Local
            .with_ymd_and_hms(2026, 11, 14, 16, 7, 12)
            .single()
            .unwrap()
    }

    fn sample_manifest() -> ProjectManifest {
        let mut manifest = ProjectManifest::new(ProjectMetadata::new(
            "demo".to_string(),
            String::new(),
            String::new(),
            String::new(),
            true,
            now(),
        ));
        manifest.files.push(PackedFile {
            path: "data/dingdong.db".to_string(),
            sha256: "a".repeat(64),
            size: 10,
        });
        manifest
    }

    #[test]
    fn manifest_round_trips_yaml() {
        let manifest = sample_manifest();
        manifest.validate().unwrap();
        let yaml = manifest.serialize().unwrap();
        assert!(yaml.contains("format: dingdong-project"));
        let parsed = ProjectManifest::parse(yaml.as_bytes()).unwrap();
        assert_eq!(parsed.project.name, "demo");
        assert_eq!(parsed.files.len(), 1);
    }

    #[test]
    fn rejects_newer_format_and_missing_database() {
        let mut manifest = sample_manifest();
        manifest.format_version = FORMAT_VERSION + 1;
        assert!(manifest.validate().unwrap_err().contains("高于"));

        let mut manifest = sample_manifest();
        manifest.files.clear();
        assert!(manifest
            .validate()
            .unwrap_err()
            .contains("data/dingdong.db"));
    }

    #[test]
    fn rejects_unsafe_paths_and_duplicates() {
        let mut manifest = sample_manifest();
        manifest.files.push(PackedFile {
            path: "../evil".to_string(),
            sha256: "b".repeat(64),
            size: 1,
        });
        assert!(manifest.validate().is_err());

        let mut manifest = sample_manifest();
        manifest.files.push(manifest.files[0].clone());
        assert!(manifest.validate().unwrap_err().contains("重复"));
    }

    #[test]
    fn validates_metadata_limits() {
        let mut manifest = sample_manifest();
        manifest.project.name = " ".to_string();
        assert!(manifest.validate().is_err());
        manifest.project.name = "ok".to_string();
        manifest.project.tags = vec![" ".to_string()];
        assert!(manifest.validate().is_err());
    }
}

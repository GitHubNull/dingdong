use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;

use sha2::{Digest, Sha256};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::utils::config_io::write_bytes_atomic;

use super::archive_files::MAX_ENTRIES;
use super::format::{PackedFile, ProjectManifest};
use super::layout::set_private_file;

pub use super::archive_files::collect_work_files;
use super::archive_files::file_limit;

const MANIFEST_ENTRY: &str = "project.yaml";
pub(super) const DB_ENTRY: &str = "data/dingdong.db";
const MAX_MANIFEST_BYTES: u64 = 1024 * 1024;

pub struct PackFile {
    pub path: String,
    pub bytes: Vec<u8>,
}

pub fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    format!("{:x}", hasher.finalize())
}

pub fn sha256_file(path: &Path) -> Result<(String, u64), String> {
    let mut file =
        File::open(path).map_err(|error| format!("读取快照 {} 失败: {error}", path.display()))?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0_u8; 64 * 1024];
    let mut total = 0_u64;
    loop {
        let read = file
            .read(&mut buffer)
            .map_err(|error| format!("读取快照 {} 失败: {error}", path.display()))?;
        if read == 0 {
            break;
        }
        total += read as u64;
        hasher.update(&buffer[..read]);
    }
    Ok((format!("{:x}", hasher.finalize()), total))
}

pub fn build_manifest_files(files: &[PackFile], db_hash: String, db_size: u64) -> Vec<PackedFile> {
    let mut packed: Vec<PackedFile> = files
        .iter()
        .map(|file| PackedFile {
            path: file.path.clone(),
            sha256: sha256_hex(&file.bytes),
            size: file.bytes.len() as u64,
        })
        .collect();
    packed.push(PackedFile {
        path: DB_ENTRY.to_string(),
        sha256: db_hash,
        size: db_size,
    });
    packed.sort_by(|a, b| a.path.cmp(&b.path));
    packed
}

pub fn pack_project_with_progress(
    manifest: &ProjectManifest,
    files: &[PackFile],
    db_snapshot: &Path,
    target: &Path,
    progress: &dyn Fn(u8),
) -> Result<(), String> {
    progress(0);
    let parent = target
        .parent()
        .ok_or_else(|| format!("工程路径 {} 没有父目录", target.display()))?;
    fs::create_dir_all(parent)
        .map_err(|error| format!("创建工程目录 {} 失败: {error}", parent.display()))?;
    let file_name = target
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| format!("无效的工程路径: {}", target.display()))?;
    let temporary = parent.join(format!(".{file_name}.{}.tmp", std::process::id()));
    let _ = fs::remove_file(&temporary);
    let result = (|| -> Result<(), String> {
        let file = File::create(&temporary)
            .map_err(|error| format!("创建临时工程 {} 失败: {error}", temporary.display()))?;
        let mut writer = ZipWriter::new(file);
        let options = SimpleFileOptions::default()
            .compression_method(CompressionMethod::Deflated)
            .unix_permissions(0o600);
        let manifest_yaml = manifest.serialize()?;
        writer
            .start_file(MANIFEST_ENTRY, options)
            .map_err(|error| format!("写入工程清单失败: {error}"))?;
        writer
            .write_all(manifest_yaml.as_bytes())
            .map_err(|error| format!("写入工程清单失败: {error}"))?;
        progress(10);
        for file in files {
            if file.path == MANIFEST_ENTRY || file.path == DB_ENTRY {
                return Err(format!("工程文件路径冲突: {}", file.path));
            }
            writer
                .start_file(&file.path, options)
                .map_err(|error| format!("写入工程文件 {} 失败: {error}", file.path))?;
            writer
                .write_all(&file.bytes)
                .map_err(|error| format!("写入工程文件 {} 失败: {error}", file.path))?;
        }
        writer
            .start_file(DB_ENTRY, options)
            .map_err(|error| format!("写入工程数据库失败: {error}"))?;
        let mut snapshot = File::open(db_snapshot)
            .map_err(|error| format!("读取数据库快照 {} 失败: {error}", db_snapshot.display()))?;
        let total = snapshot.metadata().map(|meta| meta.len()).unwrap_or(0);
        let mut copied = 0_u64;
        let mut buffer = vec![0_u8; 64 * 1024];
        let mut percent = 10_u8;
        loop {
            let read = snapshot
                .read(&mut buffer)
                .map_err(|error| format!("读取数据库快照失败: {error}"))?;
            if read == 0 {
                break;
            }
            writer
                .write_all(&buffer[..read])
                .map_err(|error| format!("写入工程数据库失败: {error}"))?;
            copied += read as u64;
            let ratio = copied
                .checked_mul(80)
                .and_then(|value| value.checked_div(total))
                .unwrap_or(80);
            let next = 10 + ratio.min(80) as u8;
            if next > percent {
                percent = next;
                progress(percent);
            }
        }
        progress(92);
        let file = writer
            .finish()
            .map_err(|error| format!("完成工程打包失败: {error}"))?;
        file.sync_all()
            .map_err(|error| format!("同步工程文件失败: {error}"))?;
        set_private_file(&temporary)?;
        atomic_replace_with_backup(&temporary, target)?;
        progress(100);
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

pub fn atomic_replace_with_backup(temporary: &Path, target: &Path) -> Result<(), String> {
    let file_name = target
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| format!("无效的工程路径: {}", target.display()))?;
    let backup = target.with_file_name(format!("{file_name}.bak"));
    if target.exists() {
        let _ = fs::remove_file(&backup);
        fs::rename(target, &backup)
            .map_err(|error| format!("备份工程 {} 失败: {error}", target.display()))?;
    }
    match fs::rename(temporary, target) {
        Ok(()) => {
            set_private_file(target)?;
            Ok(())
        }
        Err(error) => {
            if backup.exists() {
                let _ = fs::rename(&backup, target);
            }
            Err(format!("替换工程 {} 失败: {error}", target.display()))
        }
    }
}
pub fn read_manifest_from_zip(path: &Path) -> Result<(ProjectManifest, Vec<u8>), String> {
    let file = File::open(path)
        .map_err(|error| format!("打开工程文件 {} 失败: {error}", path.display()))?;
    let mut archive =
        ZipArchive::new(file).map_err(|error| format!("工程文件不是有效 ZIP: {error}"))?;
    if archive.len() > MAX_ENTRIES {
        return Err(format!("工程文件条目超过 {MAX_ENTRIES} 个"));
    }
    let entry = archive
        .by_name(MANIFEST_ENTRY)
        .map_err(|error| format!("工程缺少 project.yaml: {error}"))?;
    if entry.size() > MAX_MANIFEST_BYTES {
        return Err("project.yaml 超过 1 MiB 上限".to_string());
    }
    let mut bytes = Vec::new();
    entry
        .take(MAX_MANIFEST_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| format!("读取 project.yaml 失败: {error}"))?;
    if bytes.len() as u64 > MAX_MANIFEST_BYTES {
        return Err("project.yaml 超过 1 MiB 上限".to_string());
    }
    let manifest = ProjectManifest::parse(&bytes)?;
    Ok((manifest, bytes))
}
pub fn extract_project_with_progress(
    path: &Path,
    work_dir: &Path,
    manifest: &ProjectManifest,
    manifest_bytes: &[u8],
    progress: &dyn Fn(u8),
) -> Result<(), String> {
    progress(0);
    let file = File::open(path)
        .map_err(|error| format!("打开工程文件 {} 失败: {error}", path.display()))?;
    let mut archive =
        ZipArchive::new(file).map_err(|error| format!("工程文件不是有效 ZIP: {error}"))?;
    if archive.len() > MAX_ENTRIES {
        return Err(format!("工程文件条目超过 {MAX_ENTRIES} 个"));
    }
    let expected: std::collections::HashSet<&str> = manifest
        .files
        .iter()
        .map(|file| file.path.as_str())
        .chain(std::iter::once(MANIFEST_ENTRY))
        .collect();
    let mut seen = std::collections::HashSet::new();
    for index in 0..archive.len() {
        let entry = archive.by_index(index).map_err(|error| error.to_string())?;
        let Some(name) = entry.enclosed_name() else {
            return Err(format!("工程包含不安全路径: {}", entry.name()));
        };
        let name = name.to_string_lossy().replace('\\', "/");
        if entry.is_dir() {
            continue;
        }
        if entry
            .unix_mode()
            .map(|mode| mode & 0o170000 == 0o120000)
            .unwrap_or(false)
        {
            return Err(format!("工程不允许符号链接: {name}"));
        }
        if !expected.contains(name.as_str()) {
            return Err(format!("工程包含未声明的文件: {name}"));
        }
        if !seen.insert(name.clone()) {
            return Err(format!("工程包含重复文件: {name}"));
        }
    }
    if !seen.contains(MANIFEST_ENTRY) {
        return Err("工程缺少 project.yaml".to_string());
    }
    if !seen.contains(DB_ENTRY) {
        return Err("工程缺少 data/dingdong.db".to_string());
    }
    write_bytes_atomic(&work_dir.join(MANIFEST_ENTRY), manifest_bytes)?;
    progress(5);
    for file in &manifest.files {
        let mut entry = archive
            .by_name(&file.path)
            .map_err(|error| format!("工程缺少文件 {}: {error}", file.path))?;
        let limit = file_limit(&file.path)?;
        if entry.size() > limit {
            return Err(format!("工程文件 {} 超过 {} 字节上限", file.path, limit));
        }
        if file.path == DB_ENTRY {
            extract_db_entry(&mut entry, &work_dir.join(DB_ENTRY), file, limit, progress)?;
        } else {
            let mut bytes = Vec::new();
            entry
                .take(limit + 1)
                .read_to_end(&mut bytes)
                .map_err(|error| format!("读取工程文件 {} 失败: {error}", file.path))?;
            verify_entry(&file.path, &bytes, file)?;
            write_bytes_atomic(&work_dir.join(&file.path), &bytes)?;
        }
    }
    progress(100);
    Ok(())
}
fn extract_db_entry<R: Read>(
    entry: &mut zip::read::ZipFile<'_, R>,
    target: &Path,
    file: &PackedFile,
    limit: u64,
    progress: &dyn Fn(u8),
) -> Result<(), String> {
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let temporary = target.with_file_name(format!(
        ".{}.{}.tmp",
        target
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("db"),
        std::process::id()
    ));
    let result = (|| -> Result<(), String> {
        let mut output =
            File::create(&temporary).map_err(|error| format!("创建数据库临时文件失败: {error}"))?;
        let mut hasher = Sha256::new();
        let mut buffer = vec![0_u8; 64 * 1024];
        let mut total = 0_u64;
        let mut percent = 5_u8;
        loop {
            let read = entry.read(&mut buffer).map_err(|error| error.to_string())?;
            if read == 0 {
                break;
            }
            total += read as u64;
            if total > limit {
                return Err("工程数据库超过 32 GiB 上限".to_string());
            }
            hasher.update(&buffer[..read]);
            output
                .write_all(&buffer[..read])
                .map_err(|error| error.to_string())?;
            let ratio = total
                .checked_mul(90)
                .and_then(|value| value.checked_div(file.size))
                .unwrap_or(90);
            let next = 5 + ratio.min(90) as u8;
            if next > percent {
                percent = next;
                progress(percent);
            }
        }
        output.sync_all().map_err(|error| error.to_string())?;
        let hash = format!("{:x}", hasher.finalize());
        if total != file.size || hash != file.sha256 {
            return Err("工程数据库校验和或大小不匹配".to_string());
        }
        set_private_file(&temporary)?;
        fs::rename(&temporary, target)
            .map_err(|error| format!("保存工程数据库 {} 失败: {error}", target.display()))
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}
fn verify_entry(path: &str, bytes: &[u8], file: &PackedFile) -> Result<(), String> {
    if bytes.len() as u64 != file.size {
        return Err(format!("工程文件 {path} 大小与清单不符"));
    }
    if sha256_hex(bytes) != file.sha256 {
        return Err(format!("工程文件 {path} 校验和不符"));
    }
    Ok(())
}

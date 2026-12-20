//! 脚本宿主编译缓存：固定胶水 + hammer API 包 + 用户 Attack() 三件套编译为长驻二进制。
//! 对标 filter_script::build，差异在 workdir 多文件与模板 build 标签剥离。

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

use sha2::{Digest, Sha256};
use tokio::process::Command;
use tokio::sync::{Mutex as AsyncMutex, Semaphore};
use tokio::time::sleep;

use crate::filter_script::{execute, exit_error};

const COMPILE_TIMEOUT: Duration = Duration::from_secs(60);
const GO_MOD: &str = "module hammer\n\ngo 1.20\n";

pub const MAIN_GO: &str = include_str!("gosrc/main.go");
pub const HAMMER_GO: &str = include_str!("gosrc/hammer/hammer.go");

static COMPILE_LIMIT: OnceLock<Semaphore> = OnceLock::new();
static HASH_LOCKS: OnceLock<Mutex<HashMap<String, Arc<AsyncMutex<()>>>>> = OnceLock::new();

/// 模板自带的 `//go:build ignore` 会把它排除在编译外，写入 workdir 前剥离。
fn sanitize_script(source: &str) -> String {
    source
        .lines()
        .filter(|line| !line.trim_start().starts_with("//go:build"))
        .collect::<Vec<_>>()
        .join("\n")
}

pub async fn ensure_binary(
    cache_dir: &Path,
    script_source: &str,
    cancel: &AtomicBool,
) -> Result<PathBuf, String> {
    let script = sanitize_script(script_source);
    let version = go_version(cancel).await?;
    let hash = cache_hash(&script, &version);
    let binary_dir = cache_dir.join("binaries");
    let binary = binary_dir.join(executable_name(&hash));
    if binary.is_file() {
        return Ok(binary);
    }

    let hash_lock = lock_for_hash(&hash);
    let _hash_guard = loop {
        check_cancelled(cancel)?;
        tokio::select! {
            guard = hash_lock.lock() => break guard,
            _ = sleep(Duration::from_millis(25)) => {}
        }
    };
    if binary.is_file() {
        return Ok(binary);
    }
    let _compile_guard = acquire_semaphore(compile_limit(), cancel).await?;
    if binary.is_file() {
        return Ok(binary);
    }
    check_cancelled(cancel)?;

    fs::create_dir_all(&binary_dir)
        .map_err(|error| format!("failed to create script cache {binary_dir:?}: {error}"))?;
    let work = cache_dir
        .join("build")
        .join(format!("{hash}-{}", std::process::id()));
    if work.exists() {
        fs::remove_dir_all(&work)
            .map_err(|error| format!("failed to clean build directory {work:?}: {error}"))?;
    }
    fs::create_dir_all(work.join("hammer"))
        .map_err(|error| format!("failed to create build directory {work:?}: {error}"))?;
    write_work_file(&work, "main.go", MAIN_GO)?;
    write_work_file(&work, "hammer/hammer.go", HAMMER_GO)?;
    write_work_file(&work, "script.go", &script)?;
    write_work_file(&work, "go.mod", GO_MOD)?;

    let temporary = binary_dir.join(format!(
        ".{}.tmp-{}",
        executable_name(&hash),
        std::process::id()
    ));
    if temporary.exists() {
        let _ = fs::remove_file(&temporary);
    }
    let result = compile(&work, &temporary, cancel).await;
    match result {
        Ok(()) => {
            if let Err(error) = fs::rename(&temporary, &binary) {
                if !binary.is_file() {
                    let _ = fs::remove_file(&temporary);
                    return Err(format!("failed to publish compiled script cache: {error}"));
                }
                let _ = fs::remove_file(&temporary);
            }
            let _ = fs::remove_dir_all(&work);
            Ok(binary)
        }
        Err(error) => {
            let _ = fs::remove_file(&temporary);
            Err(error)
        }
    }
}

fn write_work_file(work: &Path, relative: &str, content: &str) -> Result<(), String> {
    fs::write(work.join(relative), content)
        .map_err(|error| format!("failed to write {relative}: {error}"))
}

async fn go_version(cancel: &AtomicBool) -> Result<String, String> {
    // 进程内缓存：编译缓存命中路径也会经这里，逐报文 fork `go version` 不可接受；
    // Go 版本参与 cache_hash，进程重启后自动重新探测。
    static GO_VERSION: OnceLock<String> = OnceLock::new();
    if let Some(cached) = GO_VERSION.get() {
        return Ok(cached.clone());
    }
    let version = fetch_go_version(cancel).await?;
    Ok(GO_VERSION.get_or_init(|| version).clone())
}

async fn fetch_go_version(cancel: &AtomicBool) -> Result<String, String> {
    let mut command = Command::new("go");
    command.arg("version");
    let output = execute(&mut command, None, cancel, COMPILE_TIMEOUT, "go version").await?;
    if !output.status.success() {
        return Err(exit_error("go version", &output));
    }
    let version = String::from_utf8(output.stdout)
        .map_err(|_| "go version returned non-UTF-8 output".to_string())?;
    if version.trim().is_empty() {
        return Err("go version returned an empty version".to_string());
    }
    Ok(version.trim().to_string())
}

async fn compile(work: &Path, output: &Path, cancel: &AtomicBool) -> Result<(), String> {
    let mut command = Command::new("go");
    command
        .arg("build")
        .arg("-o")
        .arg(output)
        .arg(".")
        .current_dir(work)
        .env("GOPROXY", "off")
        .env("GOTOOLCHAIN", "local")
        .env("GOWORK", "off")
        .env("CGO_ENABLED", "0");
    let output = execute(
        &mut command,
        None,
        cancel,
        COMPILE_TIMEOUT,
        "Go compilation",
    )
    .await?;
    if !output.status.success() {
        return Err(exit_error("Go compilation", &output));
    }
    Ok(())
}

fn cache_hash(script: &str, go_version: &str) -> String {
    let mut hasher = Sha256::new();
    for part in [
        MAIN_GO,
        HAMMER_GO,
        script,
        go_version,
        std::env::consts::OS,
        std::env::consts::ARCH,
    ] {
        hasher.update((part.len() as u64).to_be_bytes());
        hasher.update(part.as_bytes());
    }
    format!("{:x}", hasher.finalize())
}

fn executable_name(hash: &str) -> String {
    if cfg!(windows) {
        format!("{hash}.exe")
    } else {
        hash.to_string()
    }
}

fn compile_limit() -> &'static Semaphore {
    COMPILE_LIMIT.get_or_init(|| Semaphore::new(1))
}

fn lock_for_hash(hash: &str) -> Arc<AsyncMutex<()>> {
    let locks = HASH_LOCKS.get_or_init(|| Mutex::new(HashMap::new()));
    let mut locks = locks
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    locks
        .entry(hash.to_string())
        .or_insert_with(|| Arc::new(AsyncMutex::new(())))
        .clone()
}

async fn acquire_semaphore(
    semaphore: &'static Semaphore,
    cancel: &AtomicBool,
) -> Result<tokio::sync::SemaphorePermit<'static>, String> {
    loop {
        check_cancelled(cancel)?;
        tokio::select! {
            permit = semaphore.acquire() => {
                return permit.map_err(|_| "Go compilation semaphore closed".to_string());
            }
            _ = sleep(Duration::from_millis(25)) => {}
        }
    }
}

fn check_cancelled(cancel: &AtomicBool) -> Result<(), String> {
    if cancel.load(Ordering::Relaxed) {
        Err("Go compilation cancelled".to_string())
    } else {
        Ok(())
    }
}

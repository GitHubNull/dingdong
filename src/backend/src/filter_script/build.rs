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

use super::process::{execute, exit_error};

const COMPILE_TIMEOUT: Duration = Duration::from_secs(60);
const GO_MOD: &str = "module dingdong/filterscript\n\ngo 1.20\n";

static COMPILE_LIMIT: OnceLock<Semaphore> = OnceLock::new();
static HASH_LOCKS: OnceLock<Mutex<HashMap<String, Arc<AsyncMutex<()>>>>> = OnceLock::new();

pub async fn ensure_binary(
    cache_dir: &Path,
    rendered_source: &str,
    cache_salt: &str,
    cancel: &AtomicBool,
) -> Result<PathBuf, String> {
    ensure_binary_files(cache_dir, rendered_source, &[], cache_salt, cancel).await
}

pub async fn ensure_binary_files(
    cache_dir: &Path,
    rendered_source: &str,
    extra_files: &[(String, String)],
    cache_salt: &str,
    cancel: &AtomicBool,
) -> Result<PathBuf, String> {
    validate_extra_files(extra_files)?;
    let version = go_version(cancel).await?;
    let hash = cache_hash(rendered_source, extra_files, cache_salt, &version);
    let binary_dir = cache_dir.join("binaries");
    let binary = binary_dir.join(executable_name(&hash));
    if binary.is_file() {
        return Ok(binary);
    }

    let hash_lock = lock_for_hash(&hash);
    let _hash_guard = acquire_mutex(&hash_lock, cancel).await?;
    if binary.is_file() {
        return Ok(binary);
    }
    let _compile_guard = acquire_semaphore(compile_limit(), cancel, "Go compilation").await?;
    if binary.is_file() {
        return Ok(binary);
    }
    check_cancelled(cancel, "Go compilation")?;

    fs::create_dir_all(&binary_dir).map_err(|error| {
        format!(
            "failed to create script cache {}: {error}",
            binary_dir.display()
        )
    })?;
    let work = cache_dir
        .join("build")
        .join(format!("{}-{}", hash, std::process::id()));
    if work.exists() {
        fs::remove_dir_all(&work).map_err(|error| {
            format!(
                "failed to clean build directory {}: {error}",
                work.display()
            )
        })?;
    }
    fs::create_dir_all(&work).map_err(|error| {
        format!(
            "failed to create build directory {}: {error}",
            work.display()
        )
    })?;
    fs::write(work.join("main.go"), rendered_source)
        .map_err(|error| format!("failed to write generated Go runner: {error}"))?;
    fs::write(work.join("go.mod"), GO_MOD)
        .map_err(|error| format!("failed to write generated go.mod: {error}"))?;
    for (name, contents) in extra_files {
        fs::write(work.join(name), contents)
            .map_err(|error| format!("failed to write companion source {name}: {error}"))?;
    }

    let temporary = binary_dir.join(format!(
        ".{}.tmp-{}",
        executable_name(&hash),
        std::process::id()
    ));
    if temporary.exists() {
        fs::remove_file(&temporary)
            .map_err(|error| format!("failed to remove stale build output: {error}"))?;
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

fn validate_extra_files(extra_files: &[(String, String)]) -> Result<(), String> {
    for (name, _) in extra_files {
        if name.is_empty()
            || !name.ends_with(".go")
            || name.contains('/')
            || name.contains('\\')
            || name.contains("..")
            || name.eq_ignore_ascii_case("main.go")
        {
            return Err(format!("invalid companion Go file name {name:?}"));
        }
    }
    Ok(())
}

fn cache_hash(
    rendered_source: &str,
    extra_files: &[(String, String)],
    cache_salt: &str,
    go_version: &str,
) -> String {
    let mut hasher = Sha256::new();
    for part in [
        rendered_source,
        cache_salt,
        go_version,
        std::env::consts::OS,
        std::env::consts::ARCH,
    ] {
        hasher.update((part.len() as u64).to_be_bytes());
        hasher.update(part.as_bytes());
    }
    let mut companions: Vec<&(String, String)> = extra_files.iter().collect();
    companions.sort_by(|left, right| left.0.cmp(&right.0));
    for (name, contents) in companions {
        hasher.update((name.len() as u64).to_be_bytes());
        hasher.update(name.as_bytes());
        hasher.update((contents.len() as u64).to_be_bytes());
        hasher.update(contents.as_bytes());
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

async fn acquire_mutex<'a>(
    mutex: &'a AsyncMutex<()>,
    cancel: &AtomicBool,
) -> Result<tokio::sync::MutexGuard<'a, ()>, String> {
    loop {
        check_cancelled(cancel, "Go compilation")?;
        tokio::select! {
            guard = mutex.lock() => return Ok(guard),
            _ = sleep(Duration::from_millis(25)) => {}
        }
    }
}

async fn acquire_semaphore(
    semaphore: &'static Semaphore,
    cancel: &AtomicBool,
    operation: &str,
) -> Result<tokio::sync::SemaphorePermit<'static>, String> {
    loop {
        check_cancelled(cancel, operation)?;
        tokio::select! {
            permit = semaphore.acquire() => {
                return permit.map_err(|_| format!("{operation} semaphore closed"));
            }
            _ = sleep(Duration::from_millis(25)) => {}
        }
    }
}

fn check_cancelled(cancel: &AtomicBool, operation: &str) -> Result<(), String> {
    if cancel.load(Ordering::Relaxed) {
        Err(format!("{operation} cancelled"))
    } else {
        Ok(())
    }
}

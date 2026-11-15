use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::ChildStdin;
use tokio::sync::oneshot;

use super::logbuf::LogBuffer;
use super::manifest::PluginManifest;
use super::model::PluginLogEntry;
use super::protocol::PluginFrame;
use crate::events::{EventSink, PLUGIN_OUTPUT};

pub const READY_ID: u64 = 0;
const MAX_LINE_BYTES: usize = 32 * 1024 * 1024;
const MAX_STDERR_LINE: usize = 4 * 1024;

pub type PendingMap = Arc<Mutex<HashMap<u64, oneshot::Sender<PluginFrame>>>>;

pub async fn write_line(stdin: &mut ChildStdin, bytes: &[u8]) -> Result<(), String> {
    stdin
        .write_all(bytes)
        .await
        .map_err(|error| format!("stdin write failed: {error}"))?;
    stdin
        .write_all(b"\n")
        .await
        .map_err(|error| format!("stdin write failed: {error}"))?;
    stdin
        .flush()
        .await
        .map_err(|error| format!("stdin flush failed: {error}"))?;
    Ok(())
}

pub fn validate_hooks(manifest: &PluginManifest, hooks: &[String]) -> Result<(), String> {
    let mut expected = manifest.hook_names();
    let mut actual = hooks.to_vec();
    expected.sort();
    actual.sort();
    if expected != actual {
        return Err(format!(
            "plugin {} reported hooks {actual:?}, manifest declares {expected:?}",
            manifest.name
        ));
    }
    Ok(())
}

#[allow(clippy::too_many_arguments)]
pub fn spawn_stdout_reader(
    stdout: tokio::process::ChildStdout,
    pending: PendingMap,
    logbuf: Arc<Mutex<LogBuffer>>,
    emit: EventSink,
    plugin_id: String,
    alive: Arc<AtomicBool>,
    stopping: Arc<AtomicBool>,
) {
    tokio::spawn(async move {
        let mut lines = BufReader::new(stdout);
        let mut line = String::new();
        loop {
            line.clear();
            let read = match lines.read_line(&mut line).await {
                Ok(read) => read,
                Err(_) => break,
            };
            if read == 0 {
                break;
            }
            if line.len() > MAX_LINE_BYTES {
                push_log(
                    &logbuf,
                    &emit,
                    &plugin_id,
                    "runtime",
                    "error",
                    "plugin output line exceeded the size limit",
                );
                break;
            }
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            match serde_json::from_str::<PluginFrame>(trimmed) {
                Ok(PluginFrame::Log { level, message }) => {
                    push_log(&logbuf, &emit, &plugin_id, "stdout", &level, &message);
                }
                Ok(frame @ (PluginFrame::Ready { .. } | PluginFrame::Result(_))) => {
                    let id = match &frame {
                        PluginFrame::Ready { .. } => READY_ID,
                        PluginFrame::Result(result) => result.id,
                        PluginFrame::Log { .. } => unreachable!(),
                    };
                    let sender = pending
                        .lock()
                        .unwrap_or_else(|poisoned| poisoned.into_inner())
                        .remove(&id);
                    if let Some(sender) = sender {
                        let _ = sender.send(frame);
                    }
                }
                Err(error) => {
                    push_log(
                        &logbuf,
                        &emit,
                        &plugin_id,
                        "runtime",
                        "error",
                        &format!("invalid plugin output: {error}"),
                    );
                }
            }
        }
        alive.store(false, Ordering::Relaxed);
        pending
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clear();
        if !stopping.load(Ordering::Relaxed) {
            push_log(
                &logbuf,
                &emit,
                &plugin_id,
                "runtime",
                "error",
                "plugin process exited unexpectedly",
            );
        }
    });
}

pub fn spawn_stderr_reader(
    stderr: tokio::process::ChildStderr,
    logbuf: Arc<Mutex<LogBuffer>>,
    emit: EventSink,
    plugin_id: String,
) {
    tokio::spawn(async move {
        let mut lines = BufReader::new(stderr);
        let mut line = String::new();
        loop {
            line.clear();
            match lines.read_line(&mut line).await {
                Ok(0) | Err(_) => break,
                Ok(_) => {
                    let trimmed = line.trim_end();
                    if trimmed.is_empty() {
                        continue;
                    }
                    let message = if trimmed.len() > MAX_STDERR_LINE {
                        &trimmed[..MAX_STDERR_LINE]
                    } else {
                        trimmed
                    };
                    push_log(&logbuf, &emit, &plugin_id, "stderr", "error", message);
                }
            }
        }
    });
}

pub fn push_log(
    logbuf: &Arc<Mutex<LogBuffer>>,
    emit: &EventSink,
    plugin_id: &str,
    stream: &str,
    level: &str,
    message: &str,
) {
    let entry: PluginLogEntry = logbuf
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .push(stream, level, message);
    (emit)(
        PLUGIN_OUTPUT,
        serde_json::json!({ "id": plugin_id, "entry": entry }),
    );
    // 插件输出/错误默认进入全局日志（与 Burp 全局 log 一致）；
    // 录制关闭时由日志系统丢弃，不另做缓存。
    // tracing 的 event! 级别必须编译期常量，按级别分发到静态宏。
    match tracing_level(level) {
        tracing::Level::ERROR => tracing::error!(
            target: "plugin_output", plugin = %plugin_id, stream = %stream, "{}", entry.message
        ),
        tracing::Level::WARN => tracing::warn!(
            target: "plugin_output", plugin = %plugin_id, stream = %stream, "{}", entry.message
        ),
        tracing::Level::DEBUG => tracing::debug!(
            target: "plugin_output", plugin = %plugin_id, stream = %stream, "{}", entry.message
        ),
        tracing::Level::TRACE => tracing::trace!(
            target: "plugin_output", plugin = %plugin_id, stream = %stream, "{}", entry.message
        ),
        _ => tracing::info!(
            target: "plugin_output", plugin = %plugin_id, stream = %stream, "{}", entry.message
        ),
    }
}

fn tracing_level(level: &str) -> tracing::Level {
    match level.to_ascii_lowercase().as_str() {
        "trace" => tracing::Level::TRACE,
        "debug" => tracing::Level::DEBUG,
        "warn" | "warning" => tracing::Level::WARN,
        "error" => tracing::Level::ERROR,
        _ => tracing::Level::INFO,
    }
}

#[cfg(test)]
mod tests {
    use super::tracing_level;

    #[test]
    fn plugin_log_levels_map_to_tracing_levels() {
        assert_eq!(tracing_level("error"), tracing::Level::ERROR);
        assert_eq!(tracing_level("WARN"), tracing::Level::WARN);
        assert_eq!(tracing_level("warning"), tracing::Level::WARN);
        assert_eq!(tracing_level("debug"), tracing::Level::DEBUG);
        assert_eq!(tracing_level("trace"), tracing::Level::TRACE);
        assert_eq!(tracing_level("info"), tracing::Level::INFO);
        assert_eq!(tracing_level("nonsense"), tracing::Level::INFO);
    }
}

use std::process::ExitStatus;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tokio::io::{AsyncRead, AsyncReadExt, AsyncWriteExt};
use tokio::process::{Child, Command};
use tokio::task::JoinHandle;
use tokio::time::{sleep, Instant};

pub const MAX_STREAM_BYTES: usize = 1024 * 1024;
const POLL_INTERVAL: Duration = Duration::from_millis(25);

pub struct CommandOutput {
    pub status: ExitStatus,
    pub stdout: Vec<u8>,
    pub stderr: Vec<u8>,
}

pub async fn execute(
    command: &mut Command,
    input: Option<Vec<u8>>,
    cancel: &AtomicBool,
    timeout: Duration,
    operation: &str,
) -> Result<CommandOutput, String> {
    command
        .stdin(if input.is_some() {
            std::process::Stdio::piped()
        } else {
            std::process::Stdio::null()
        })
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .kill_on_drop(true);
    let mut child = command
        .spawn()
        .map_err(|error| format!("failed to start {operation}: {error}"))?;
    let stdout = limited_reader(child.stdout.take().expect("piped stdout"), "stdout");
    let stderr = limited_reader(child.stderr.take().expect("piped stderr"), "stderr");
    let writer = match (input, child.stdin.take()) {
        (Some(bytes), Some(mut stdin)) => Some(tokio::spawn(async move {
            stdin
                .write_all(&bytes)
                .await
                .map_err(|error| format!("failed to write process stdin: {error}"))
        })),
        _ => None,
    };

    let status = wait_for_child(&mut child, cancel, timeout, operation).await;
    let stdout = join_reader(stdout).await;
    let stderr = join_reader(stderr).await;
    let write_result = match writer {
        Some(handle) => handle
            .await
            .map_err(|error| format!("stdin writer task failed: {error}"))?,
        None => Ok(()),
    };
    let status = status?;
    let stdout = stdout?;
    let stderr = stderr?;
    write_result?;
    Ok(CommandOutput {
        status,
        stdout,
        stderr,
    })
}

fn limited_reader<R>(reader: R, stream: &'static str) -> JoinHandle<Result<Vec<u8>, String>>
where
    R: AsyncRead + Unpin + Send + 'static,
{
    tokio::spawn(async move {
        let mut bytes = Vec::new();
        reader
            .take((MAX_STREAM_BYTES + 1) as u64)
            .read_to_end(&mut bytes)
            .await
            .map_err(|error| format!("failed to read {stream}: {error}"))?;
        if bytes.len() > MAX_STREAM_BYTES {
            return Err(format!("{stream} exceeded the 1 MiB limit"));
        }
        Ok(bytes)
    })
}

async fn join_reader(handle: JoinHandle<Result<Vec<u8>, String>>) -> Result<Vec<u8>, String> {
    handle
        .await
        .map_err(|error| format!("process output task failed: {error}"))?
}

async fn wait_for_child(
    child: &mut Child,
    cancel: &AtomicBool,
    timeout: Duration,
    operation: &str,
) -> Result<ExitStatus, String> {
    let deadline = Instant::now() + timeout;
    loop {
        if cancel.load(Ordering::Relaxed) {
            terminate(child).await;
            return Err(format!("{operation} cancelled"));
        }
        let now = Instant::now();
        if now >= deadline {
            terminate(child).await;
            return Err(format!(
                "{operation} timed out after {} seconds",
                timeout.as_secs()
            ));
        }
        let pause = (deadline - now).min(POLL_INTERVAL);
        tokio::select! {
            result = child.wait() => {
                return result.map_err(|error| format!("failed to wait for {operation}: {error}"));
            }
            _ = sleep(pause) => {}
        }
    }
}

async fn terminate(child: &mut Child) {
    if let Err(error) = child.kill().await {
        if error.kind() != std::io::ErrorKind::InvalidInput {
            let _ = child.wait().await;
        }
    }
}

pub fn exit_error(operation: &str, output: &CommandOutput) -> String {
    let stderr = String::from_utf8_lossy(&output.stderr);
    let stdout = String::from_utf8_lossy(&output.stdout);
    let detail = if !stderr.trim().is_empty() {
        stderr.trim()
    } else if !stdout.trim().is_empty() {
        stdout.trim()
    } else {
        "no diagnostic output"
    };
    format!("{operation} failed with {}: {detail}", output.status)
}

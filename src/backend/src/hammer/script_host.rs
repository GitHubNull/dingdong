//! Go 脚本宿主子进程：spawn 编译产物，stdin/stdout JSONL 双工。
//! stdout 帧：queue/log/issue/mark/vuDone/scriptDone；stdin 帧：init/response。

use std::collections::BTreeMap;
use std::path::Path;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::Deserialize;
use serde::Serialize;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use tokio::sync::mpsc;

use super::request::HammerRequest;

const MAX_LINE_BYTES: usize = 32 * 1024 * 1024;

#[derive(Debug, Clone)]
pub struct InitRequest {
    pub method: String,
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
    pub raw: String,
}

#[derive(Debug)]
pub enum ScriptEvent {
    Queue {
        id: u64,
        request: HammerRequest,
        has_callback: bool,
    },
    Log {
        level: i32,
        message: String,
    },
    Issue {
        issue_type: String,
        mark_color: String,
        mark_note: String,
    },
    Mark {
        id: u64,
        mark_color: String,
        mark_note: String,
    },
    ScriptDone,
    Exited,
}

#[derive(Debug, Serialize)]
#[serde(tag = "type", rename = "response", rename_all = "camelCase")]
pub struct ResponseFrame {
    pub id: u64,
    pub status_code: u16,
    pub headers: BTreeMap<String, String>,
    pub body_base64: String,
    pub raw_response: String,
    pub error: String,
    pub vu: usize,
    pub iteration: usize,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type")]
enum HostFrame {
    #[serde(rename = "queue")]
    Queue(HostQueueFrame),
    #[serde(rename = "log")]
    Log { level: i32, message: String },
    #[serde(rename = "issue")]
    Issue {
        #[serde(default, rename = "issueType")]
        issue_type: String,
        #[serde(default, rename = "markColor")]
        mark_color: String,
        #[serde(default, rename = "markNote")]
        mark_note: String,
    },
    #[serde(rename = "mark")]
    Mark {
        id: u64,
        #[serde(default, rename = "markColor")]
        mark_color: String,
        #[serde(default, rename = "markNote")]
        mark_note: String,
    },
    #[serde(rename = "vuDone")]
    VuDone,
    #[serde(rename = "scriptDone")]
    ScriptDone,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct HostQueueFrame {
    id: u64,
    #[serde(default)]
    method: String,
    #[serde(default)]
    url: String,
    #[serde(default)]
    headers: Vec<String>,
    #[serde(default)]
    body_base64: String,
    #[serde(default)]
    raw: String,
    #[serde(default)]
    has_callback: bool,
}

impl HostQueueFrame {
    fn into_request(self) -> HammerRequest {
        let mut headers = Vec::with_capacity(self.headers.len() / 2);
        let mut pairs = self.headers.iter();
        while let (Some(key), Some(value)) = (pairs.next(), pairs.next()) {
            headers.push((key.clone(), value.clone()));
        }
        let body = STANDARD
            .decode(self.body_base64.as_bytes())
            .unwrap_or_default();
        HammerRequest {
            method: self.method,
            url: self.url,
            headers,
            body,
            raw: self.raw,
        }
    }
}

pub struct ScriptHost {
    child: Child,
    stdin: ChildStdin,
    pub events: mpsc::UnboundedReceiver<ScriptEvent>,
}

impl ScriptHost {
    pub async fn spawn(
        binary: &Path,
        concurrency: usize,
        base: &InitRequest,
    ) -> Result<Self, String> {
        let mut child = Command::new(binary)
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped())
            .kill_on_drop(true)
            .spawn()
            .map_err(|error| format!("failed to start hammer script host: {error}"))?;
        let mut stdin = child.stdin.take().expect("piped stdin");
        let stdout = child.stdout.take().expect("piped stdout");

        let init = serde_json::json!({
            "type": "init",
            "concurrency": concurrency,
            "method": base.method,
            "url": base.url,
            "headers": base.headers.iter().flat_map(|(k, v)| [k.clone(), v.clone()]).collect::<Vec<_>>(),
            "bodyBase64": STANDARD.encode(&base.body),
            "raw": base.raw,
        });
        write_line(&mut stdin, &init.to_string()).await?;

        let stderr = child.stderr.take().expect("piped stderr");
        spawn_stderr_reader(stderr);
        let (tx, rx) = mpsc::unbounded_channel();
        tokio::spawn(async move {
            let mut lines = BufReader::new(stdout);
            let mut line = String::new();
            loop {
                line.clear();
                let read = match lines.read_line(&mut line).await {
                    Ok(read) => read,
                    Err(_) => break,
                };
                if read == 0 || line.len() > MAX_LINE_BYTES {
                    break;
                }
                let trimmed = line.trim();
                if trimmed.is_empty() {
                    continue;
                }
                let event = match serde_json::from_str::<HostFrame>(trimmed) {
                    Ok(HostFrame::Queue(frame)) => {
                        let has_callback = frame.has_callback;
                        Some(ScriptEvent::Queue {
                            id: frame.id,
                            request: frame.into_request(),
                            has_callback,
                        })
                    }
                    Ok(HostFrame::Log { level, message }) => {
                        Some(ScriptEvent::Log { level, message })
                    }
                    Ok(HostFrame::Issue {
                        issue_type,
                        mark_color,
                        mark_note,
                    }) => Some(ScriptEvent::Issue {
                        issue_type,
                        mark_color,
                        mark_note,
                    }),
                    Ok(HostFrame::Mark {
                        id,
                        mark_color,
                        mark_note,
                    }) => Some(ScriptEvent::Mark {
                        id,
                        mark_color,
                        mark_note,
                    }),
                    Ok(HostFrame::VuDone) => None,
                    Ok(HostFrame::ScriptDone) => Some(ScriptEvent::ScriptDone),
                    Err(_) => None,
                };
                if let Some(event) = event {
                    let _ = tx.send(event);
                }
            }
            let _ = tx.send(ScriptEvent::Exited);
        });

        Ok(Self {
            child,
            stdin,
            events: rx,
        })
    }

    pub async fn send_response(&mut self, frame: &ResponseFrame) -> Result<(), String> {
        let line = serde_json::to_string(frame)
            .map_err(|error| format!("failed to encode response frame: {error}"))?;
        write_line(&mut self.stdin, &line).await
    }

    /// 杀进程兜底（stdin 关闭不足以退出时）。
    pub async fn kill(&mut self) {
        let _ = self.child.kill().await;
    }
}

async fn write_line(stdin: &mut ChildStdin, line: &str) -> Result<(), String> {
    stdin
        .write_all(line.as_bytes())
        .await
        .map_err(|error| format!("script host stdin write failed: {error}"))?;
    stdin
        .write_all(b"\n")
        .await
        .map_err(|error| format!("script host stdin write failed: {error}"))?;
    stdin
        .flush()
        .await
        .map_err(|error| format!("script host stdin flush failed: {error}"))?;
    Ok(())
}

fn spawn_stderr_reader(stderr: tokio::process::ChildStderr) {
    tokio::spawn(async move {
        let mut lines = BufReader::new(stderr);
        let mut line = String::new();
        loop {
            line.clear();
            match lines.read_line(&mut line).await {
                Ok(0) | Err(_) => break,
                Ok(_) => {
                    let trimmed = line.trim_end();
                    if !trimmed.is_empty() {
                        tracing::warn!(target: "hammer_script", "{}", trimmed);
                    }
                }
            }
        }
    });
}

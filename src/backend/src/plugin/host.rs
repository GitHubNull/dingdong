use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde_json::Value;
use tokio::io::AsyncWriteExt;
use tokio::process::{Child, ChildStdin, Command};
use tokio::sync::{oneshot, Mutex as AsyncMutex};

use super::host_io::{
    spawn_stderr_reader, spawn_stdout_reader, validate_hooks, write_line, PendingMap, READY_ID,
};
use super::logbuf::LogBuffer;
use super::manifest::PluginManifest;
use super::model::PluginStatus;
use super::protocol::{
    outcome_for, HelloFrame, HookOutcome, Invoke, InvokeFrame, PluginFrame, WireHook,
};
use super::scaffold::PLUGIN_PROTOCOL_VERSION;
use crate::events::{EventSink, PLUGIN_OUTPUT, PLUGIN_STATUS_CHANGED};

const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(5);
const LOAD_TIMEOUT: Duration = Duration::from_secs(5);
const UNLOAD_TIMEOUT: Duration = Duration::from_secs(2);
pub const ACTION_TIMEOUT: Duration = Duration::from_secs(5);
const CIRCUIT_FAILURES: u32 = 5;
const CIRCUIT_COOLDOWN: Duration = Duration::from_secs(30);

pub struct PluginHost {
    id: String,
    binary: PathBuf,
    manifest: PluginManifest,
    config: Mutex<Value>,
    has_on_load: bool,
    has_on_unload: bool,
    logbuf: Arc<Mutex<LogBuffer>>,
    emit: EventSink,
    inner: AsyncMutex<HostInner>,
    pending: PendingMap,
    alive: Arc<AtomicBool>,
    stopping: Arc<AtomicBool>,
    next_invoke_id: AtomicU64,
    status: Mutex<(PluginStatus, Option<String>)>,
}

#[derive(Default)]
struct HostInner {
    child: Option<Child>,
    stdin: Option<ChildStdin>,
    failures: u32,
    cooldown_until: Option<Instant>,
}

impl PluginHost {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        id: String,
        binary: PathBuf,
        manifest: PluginManifest,
        config: Value,
        has_on_load: bool,
        has_on_unload: bool,
        logbuf: Arc<Mutex<LogBuffer>>,
        emit: EventSink,
    ) -> Arc<Self> {
        Arc::new(Self {
            id,
            binary,
            manifest,
            config: Mutex::new(config),
            has_on_load,
            has_on_unload,
            logbuf,
            emit,
            inner: AsyncMutex::new(HostInner::default()),
            pending: Arc::new(Mutex::new(HashMap::new())),
            alive: Arc::new(AtomicBool::new(false)),
            stopping: Arc::new(AtomicBool::new(false)),
            next_invoke_id: AtomicU64::new(1),
            status: Mutex::new((PluginStatus::Stopped, None)),
        })
    }

    pub fn status(&self) -> (PluginStatus, Option<String>) {
        self.status
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone()
    }

    pub fn update_config(&self, config: Value) {
        *self
            .config
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = config;
    }

    pub async fn start(&self) -> Result<(), String> {
        let mut inner = self.inner.lock().await;
        if let Err(error) = self.ensure_running(&mut inner).await {
            self.kill(&mut inner).await;
            self.set_status(PluginStatus::Error, Some(error.clone()));
            return Err(error);
        }
        Ok(())
    }

    pub async fn invoke(
        &self,
        params: Invoke,
        timeout: Duration,
        critical: bool,
    ) -> Result<HookOutcome, String> {
        let mut inner = self.inner.lock().await;
        if let Some(until) = inner.cooldown_until {
            if Instant::now() < until {
                return Err(format!(
                    "plugin {} is in error cooldown",
                    self.manifest.name
                ));
            }
            inner.cooldown_until = None;
        }
        if let Err(error) = self.ensure_running(&mut inner).await {
            self.kill(&mut inner).await;
            self.note_failure(&mut inner, &error, critical);
            return Err(error);
        }
        let result = self.invoke_locked(&mut inner, params, timeout).await;
        match result {
            Ok(outcome) => {
                inner.failures = 0;
                self.set_status(PluginStatus::Running, None);
                Ok(outcome)
            }
            Err(error) => {
                self.kill(&mut inner).await;
                self.note_failure(&mut inner, &error, critical);
                Err(error)
            }
        }
    }

    pub async fn shutdown(&self) {
        self.stopping.store(true, Ordering::Relaxed);
        let mut inner = self.inner.lock().await;
        if self.has_on_unload && inner.child.is_some() && self.alive.load(Ordering::Relaxed) {
            let params = Invoke::empty(WireHook::Unload);
            let _ = self.invoke_locked(&mut inner, params, UNLOAD_TIMEOUT).await;
        }
        self.kill(&mut inner).await;
        self.set_status(PluginStatus::Stopped, None);
    }

    async fn ensure_running(&self, inner: &mut HostInner) -> Result<(), String> {
        if inner.child.is_some() && self.alive.load(Ordering::Relaxed) {
            return Ok(());
        }
        self.kill(inner).await;
        self.stopping.store(false, Ordering::Relaxed);
        self.set_status(PluginStatus::Starting, None);
        let mut command = Command::new(&self.binary);
        command
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped())
            .kill_on_drop(true);
        let mut child = command
            .spawn()
            .map_err(|error| format!("failed to start plugin {}: {error}", self.manifest.name))?;
        let mut stdin = child.stdin.take().expect("piped stdin");
        let stdout = child.stdout.take().expect("piped stdout");
        let stderr = child.stderr.take().expect("piped stderr");
        spawn_stdout_reader(
            stdout,
            Arc::clone(&self.pending),
            Arc::clone(&self.logbuf),
            self.emit.clone(),
            self.id.clone(),
            Arc::clone(&self.alive),
            Arc::clone(&self.stopping),
        );
        spawn_stderr_reader(
            stderr,
            Arc::clone(&self.logbuf),
            self.emit.clone(),
            self.id.clone(),
        );

        let hello = serde_json::to_vec(&HelloFrame {
            protocol: PLUGIN_PROTOCOL_VERSION,
        })
        .map_err(|error| format!("failed to encode hello frame: {error}"))?;
        write_line(&mut stdin, &hello).await?;
        let (tx, rx) = oneshot::channel();
        self.pending
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .insert(READY_ID, tx);
        let ready = match tokio::time::timeout(HANDSHAKE_TIMEOUT, rx).await {
            Ok(Ok(PluginFrame::Ready { protocol, hooks })) => {
                if protocol != PLUGIN_PROTOCOL_VERSION {
                    Err(format!(
                        "plugin {} speaks protocol {protocol}, expected {PLUGIN_PROTOCOL_VERSION}",
                        self.manifest.name
                    ))
                } else {
                    validate_hooks(&self.manifest, &hooks)
                }
            }
            Ok(Ok(_)) => Err("plugin sent an unexpected frame during handshake".to_string()),
            Ok(Err(_)) => Err(format!(
                "plugin {} exited during handshake",
                self.manifest.name
            )),
            Err(_) => Err(format!("plugin {} handshake timed out", self.manifest.name)),
        };
        if let Err(error) = ready {
            let _ = stdin.shutdown().await;
            let _ = child.kill().await;
            self.pending
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner())
                .clear();
            self.set_status(PluginStatus::Error, Some(error.clone()));
            return Err(error);
        }

        inner.child = Some(child);
        inner.stdin = Some(stdin);
        self.alive.store(true, Ordering::Relaxed);

        if self.has_on_load {
            let config = self
                .config
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner())
                .clone();
            let params = Invoke {
                hook: WireHook::Load,
                config: Some(config),
                ..Invoke::empty(WireHook::Load)
            };
            if let Err(error) = self.invoke_locked(inner, params, LOAD_TIMEOUT).await {
                self.kill(inner).await;
                self.set_status(PluginStatus::Error, Some(error.clone()));
                return Err(error);
            }
        }
        self.set_status(PluginStatus::Running, None);
        Ok(())
    }

    async fn invoke_locked(
        &self,
        inner: &mut HostInner,
        params: Invoke,
        timeout: Duration,
    ) -> Result<HookOutcome, String> {
        let hook = params.hook;
        let id = self.next_invoke_id.fetch_add(1, Ordering::Relaxed);
        let frame = InvokeFrame::from_invoke(id, params);
        let line = serde_json::to_vec(&frame)
            .map_err(|error| format!("failed to encode invoke frame: {error}"))?;
        let (tx, rx) = oneshot::channel();
        self.pending
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .insert(id, tx);
        let stdin = inner
            .stdin
            .as_mut()
            .ok_or_else(|| format!("plugin {} is not running", self.manifest.name))?;
        if let Err(error) = write_line(stdin, &line).await {
            self.drop_pending(id);
            return Err(format!(
                "failed to write to plugin {}: {error}",
                self.manifest.name
            ));
        }
        let result = match tokio::time::timeout(timeout, rx).await {
            Ok(Ok(PluginFrame::Result(result_frame))) => {
                let result_id = result_frame.id;
                if result_id != id {
                    Err(format!(
                        "plugin {} answered invoke {result_id}, expected {id}",
                        self.manifest.name
                    ))
                } else {
                    outcome_for(
                        hook,
                        id,
                        result_frame.request_mod,
                        result_frame.response_mod,
                        result_frame.annotation,
                        result_frame.value,
                        result_frame.error,
                    )
                    .map_err(|error| {
                        format!(
                            "plugin {} failed {}: {error}",
                            self.manifest.name,
                            hook.as_str()
                        )
                    })
                }
            }
            Ok(Ok(_)) => Err(format!(
                "plugin {} sent a non-result frame during invoke",
                self.manifest.name
            )),
            Ok(Err(_)) => Err(format!("plugin {} stopped mid-invoke", self.manifest.name)),
            Err(_) => Err(format!(
                "plugin {} hook {} timed out after {} ms",
                self.manifest.name,
                hook.as_str(),
                timeout.as_millis()
            )),
        };
        if result.is_err() {
            self.drop_pending(id);
        }
        result
    }

    async fn kill(&self, inner: &mut HostInner) {
        self.alive.store(false, Ordering::Relaxed);
        if let Some(mut child) = inner.child.take() {
            let _ = child.kill().await;
        }
        inner.stdin = None;
        self.pending
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clear();
    }

    fn drop_pending(&self, id: u64) {
        self.pending
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .remove(&id);
    }

    fn note_failure(&self, inner: &mut HostInner, error: &str, critical: bool) {
        self.log_runtime("error", &format!("hook failure: {error}"));
        if !critical {
            return;
        }
        inner.failures += 1;
        if inner.failures >= CIRCUIT_FAILURES {
            inner.cooldown_until = Some(Instant::now() + CIRCUIT_COOLDOWN);
            self.set_status(PluginStatus::Error, Some(error.to_string()));
        }
    }

    fn log_runtime(&self, level: &str, message: &str) {
        let entry = self
            .logbuf
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .push("runtime", level, message);
        (self.emit)(
            PLUGIN_OUTPUT,
            serde_json::json!({ "id": self.id, "entry": entry }),
        );
    }

    fn set_status(&self, status: PluginStatus, error: Option<String>) {
        let mut guard = self
            .status
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if guard.0 == status && guard.1 == error {
            return;
        }
        *guard = (status, error.clone());
        drop(guard);
        (self.emit)(
            PLUGIN_STATUS_CHANGED,
            serde_json::json!({
                "id": self.id,
                "status": status,
                "error": error,
            }),
        );
    }
}

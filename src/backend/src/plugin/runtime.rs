use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::Value;

use super::host::{PluginHost, ACTION_TIMEOUT};
use super::logbuf::LogBuffer;
use super::model::{PluginLogEntry, PluginStatus};
use super::protocol::{HookOutcome, Invoke, WireHook};
use super::runtime_info::{PluginActionInfo, PluginInfo};
use super::scaffold::{render_plugin_sources, wire_capabilities_sources, PLUGIN_PROTOCOL_VERSION};
use super::store::{PluginStore, StoredPlugin, UiBundle};
use super::ui_server::UiServerHandle;
use crate::events::EventSink;
use crate::filter_script::ensure_binary_files;

pub struct PluginRuntime {
    store: Arc<PluginStore>,
    cache_dir: PathBuf,
    emit: EventSink,
    hosts: Mutex<HashMap<String, Arc<PluginHost>>>,
    logs: Mutex<HashMap<String, Arc<Mutex<LogBuffer>>>>,
    caps: Mutex<HashMap<String, Vec<WireHook>>>,
    errors: Mutex<HashMap<String, String>>,
    ui_server: tokio::sync::Mutex<Option<UiServerHandle>>,
}

impl PluginRuntime {
    pub fn new(config_dir: &Path, emit: EventSink) -> Result<Self, String> {
        Ok(Self {
            store: Arc::new(PluginStore::new(config_dir)?),
            cache_dir: config_dir.join("plugin-cache"),
            emit,
            hosts: Mutex::new(HashMap::new()),
            logs: Mutex::new(HashMap::new()),
            caps: Mutex::new(HashMap::new()),
            errors: Mutex::new(HashMap::new()),
            ui_server: tokio::sync::Mutex::new(None),
        })
    }

    pub fn store(&self) -> &Arc<PluginStore> {
        &self.store
    }

    pub(crate) fn cache_dir(&self) -> &Path {
        &self.cache_dir
    }

    pub(crate) fn emit(&self) -> &EventSink {
        &self.emit
    }

    pub fn list_info(&self) -> Vec<PluginInfo> {
        self.store
            .list()
            .iter()
            .map(|record| self.info_for(record))
            .collect()
    }

    pub fn add_plugin(&self, path: &Path) -> Result<PluginInfo, String> {
        let record = self.store.add_from_path(path)?;
        Ok(self.info_for(&record))
    }

    pub async fn remove_plugin(&self, id: &str) -> Result<bool, String> {
        self.stop_host(id).await;
        self.caps_lock().remove(id);
        self.errors_lock().remove(id);
        let Some(dir) = self.store.remove(id)? else {
            return Ok(false);
        };
        if let Err(error) = std::fs::remove_dir_all(&dir) {
            tracing::warn!(%error, dir = %dir.display(), "failed to remove plugin directory");
        }
        Ok(true)
    }

    pub async fn set_enabled(&self, id: &str, enabled: bool) -> Result<Vec<PluginInfo>, String> {
        let records = self.store.set_enabled(id, enabled)?;
        if enabled {
            if let Err(error) = self.start_plugin(id).await {
                self.errors_lock().insert(id.to_string(), error);
            }
        } else {
            self.stop_host(id).await;
            self.errors_lock().remove(id);
        }
        Ok(records.iter().map(|record| self.info_for(record)).collect())
    }

    pub fn set_priority(&self, id: &str, priority: u32) -> Result<Vec<PluginInfo>, String> {
        let records = self.store.set_priority(id, priority)?;
        Ok(records.iter().map(|record| self.info_for(record)).collect())
    }

    pub async fn reload_plugin(&self, id: &str) -> Result<PluginInfo, String> {
        let Some(record) = self.store.get(id) else {
            return Err(format!("plugin {id} does not exist"));
        };
        self.stop_host(id).await;
        self.caps_lock().remove(id);
        if record.enabled {
            if let Err(error) = self.start_plugin(id).await {
                self.errors_lock().insert(id.to_string(), error.clone());
                let mut info = self.info_for(&record);
                info.status = PluginStatus::Error;
                info.last_error = Some(error);
                return Ok(info);
            }
        }
        self.errors_lock().remove(id);
        Ok(self.info_for(&record))
    }

    pub async fn set_config(&self, id: &str, config: &Value) -> Result<(), String> {
        let Some(record) = self.store.get(id) else {
            return Err(format!("plugin {id} does not exist"));
        };
        self.store.write_config(&record, config)?;
        if let Some(host) = self.host_for(id) {
            host.update_config(config.clone());
            let (status, _) = host.status();
            if status == PluginStatus::Running {
                let params = Invoke {
                    hook: WireHook::ConfigPush,
                    config: Some(config.clone()),
                    ..Invoke::empty(WireHook::ConfigPush)
                };
                if let Err(error) = host.invoke(params, Duration::from_secs(1), false).await {
                    self.log(
                        id,
                        "runtime",
                        "error",
                        &format!("config push failed: {error}"),
                    );
                }
            }
        }
        Ok(())
    }

    pub fn get_config(&self, id: &str) -> Result<Value, String> {
        let Some(record) = self.store.get(id) else {
            return Err(format!("plugin {id} does not exist"));
        };
        self.store.read_config(&record)
    }

    pub async fn ui_bundle(&self, id: &str) -> Result<UiBundle, String> {
        let record = self
            .store
            .get(id)
            .ok_or_else(|| format!("plugin {id} does not exist"))?;
        let mut bundle = self.store.read_ui(&record)?;
        if bundle.mode == "static" {
            let handle = self.ensure_ui_server().await?;
            let ui = record
                .manifest
                .ui
                .as_ref()
                .ok_or_else(|| format!("plugin {} has no ui section", record.manifest.name))?;
            let relative = ui.entry.strip_prefix("ui/").unwrap_or(&ui.entry);
            bundle.entry_url = Some(format!(
                "http://127.0.0.1:{}/p/{}/{}/{}",
                handle.port,
                handle.token,
                record.id,
                encode_path(relative)
            ));
        }
        Ok(bundle)
    }

    async fn ensure_ui_server(&self) -> Result<UiServerHandle, String> {
        let mut slot = self.ui_server.lock().await;
        if let Some(handle) = slot.as_ref() {
            return Ok(handle.clone());
        }
        let handle = super::ui_server::start(Arc::clone(&self.store)).await?;
        *slot = Some(handle.clone());
        Ok(handle)
    }

    pub async fn call_action(
        &self,
        id: &str,
        action: &str,
        payload: Value,
    ) -> Result<Value, String> {
        let Some(host) = self.host_for(id) else {
            return Err(format!("plugin {id} is not enabled"));
        };
        let params = Invoke {
            hook: WireHook::Action,
            action: Some(action.to_string()),
            payload: Some(payload),
            ..Invoke::empty(WireHook::Action)
        };
        match host.invoke(params, ACTION_TIMEOUT, true).await? {
            HookOutcome::Action(value) => Ok(value),
            _ => Err(format!("plugin {id} returned an unexpected action result")),
        }
    }

    pub fn output(&self, id: &str, cursor: Option<u64>) -> (Vec<PluginLogEntry>, u64) {
        let logbuf = self.logbuf_for(id);
        let result = logbuf
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .since(cursor);
        drop(logbuf);
        result
    }

    pub fn clear_output(&self, id: &str) {
        self.logbuf_for(id)
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clear();
    }

    pub fn log(&self, id: &str, stream: &str, level: &str, message: &str) {
        let entry = self
            .logbuf_for(id)
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .push(stream, level, message);
        (self.emit)(
            crate::events::PLUGIN_OUTPUT,
            serde_json::json!({ "id": id, "entry": entry }),
        );
    }

    pub fn host_for(&self, id: &str) -> Option<Arc<PluginHost>> {
        self.hosts_lock().get(id).cloned()
    }

    pub fn supports_wire(&self, id: &str, hook: WireHook) -> bool {
        self.caps_lock()
            .get(id)
            .map(|caps| caps.contains(&hook))
            .unwrap_or(true)
    }

    fn info_for(&self, record: &StoredPlugin) -> PluginInfo {
        let (status, last_error) = match self.host_for(&record.id) {
            Some(host) => host.status(),
            None => match self.errors_lock().get(&record.id) {
                Some(error) => (PluginStatus::Error, Some(error.clone())),
                None => (PluginStatus::Stopped, None),
            },
        };
        PluginInfo {
            id: record.id.clone(),
            name: record.manifest.name.clone(),
            version: record.manifest.version.clone(),
            description: record.manifest.description.clone(),
            author: record.manifest.author.clone(),
            hooks: record.manifest.hook_names(),
            scopes: record.manifest.scope_names(),
            priority: record.manifest.priority,
            enabled: record.enabled,
            status,
            last_error,
            has_ui: record.manifest.has_ui(),
            has_config_schema: record.manifest.has_config_schema(),
            icon: record.manifest.ui.as_ref().and_then(|ui| ui.icon.clone()),
            config_schema: record.manifest.config_schema.clone(),
            actions: record
                .manifest
                .actions
                .iter()
                .map(|action| PluginActionInfo {
                    id: action.id.clone(),
                    title: action.title.clone(),
                    description: action.description.clone(),
                    send_target: action.send_target,
                    single_selection_only: action.single_selection_only,
                    open_workspace: action.open_workspace,
                })
                .collect(),
        }
    }

    async fn start_plugin(&self, id: &str) -> Result<(), String> {
        let record = self
            .store
            .get(id)
            .ok_or_else(|| format!("plugin {id} does not exist"))?;
        let sources = self.store.read_go_sources(&record)?;
        let rendered = render_plugin_sources(&record.manifest, &sources)?;
        let cancel = AtomicBool::new(false);
        let binary = ensure_binary_files(
            &self.cache_dir,
            &rendered,
            &sources.companions,
            PLUGIN_PROTOCOL_VERSION,
            &cancel,
        )
        .await
        .map_err(|error| format!("failed to build plugin {}: {error}", record.manifest.name))?;
        let capabilities = wire_capabilities_sources(&record.manifest, &sources);
        self.caps_lock().insert(id.to_string(), capabilities);
        let config = self.store.read_config(&record)?;
        let combined = sources.combined();
        let has_on_load = combined.contains("func onLoad(");
        let has_on_unload = combined.contains("func onUnload(");
        let host = PluginHost::new(
            record.id.clone(),
            binary,
            record.manifest.clone(),
            config,
            has_on_load,
            has_on_unload,
            self.logbuf_for(id),
            self.emit.clone(),
        );
        self.hosts_lock().insert(id.to_string(), Arc::clone(&host));
        host.start().await
    }

    async fn stop_host(&self, id: &str) {
        let host = self.hosts_lock().remove(id);
        if let Some(host) = host {
            host.shutdown().await;
        }
    }

    fn logbuf_for(&self, id: &str) -> Arc<Mutex<LogBuffer>> {
        self.logs
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .entry(id.to_string())
            .or_default()
            .clone()
    }

    fn hosts_lock(&self) -> std::sync::MutexGuard<'_, HashMap<String, Arc<PluginHost>>> {
        self.hosts
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn caps_lock(&self) -> std::sync::MutexGuard<'_, HashMap<String, Vec<WireHook>>> {
        self.caps
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn errors_lock(&self) -> std::sync::MutexGuard<'_, HashMap<String, String>> {
        self.errors
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn encode_path(path: &str) -> String {
    let mut output = String::with_capacity(path.len());
    for byte in path.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~' | b'/') {
            output.push(byte as char);
        } else {
            output.push_str(&format!("%{byte:02X}"));
        }
    }
    output
}

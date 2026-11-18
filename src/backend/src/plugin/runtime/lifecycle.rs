use std::sync::atomic::AtomicBool;
use std::sync::Arc;

use super::super::host::PluginHost;
use super::super::model::PluginStatus;
use super::super::scaffold::{
    render_plugin_sources, wire_capabilities_sources, PLUGIN_PROTOCOL_VERSION,
};
use super::super::store::StoredPlugin;
use super::PluginRuntime;
use crate::filter_script::ensure_binary_files;

impl PluginRuntime {
    /// 应用启动时恢复已启用插件的宿主进程（失败只标记错误，不阻塞启动）。
    pub async fn start_enabled(&self) {
        for record in self
            .store
            .list()
            .into_iter()
            .filter(|record| record.enabled)
        {
            if let Err(error) = self.start_plugin(&record.id).await {
                tracing::warn!(
                    plugin = %record.id,
                    %error,
                    "failed to start enabled plugin"
                );
            }
        }
    }

    /// action/快捷键等按需入口：已启用但未运行的插件自动拉起。
    pub(super) async fn ensure_running(&self, id: &str) -> Result<Arc<PluginHost>, String> {
        let record = self
            .store
            .get(id)
            .ok_or_else(|| format!("plugin {id} does not exist"))?;
        if !record.enabled {
            return Err(format!("plugin {} is not enabled", record.manifest.name));
        }
        if let Some(host) = self.host_for(id) {
            if host.status().0 == PluginStatus::Running {
                return Ok(host);
            }
        }
        self.start_plugin(id).await?;
        self.host_for(id)
            .ok_or_else(|| format!("plugin {} failed to start", record.manifest.name))
    }

    pub(super) async fn start_plugin(&self, id: &str) -> Result<(), String> {
        let _guard = self.start_guard.lock().await;
        let record = self
            .store
            .get(id)
            .ok_or_else(|| format!("plugin {id} does not exist"))?;
        if !record.enabled {
            return Err(format!("plugin {} is not enabled", record.manifest.name));
        }
        if let Some(host) = self.host_for(id) {
            if host.status().0 == PluginStatus::Running {
                return Ok(());
            }
        }
        self.stop_host(id).await;
        let result = self.start_plugin_locked(&record).await;
        match &result {
            Ok(()) => {
                self.errors_lock().remove(id);
            }
            Err(error) => {
                self.errors_lock().insert(id.to_string(), error.clone());
            }
        }
        result
    }

    async fn start_plugin_locked(&self, record: &StoredPlugin) -> Result<(), String> {
        let id = record.id.as_str();
        let sources = self.store.read_go_sources(record)?;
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
        let config = self.store.read_config(record)?;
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

    pub(super) async fn stop_host(&self, id: &str) {
        let host = self.hosts_lock().remove(id);
        if let Some(host) = host {
            host.shutdown().await;
        }
    }
}

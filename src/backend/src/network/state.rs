//! 网络设置的进程内状态：配置仓 + 运行时快照（连接器/重放客户端共享）。

use std::sync::{Arc, RwLock};

use crate::events::EventSink;

use super::auth::{AuthEngine, CredentialPromptHub};
use super::runtime::NetworkRuntime;
use super::store::NetworkConfigStore;

pub struct NetworkState {
    store: NetworkConfigStore,
    runtime: RwLock<Arc<NetworkRuntime>>,
    auth: Arc<AuthEngine>,
}

impl NetworkState {
    pub fn new(store: NetworkConfigStore, emit: EventSink) -> Result<Self, String> {
        let runtime = NetworkRuntime::build(&store.snapshot())?;
        let prompts = Arc::new(CredentialPromptHub::new(emit));
        Ok(Self {
            store,
            runtime: RwLock::new(Arc::new(runtime)),
            auth: Arc::new(AuthEngine::new(prompts)),
        })
    }

    pub fn auth(&self) -> Arc<AuthEngine> {
        Arc::clone(&self.auth)
    }

    pub fn store(&self) -> &NetworkConfigStore {
        &self.store
    }

    pub fn snapshot(&self) -> Arc<NetworkRuntime> {
        Arc::clone(&self.read())
    }

    /// 保存成功后刷新运行时快照（重建失败说明配置非法，保留旧快照）。
    pub fn refresh_runtime(&self) -> Result<Arc<NetworkRuntime>, String> {
        let runtime = Arc::new(NetworkRuntime::build(&self.store.snapshot())?);
        *self.write() = Arc::clone(&runtime);
        Ok(runtime)
    }

    /// 试启/回滚用：临时替换运行时快照，不落盘。
    pub fn set_runtime(&self, runtime: Arc<NetworkRuntime>) {
        *self.write() = runtime;
    }

    fn read(&self) -> std::sync::RwLockReadGuard<'_, Arc<NetworkRuntime>> {
        self.runtime
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn write(&self) -> std::sync::RwLockWriteGuard<'_, Arc<NetworkRuntime>> {
        self.runtime
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::network::settings::DnsOverrideRule;

    fn noop_sink() -> EventSink {
        Arc::new(|_: &'static str, _: serde_json::Value| {})
    }

    #[test]
    fn refresh_runtime_reflects_saved_settings() {
        let temp = tempfile::tempdir().unwrap();
        let store = NetworkConfigStore::load(temp.path().join("network.json"));
        let state = NetworkState::new(store, noop_sink()).unwrap();
        assert!(state.snapshot().dns.overrides.is_empty());

        let mut dns = state.store().snapshot().dns;
        dns.overrides.push(DnsOverrideRule {
            hostname: "example.com".into(),
            ip_address: "127.0.0.1".into(),
            ..Default::default()
        });
        state.store().update_dns(dns).unwrap();
        state.refresh_runtime().unwrap();
        assert_eq!(state.snapshot().dns.overrides.len(), 1);
    }

    #[test]
    fn set_runtime_is_reversible() {
        let temp = tempfile::tempdir().unwrap();
        let store = NetworkConfigStore::load(temp.path().join("network.json"));
        let state = NetworkState::new(store, noop_sink()).unwrap();
        let previous = state.snapshot();

        let mut settings = previous.settings.clone();
        settings.http.http2.prefer = false;
        state.set_runtime(Arc::new(NetworkRuntime::build(&settings).unwrap()));
        assert!(!state.snapshot().http2_prefer);

        state.set_runtime(previous);
        assert!(state.snapshot().http2_prefer);
    }
}

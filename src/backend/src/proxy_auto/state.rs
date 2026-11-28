use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::time::{Duration, Instant};

use tracing::{info, warn};

use super::compiled::CompiledProxyAuto;
use super::config::ProxyAutoConfig;
use super::store::ProxyAutoStore;

const TLS_FAILURE_TIMEOUT: Duration = Duration::from_secs(30);
const SWEEP_INTERVAL: Duration = Duration::from_secs(15);

pub struct ConnectRecord {
    pub authority: String,
    pub tls_seen: bool,
    pub first_seen: Instant,
}

impl ConnectRecord {
    pub fn host(&self) -> String {
        self.authority
            .rsplit_once(':')
            .map(|(host, _)| host)
            .unwrap_or(&self.authority)
            .trim_matches(['[', ']'])
            .to_string()
    }

    pub fn port(&self) -> u16 {
        self.authority
            .rsplit_once(':')
            .and_then(|(_, port)| port.parse().ok())
            .unwrap_or(443)
    }
}

pub struct ProxyAutoState {
    store: ProxyAutoStore,
    compiled: RwLock<CompiledProxyAuto>,
    connect_registry: Mutex<HashMap<SocketAddr, ConnectRecord>>,
    auto_add_lock: Mutex<()>,
    sweeper_started: AtomicBool,
}

impl ProxyAutoState {
    pub fn load_layered(
        user_path: impl Into<PathBuf>,
        project_path: Option<PathBuf>,
        dirty: Option<Arc<crate::project::manager::ProjectDirty>>,
    ) -> Arc<Self> {
        let store = ProxyAutoStore::load_layered(user_path, project_path, dirty);
        let compiled = CompiledProxyAuto::compile(&store.config());
        Arc::new(Self {
            store,
            compiled: RwLock::new(compiled),
            connect_registry: Mutex::new(HashMap::new()),
            auto_add_lock: Mutex::new(()),
            sweeper_started: AtomicBool::new(false),
        })
    }

    #[cfg(test)]
    pub fn ephemeral() -> Arc<Self> {
        let dir =
            std::env::temp_dir().join(format!("dingdong-proxy-auto-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).expect("create temp dir");
        Self::load_layered(dir.join("proxy_auto.yaml"), None, None)
    }

    pub fn config(&self) -> ProxyAutoConfig {
        self.store.config()
    }

    /// 校验并落盘，成功后重建编译快照。
    pub fn replace(&self, config: ProxyAutoConfig) -> Result<ProxyAutoConfig, String> {
        let config = self.store.replace(config)?;
        self.publish(config.clone());
        Ok(config)
    }

    pub fn switch_project(&self, project_path: Option<PathBuf>) -> Option<String> {
        let warning = self.store.switch_project(project_path);
        self.publish(self.store.config());
        warning
    }

    /// 从磁盘重载当前有效层级并重建编译快照。
    pub fn reload(&self) -> Option<String> {
        let warning = self.store.reload();
        self.publish(self.store.config());
        warning
    }

    pub fn snapshot(&self) -> CompiledProxyAuto {
        self.compiled
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone()
    }

    pub fn record_connect(&self, addr: SocketAddr, authority: String) {
        self.connect_registry
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .insert(
                addr,
                ConnectRecord {
                    authority,
                    tls_seen: false,
                    first_seen: Instant::now(),
                },
            );
    }

    pub fn connect_record(&self, addr: SocketAddr) -> Option<ConnectRecord> {
        self.connect_registry
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .get(&addr)
            .map(|record| ConnectRecord {
                authority: record.authority.clone(),
                tls_seen: record.tls_seen,
                first_seen: record.first_seen,
            })
    }

    pub fn mark_tls_seen(&self, addr: SocketAddr) {
        if let Some(record) = self
            .connect_registry
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .get_mut(&addr)
        {
            record.tls_seen = true;
        }
    }

    /// 首个非 CONNECT 请求到达：TLS 握手已成功，摘除观察记录。
    pub fn note_first_request(&self, addr: SocketAddr) {
        self.connect_registry
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .remove(&addr);
    }

    pub fn ensure_sweeper(self: &Arc<Self>) {
        if self.sweeper_started.swap(true, Ordering::SeqCst) {
            return;
        }
        let state = Arc::clone(self);
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(SWEEP_INTERVAL);
            loop {
                interval.tick().await;
                state.sweep_tls_failures();
            }
        });
    }

    fn publish(&self, config: ProxyAutoConfig) {
        *self
            .compiled
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = CompiledProxyAuto::compile(&config);
    }

    /// 启发式 TLS 失败检测：TLS 已开始（ClientHello 到达）但超时内未见到首个
    /// HTTP 请求，视为协商失败，按开关自动追加直通条目。preconnect 会造成假阳性。
    fn sweep_tls_failures(&self) {
        let now = Instant::now();
        let expired: Vec<(SocketAddr, ConnectRecord)> = {
            let mut registry = self
                .connect_registry
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            let expired: Vec<SocketAddr> = registry
                .iter()
                .filter(|(_, record)| now.duration_since(record.first_seen) > TLS_FAILURE_TIMEOUT)
                .map(|(addr, _)| *addr)
                .collect();
            expired
                .into_iter()
                .filter_map(|addr| registry.remove(&addr).map(|record| (addr, record)))
                .collect()
        };
        if expired.is_empty() {
            return;
        }
        if !self.snapshot().tls_auto_add_on_failure {
            return;
        }
        for (addr, record) in expired {
            if !record.tls_seen {
                continue;
            }
            match self.add_auto_passthrough(&record.host(), record.port()) {
                Ok(true) => info!(
                    %addr,
                    host = %record.host(),
                    port = record.port(),
                    "TLS 协商失败，已自动添加直通条目"
                ),
                Ok(false) => {}
                Err(error) => warn!(%error, "自动添加 TLS 直通条目失败"),
            }
        }
    }

    fn add_auto_passthrough(&self, host: &str, port: u16) -> Result<bool, String> {
        let _guard = self
            .auto_add_lock
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let mut config = self.store.config();
        let host = host.trim().to_lowercase();
        let port = port.to_string();
        if config
            .tls_passthrough
            .iter()
            .any(|entry| !entry.is_regex && entry.host.to_lowercase() == host && entry.port == port)
        {
            return Ok(false);
        }
        config
            .tls_passthrough
            .push(super::config::TlsPassthroughEntry {
                id: String::new(),
                enabled: true,
                host,
                port,
                is_regex: false,
            });
        self.replace(config)?;
        Ok(true)
    }
}

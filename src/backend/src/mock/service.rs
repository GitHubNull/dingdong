//! Mock 运行时：持有配置快照与预编译规则，负责命中判定、脚本执行与响应生成。

use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use std::time::Duration;

use tracing::warn;

use super::matcher::{self, CompiledRule};
use super::model::{forward_authority, MockConfig, MockResponse};
use super::script::{self, ScriptRequest};
use super::store::MockStore;

pub struct MockPayload {
    pub status: u16,
    pub headers: BTreeMap<String, String>,
    pub body: Vec<u8>,
}

pub enum MockAction {
    Respond(MockPayload),
    Forward { authority: String, use_ssl: bool },
}

pub struct MockResolution {
    pub rule_name: String,
    pub delay_ms: u64,
    pub action: MockAction,
}

pub struct MockTestRequest {
    pub method: String,
    pub url: String,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
}

pub struct MockTestResult {
    pub status: u16,
    pub headers: BTreeMap<String, String>,
    pub body: Vec<u8>,
    pub stderr: String,
    pub duration_ms: u64,
}

pub struct MockService {
    store: RwLock<Option<MockStore>>,
    config: RwLock<Arc<MockConfig>>,
    rules: RwLock<Arc<Vec<CompiledRule>>>,
    cache_dir: PathBuf,
}

impl MockService {
    pub fn new(store: Option<MockStore>, cache_dir: PathBuf) -> Self {
        let (config, warning) = match store.as_ref() {
            Some(store) => store.load(),
            None => (MockConfig::default(), None),
        };
        if let Some(warning) = warning {
            warn!(%warning, "mock config fallback");
        }
        let rules = compile_or_default(&config);
        Self {
            store: RwLock::new(store),
            config: RwLock::new(Arc::new(config)),
            rules: RwLock::new(Arc::new(rules)),
            cache_dir,
        }
    }

    pub fn config(&self) -> Arc<MockConfig> {
        Arc::clone(&read(&self.config))
    }

    pub fn save(&self, config: MockConfig) -> Result<Arc<MockConfig>, String> {
        let saved = {
            let store = read(&self.store);
            match store.as_ref() {
                Some(store) => store.save(&config)?,
                None => {
                    let mut config = config;
                    config.normalize();
                    config.validate()?;
                    config
                }
            }
        };
        let rules = matcher::compile_rules(&saved)?;
        let saved = Arc::new(saved);
        *write(&self.config) = Arc::clone(&saved);
        *write(&self.rules) = Arc::new(rules);
        Ok(saved)
    }

    pub fn switch_project(&self, store: Option<MockStore>) -> Option<String> {
        let (config, warning) = match store.as_ref() {
            Some(store) => store.load(),
            None => (MockConfig::default(), None),
        };
        let rules = compile_or_default(&config);
        *write(&self.store) = store;
        *write(&self.config) = Arc::new(config);
        *write(&self.rules) = Arc::new(rules);
        warning
    }

    /// 从当前存储重载配置并重建编译规则。
    pub fn reload(&self) -> Option<String> {
        let (config, warning) = read(&self.store).as_ref()?.load();
        let rules = compile_or_default(&config);
        *write(&self.config) = Arc::new(config);
        *write(&self.rules) = Arc::new(rules);
        warning
    }

    pub async fn resolve(&self, request: &ScriptRequest<'_>) -> Option<MockResolution> {
        let config = self.config();
        if !config.enabled {
            return None;
        }
        let rules = Arc::clone(&read(&self.rules));
        let rule = matcher::find_match(&rules, request.method, request.url)?;
        let delay_ms = rule.rule.response.delay_ms();
        let action = match &rule.rule.response {
            MockResponse::Static {
                status, headers, ..
            } => match rule.rule.response.body_bytes() {
                Ok(body) => MockAction::Respond(MockPayload {
                    status: *status,
                    headers: headers.clone(),
                    body,
                }),
                Err(error) => {
                    warn!(%error, "mock static body decode failed");
                    MockAction::Respond(error_payload(500, &error))
                }
            },
            MockResponse::Script { source, .. } => {
                let timeout = Duration::from_millis(config.script_timeout_ms);
                match script::run(&self.cache_dir, source, request, timeout).await {
                    Ok(output) => {
                        if !output.stderr.is_empty() {
                            warn!(rule = %rule.rule.name, stderr = %output.stderr, "mock script stderr");
                        }
                        MockAction::Respond(MockPayload {
                            status: output.status,
                            headers: output.headers.into_iter().collect(),
                            body: output.body,
                        })
                    }
                    Err(error) => {
                        warn!(rule = %rule.rule.name, %error, "mock script failed");
                        MockAction::Respond(error_payload(
                            500,
                            &format!("Go 脚本执行失败: {error}"),
                        ))
                    }
                }
            }
            MockResponse::Forward {
                host,
                port,
                use_ssl,
            } => match forward_authority(host, *port) {
                Ok(authority) => MockAction::Forward {
                    authority,
                    use_ssl: *use_ssl,
                },
                Err(error) => {
                    MockAction::Respond(error_payload(502, &format!("Mock 转发目标无效: {error}")))
                }
            },
        };
        Some(MockResolution {
            rule_name: rule.rule.name.clone(),
            delay_ms,
            action,
        })
    }

    pub async fn test_script(
        &self,
        source: &str,
        request: &MockTestRequest,
    ) -> Result<MockTestResult, String> {
        let timeout = Duration::from_millis(self.config().script_timeout_ms);
        let headers = &request.headers;
        let output = script::run(
            &self.cache_dir,
            source,
            &ScriptRequest {
                method: &request.method,
                url: &request.url,
                headers,
                body: &request.body,
            },
            timeout,
        )
        .await?;
        Ok(MockTestResult {
            status: output.status,
            headers: output.headers.into_iter().collect(),
            body: output.body,
            stderr: output.stderr,
            duration_ms: output.duration_ms,
        })
    }
}

fn compile_or_default(config: &MockConfig) -> Vec<CompiledRule> {
    match matcher::compile_rules(config) {
        Ok(rules) => rules,
        Err(error) => {
            warn!(%error, "mock rules compile failed, fallback to empty rules");
            Vec::new()
        }
    }
}

fn error_payload(status: u16, message: &str) -> MockPayload {
    let mut headers = BTreeMap::new();
    headers.insert(
        "Content-Type".to_string(),
        "text/plain; charset=utf-8".to_string(),
    );
    MockPayload {
        status,
        headers,
        body: message.as_bytes().to_vec(),
    }
}

fn read<T>(lock: &RwLock<T>) -> std::sync::RwLockReadGuard<'_, T> {
    lock.read().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn write<T>(lock: &RwLock<T>) -> std::sync::RwLockWriteGuard<'_, T> {
    lock.write()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

#[cfg(test)]
#[path = "service_tests.rs"]
mod tests;

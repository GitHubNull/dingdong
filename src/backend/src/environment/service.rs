//! 环境变量服务：分层配置快照、按通道准备替换、自增状态写回与脚本测试。

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, RwLock, RwLockReadGuard, RwLockWriteGuard};

use tokio::sync::Mutex;
use tracing::warn;

use crate::project::manager::ProjectDirty;

use super::model::{EnvAutoUpdate, EnvScopes, EnvVariable, EnvironmentConfig};
use super::model_ops::MAX_RANDOM_LENGTH;
use super::script::{self, ScriptOutput};
use super::store::{EnvironmentSource, EnvironmentStore};
use super::values;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EnvChannel {
    History,
    Repeater,
    Intruder,
    Authz,
}

impl EnvChannel {
    fn enabled(self, scopes: &EnvScopes) -> bool {
        match self {
            Self::History => scopes.history,
            Self::Repeater => scopes.repeater,
            Self::Intruder => scopes.intruder,
            Self::Authz => scopes.authz,
        }
    }
}

struct ServiceState {
    config: Arc<EnvironmentConfig>,
    source: Option<EnvironmentSource>,
    baseline: HashMap<String, String>,
}

pub struct EnvironmentService {
    store: RwLock<Option<EnvironmentStore>>,
    state: RwLock<ServiceState>,
    cache_dir: PathBuf,
    dirty: Option<Arc<ProjectDirty>>,
    increment_lock: Mutex<()>,
}

impl EnvironmentService {
    pub fn new(
        store: Option<EnvironmentStore>,
        cache_dir: impl Into<PathBuf>,
        dirty: Option<Arc<ProjectDirty>>,
    ) -> Self {
        let (state, warning) = Self::load_state(store.as_ref());
        if let Some(warning) = warning {
            warn!("{}", warning);
        }
        Self {
            store: RwLock::new(store),
            state: RwLock::new(state),
            cache_dir: cache_dir.into(),
            dirty,
            increment_lock: Mutex::new(()),
        }
    }

    fn load_state(store: Option<&EnvironmentStore>) -> (ServiceState, Option<String>) {
        let Some(store) = store else {
            return (
                ServiceState {
                    config: Arc::new(EnvironmentConfig::default()),
                    source: None,
                    baseline: HashMap::new(),
                },
                None,
            );
        };
        let loaded = store.load();
        let baseline = collect_baseline(&loaded.config);
        (
            ServiceState {
                config: Arc::new(loaded.config),
                source: loaded.source,
                baseline,
            },
            loaded.warning,
        )
    }

    pub fn config(&self) -> Arc<EnvironmentConfig> {
        Arc::clone(&read(&self.state).config)
    }

    pub fn reload(&self) -> Option<String> {
        let store_guard = read(&self.store);
        let (state, warning) = Self::load_state(store_guard.as_ref());
        drop(store_guard);
        let mut current = write(&self.state);
        *current = state;
        if let Some(warning) = &warning {
            warn!("{}", warning);
        }
        warning
    }

    pub fn switch_project(&self, store: Option<EnvironmentStore>) -> Option<String> {
        {
            let mut current_store = write(&self.store);
            *current_store = store;
        }
        let store_guard = read(&self.store);
        let (state, warning) = Self::load_state(store_guard.as_ref());
        drop(store_guard);
        let mut current = write(&self.state);
        *current = state;
        if let Some(warning) = &warning {
            warn!("{}", warning);
        }
        warning
    }

    pub async fn test_script(
        &self,
        source: &str,
        variable: &EnvVariable,
    ) -> Result<ScriptOutput, String> {
        script::run(&self.cache_dir, source, variable, script::SCRIPT_TIMEOUT).await
    }

    pub fn export_yaml(&self) -> Result<String, String> {
        super::import_export::export_yaml(&self.config())
    }

    pub fn prepare(self: &Arc<Self>, channel: EnvChannel) -> Option<Substitution> {
        let config = self.config();
        if !channel.enabled(&config.scopes) {
            return None;
        }
        let slice = config.effective_variables();
        let mut variables = HashMap::with_capacity(slice.len());
        for variable in slice {
            if variable.enabled && !variable.name.is_empty() {
                variables.insert(variable.name.clone(), variable.clone());
            }
        }
        if variables.is_empty() {
            return None;
        }
        Some(Substitution {
            service: Arc::clone(self),
            variables,
            cache: HashMap::new(),
        })
    }

    pub(super) async fn generate(&self, variable: &EnvVariable) -> Option<String> {
        match variable.auto_update_type {
            EnvAutoUpdate::None => Some(variable.value.clone()),
            EnvAutoUpdate::Uuid => Some(uuid::Uuid::new_v4().to_string()),
            EnvAutoUpdate::Timestamp => Some(values::timestamp_ms()),
            EnvAutoUpdate::Sha1OfTimestamp => Some(values::sha1_of_timestamp()),
            EnvAutoUpdate::RandomNumber => {
                Some(values::random_number(clamp_length(variable.length)))
            }
            EnvAutoUpdate::RandomText => Some(values::random_text(clamp_length(variable.length))),
            EnvAutoUpdate::IncrementNumber => self.increment(variable).await,
            EnvAutoUpdate::GoScript => {
                match script::run(
                    &self.cache_dir,
                    &variable.script,
                    variable,
                    script::SCRIPT_TIMEOUT,
                )
                .await
                {
                    Ok(output) => Some(output.value),
                    Err(error) => {
                        warn!(variable = %variable.name, %error, "环境变量 Go 脚本执行失败，保留占位符");
                        None
                    }
                }
            }
        }
    }

    async fn increment(&self, variable: &EnvVariable) -> Option<String> {
        let _guard = self.increment_lock.lock().await;
        let mut state = write(&self.state);
        let config = Arc::clone(&state.config);
        let current = find_variable(&config, &variable.id)?;
        let base = if values::is_decimal(&current.value) {
            current.value.clone()
        } else if values::is_decimal(&current.default_value) {
            current.default_value.clone()
        } else {
            "0".to_string()
        };
        let next = values::decimal_add_one(&base)?;
        let persistent = current.persistent;
        let mut updated = (*config).clone();
        find_variable_mut(&mut updated, &variable.id)?.value = next.clone();
        let mut persisted = updated.clone();
        restore_non_persistent(&mut persisted, &state.baseline);
        if persistent {
            let store_guard = read(&self.store);
            if let (Some(store), Some(source)) = (store_guard.as_ref(), state.source) {
                match store.write_level(source, &persisted) {
                    Ok(()) => {
                        if source == EnvironmentSource::Project {
                            if let Some(dirty) = &self.dirty {
                                dirty.mark();
                            }
                        }
                    }
                    Err(error) => {
                        warn!(%error, variable = %variable.name, "环境变量自增写回失败");
                    }
                }
            }
            state.baseline.insert(variable.id.clone(), next.clone());
        }
        state.config = Arc::new(updated);
        Some(next)
    }
}

pub struct Substitution {
    service: Arc<EnvironmentService>,
    variables: HashMap<String, EnvVariable>,
    cache: HashMap<String, Option<String>>,
}

impl Substitution {
    pub(super) async fn resolve(&mut self, name: &str) -> Option<String> {
        if let Some(cached) = self.cache.get(name) {
            return cached.clone();
        }
        let variable = self.variables.get(name).cloned()?;
        let value = self.service.generate(&variable).await;
        self.cache.insert(name.to_string(), value.clone());
        value
    }
}

fn clamp_length(length: u32) -> usize {
    (length.max(1) as usize).min(MAX_RANDOM_LENGTH as usize)
}

fn find_variable<'a>(config: &'a EnvironmentConfig, id: &str) -> Option<&'a EnvVariable> {
    if let Some(variable) = config.variables.iter().find(|variable| variable.id == id) {
        return Some(variable);
    }
    config
        .environments
        .iter()
        .flat_map(|environment| environment.variables.iter())
        .find(|variable| variable.id == id)
}

fn find_variable_mut<'a>(
    config: &'a mut EnvironmentConfig,
    id: &str,
) -> Option<&'a mut EnvVariable> {
    if let Some(index) = config
        .variables
        .iter()
        .position(|variable| variable.id == id)
    {
        return config.variables.get_mut(index);
    }
    for environment in &mut config.environments {
        if let Some(index) = environment
            .variables
            .iter()
            .position(|variable| variable.id == id)
        {
            return environment.variables.get_mut(index);
        }
    }
    None
}

fn collect_baseline(config: &EnvironmentConfig) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for variable in &config.variables {
        map.insert(variable.id.clone(), variable.value.clone());
    }
    for environment in &config.environments {
        for variable in &environment.variables {
            map.insert(variable.id.clone(), variable.value.clone());
        }
    }
    map
}

fn restore_non_persistent(config: &mut EnvironmentConfig, baseline: &HashMap<String, String>) {
    for variable in &mut config.variables {
        if !variable.persistent {
            if let Some(old) = baseline.get(&variable.id) {
                variable.value = old.clone();
            }
        }
    }
    for environment in &mut config.environments {
        for variable in &mut environment.variables {
            if !variable.persistent {
                if let Some(old) = baseline.get(&variable.id) {
                    variable.value = old.clone();
                }
            }
        }
    }
}

fn read<T>(lock: &RwLock<T>) -> RwLockReadGuard<'_, T> {
    lock.read().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn write<T>(lock: &RwLock<T>) -> RwLockWriteGuard<'_, T> {
    lock.write()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

#[cfg(test)]
#[path = "service_tests.rs"]
mod tests;

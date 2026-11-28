//! 工程切换与配置重载：更新拦截配置仓与编译快照，并广播队列快照。

use super::super::config_store::InterceptConfigStore;
use super::super::matcher::CompiledRules;
use super::super::rules::InterceptConfig;
use super::InterceptState;

impl InterceptState {
    pub fn switch_project(&self, store: Option<InterceptConfigStore>) -> Option<String> {
        let (config, warning) = match store.as_ref() {
            Some(store) => store.load(),
            None => (InterceptConfig::default(), None),
        };
        let compiled = CompiledRules::compile(&config);
        *self
            .config_store
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = store;
        *self.config.write().unwrap() = config;
        *self.compiled.write().unwrap() = compiled;
        self.emit_queue();
        warning
    }

    /// 从当前存储重载配置（用户/工程级配置文件变化后刷新编译快照）。
    pub fn reload(&self) -> Option<String> {
        let (config, warning) = {
            let store = self
                .config_store
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            store.as_ref()?.load()
        };
        let compiled = CompiledRules::compile(&config);
        *self.config.write().unwrap() = config;
        *self.compiled.write().unwrap() = compiled;
        self.emit_queue();
        warning
    }
}

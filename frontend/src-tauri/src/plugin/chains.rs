use std::time::{Duration, Instant};

use super::model::{
    Annotation, ChainInfo, HookKind, HookScope, PluginRef, RequestHook, ResponseHook,
};
use super::protocol::{HookOutcome, Invoke, WireHook};
use super::runtime::PluginRuntime;
use super::store::StoredPlugin;
use super::wire::{apply_request_mod, apply_response_mod};

const CHAIN_BUDGET: Duration = Duration::from_secs(1);

pub struct ChainResult<T> {
    pub value: T,
    pub changed: bool,
    pub contributors: Vec<String>,
    pub errors: Vec<String>,
}

fn scope_matches(scope: Option<HookScope>, plugin: &StoredPlugin) -> bool {
    match scope {
        Some(scope) => plugin.manifest.scopes.contains(&scope),
        None => true,
    }
}

impl PluginRuntime {
    pub fn has_hook(&self, hook: HookKind, scope: Option<HookScope>) -> bool {
        self.store().list().iter().any(|plugin| {
            plugin.enabled && plugin.manifest.supports(hook) && scope_matches(scope, plugin)
        })
    }

    pub async fn run_request_chain(
        &self,
        hook: HookKind,
        wire: WireHook,
        scope: Option<HookScope>,
        input: RequestHook,
        critical: bool,
    ) -> ChainResult<RequestHook> {
        let chain = self.chain_for(hook, wire, scope);
        if chain.is_empty() {
            return ChainResult {
                value: input,
                changed: false,
                contributors: Vec::new(),
                errors: Vec::new(),
            };
        }
        let original = input.clone();
        let mut current = input;
        let mut contributors = Vec::new();
        let mut errors = Vec::new();
        let deadline = Instant::now() + CHAIN_BUDGET;
        for (index, plugin) in chain.iter().enumerate() {
            let Some(host) = self.host_for(&plugin.id) else {
                continue;
            };
            let remaining = deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() {
                self.log(
                    &plugin.id,
                    "runtime",
                    "error",
                    "chain budget exhausted, skipping",
                );
                continue;
            }
            let before = current.clone();
            let timeout = Duration::from_millis(plugin.manifest.timeout_ms).min(remaining);
            let params = Invoke {
                hook: wire,
                chain: Some(chain_info(&chain, index)),
                request: Some(super::protocol::WireRequest::from_hook(&current)),
                scope: scope.map(HookScope::as_str),
                ..Invoke::empty(wire)
            };
            match host.invoke(params, timeout, critical).await {
                Ok(HookOutcome::Request(modification)) => {
                    apply_request_mod(&mut current, modification);
                    if current != before {
                        contributors.push(plugin.manifest.name.clone());
                    }
                }
                Ok(_) => {}
                Err(error) => {
                    self.log(&plugin.id, "runtime", "error", &error);
                    errors.push(format!("{}: {error}", plugin.manifest.name));
                }
            }
        }
        let changed = current != original;
        ChainResult {
            value: current,
            changed,
            contributors,
            errors,
        }
    }

    pub async fn run_response_chain(
        &self,
        hook: HookKind,
        wire: WireHook,
        scope: Option<HookScope>,
        request: RequestHook,
        input: ResponseHook,
        critical: bool,
    ) -> ChainResult<ResponseHook> {
        let chain = self.chain_for(hook, wire, scope);
        if chain.is_empty() {
            return ChainResult {
                value: input,
                changed: false,
                contributors: Vec::new(),
                errors: Vec::new(),
            };
        }
        let original = input.clone();
        let mut current = input;
        let mut contributors = Vec::new();
        let mut errors = Vec::new();
        let deadline = Instant::now() + CHAIN_BUDGET;
        for (index, plugin) in chain.iter().enumerate() {
            let Some(host) = self.host_for(&plugin.id) else {
                continue;
            };
            let remaining = deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() {
                self.log(
                    &plugin.id,
                    "runtime",
                    "error",
                    "chain budget exhausted, skipping",
                );
                continue;
            }
            let before = current.clone();
            let timeout = Duration::from_millis(plugin.manifest.timeout_ms).min(remaining);
            let params = Invoke {
                hook: wire,
                chain: Some(chain_info(&chain, index)),
                request: Some(super::protocol::WireRequest::from_hook(&request)),
                response: Some(super::protocol::WireResponse::from_hook(&current)),
                scope: scope.map(HookScope::as_str),
                ..Invoke::empty(wire)
            };
            match host.invoke(params, timeout, critical).await {
                Ok(HookOutcome::Response(modification)) => {
                    apply_response_mod(&mut current, modification);
                    if current != before {
                        contributors.push(plugin.manifest.name.clone());
                    }
                }
                Ok(_) => {}
                Err(error) => {
                    self.log(&plugin.id, "runtime", "error", &error);
                    errors.push(format!("{}: {error}", plugin.manifest.name));
                }
            }
        }
        let changed = current != original;
        ChainResult {
            value: current,
            changed,
            contributors,
            errors,
        }
    }

    pub async fn annotate_request(&self, request: &RequestHook) -> Annotation {
        self.annotate(WireHook::AnnotateRequest, request, None)
            .await
    }

    pub async fn annotate_response(
        &self,
        request: &RequestHook,
        response: &ResponseHook,
    ) -> Annotation {
        self.annotate(WireHook::AnnotateResponse, request, Some(response))
            .await
    }

    async fn annotate(
        &self,
        wire: WireHook,
        request: &RequestHook,
        response: Option<&ResponseHook>,
    ) -> Annotation {
        let chain = self.chain_for(HookKind::Annotate, wire, None);
        let mut merged = Annotation::default();
        for (index, plugin) in chain.iter().enumerate() {
            let Some(host) = self.host_for(&plugin.id) else {
                continue;
            };
            let params = Invoke {
                hook: wire,
                chain: Some(chain_info(&chain, index)),
                request: Some(super::protocol::WireRequest::from_hook(request)),
                response: response.map(super::protocol::WireResponse::from_hook),
                ..Invoke::empty(wire)
            };
            let timeout = Duration::from_millis(plugin.manifest.timeout_ms);
            match host.invoke(params, timeout, false).await {
                Ok(HookOutcome::Annotation(annotation)) => merged.merge_from(annotation),
                Ok(_) => {}
                Err(error) => self.log(&plugin.id, "runtime", "error", &error),
            }
        }
        merged
    }

    fn chain_for(
        &self,
        hook: HookKind,
        wire: WireHook,
        scope: Option<HookScope>,
    ) -> Vec<StoredPlugin> {
        self.store()
            .list()
            .into_iter()
            .filter(|plugin| {
                plugin.enabled
                    && plugin.manifest.supports(hook)
                    && scope_matches(scope, plugin)
                    && self.supports_wire(&plugin.id, wire)
            })
            .collect()
    }
}

fn plugin_ref(plugin: &StoredPlugin) -> PluginRef {
    PluginRef {
        name: plugin.manifest.name.clone(),
        version: plugin.manifest.version.clone(),
        priority: plugin.manifest.priority,
    }
}

fn chain_info(chain: &[StoredPlugin], index: usize) -> ChainInfo {
    let prev = if index == 0 {
        PluginRef::builtin_prev()
    } else {
        plugin_ref(&chain[index - 1])
    };
    let next = if index + 1 < chain.len() {
        plugin_ref(&chain[index + 1])
    } else {
        PluginRef::builtin_next()
    };
    ChainInfo {
        own: plugin_ref(&chain[index]),
        prev,
        next,
    }
}

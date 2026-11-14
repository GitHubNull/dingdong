use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, RwLock};

use serde_json::Value;
use tauri::{AppHandle, Emitter};
use tokio::sync::oneshot;

use crate::events;

use super::rules::{any_rule_matches, any_ws_rule_matches, InterceptRule};
use super::types::{
    InterceptAction, InterceptView, ModifiedFrame, ModifiedRequest, ModifiedResponse,
};

type EmitEvent = Arc<dyn Fn(&'static str, Value) + Send + Sync>;

pub struct InterceptState {
    emit: EmitEvent,
    enabled: AtomicBool,
    rules: RwLock<Vec<InterceptRule>>,
    rules_store: Mutex<Option<super::rules_store::InterceptRulesStore>>,
    queue: Mutex<HashMap<String, Arc<PendingIntercept>>>,
    next_id: AtomicU64,
}

struct PendingIntercept {
    seq: u64,
    view: Mutex<InterceptView>,
    action: Mutex<Option<oneshot::Sender<InterceptAction>>>,
    modified_request: Mutex<Option<ModifiedRequest>>,
    modified_response: Mutex<Option<ModifiedResponse>>,
    modified_frame: Mutex<Option<ModifiedFrame>>,
}

impl InterceptState {
    pub fn new_with_store(app: AppHandle, store: super::rules_store::InterceptRulesStore) -> Self {
        let emit_app = app.clone();
        let (rules, warning) = store.load();
        if let Some(warning) = warning {
            tracing::warn!(%warning, "failed to load intercept rules");
        }
        Self::with_emitter_and_rules(
            Arc::new(move |event, payload| {
                if let Err(error) = emit_app.emit(event, payload) {
                    tracing::warn!(%error, "failed to emit intercept event");
                }
            }),
            rules,
            Some(store),
        )
    }

    #[cfg(test)]
    fn with_emitter(emit: EmitEvent) -> Self {
        Self::with_emitter_and_rules(emit, Vec::new(), None)
    }

    fn with_emitter_and_rules(
        emit: EmitEvent,
        rules: Vec<InterceptRule>,
        rules_store: Option<super::rules_store::InterceptRulesStore>,
    ) -> Self {
        Self {
            emit,
            enabled: AtomicBool::new(false),
            rules: RwLock::new(rules),
            rules_store: Mutex::new(rules_store),
            queue: Mutex::new(HashMap::new()),
            next_id: AtomicU64::new(1),
        }
    }

    #[cfg(test)]
    pub(crate) fn without_events() -> Self {
        Self::with_emitter(Arc::new(|_, _| {}))
    }

    pub fn is_enabled(&self) -> bool {
        self.enabled.load(Ordering::SeqCst)
    }

    pub fn set_enabled(&self, enabled: bool) {
        self.enabled.store(enabled, Ordering::SeqCst);
        if !enabled {
            self.release_all();
        }
        self.emit_status();
        self.emit_queue();
    }

    pub fn matches(&self, method: &str, url: &str, host: &str, content_type: &str) -> bool {
        if !self.is_enabled() {
            return false;
        }
        let rules = self.rules.read().unwrap();
        any_rule_matches(&rules, method, url, host, content_type)
    }

    pub fn matches_ws(&self, url: &str, host: &str, frame_type: &str, direction: &str) -> bool {
        if !self.is_enabled() {
            return false;
        }
        let rules = self.rules.read().unwrap();
        any_ws_rule_matches(&rules, url, host, frame_type, direction)
    }

    pub fn enqueue(&self, mut view: InterceptView) -> (String, oneshot::Receiver<InterceptAction>) {
        let seq = self.next_id.fetch_add(1, Ordering::SeqCst);
        let id = format!("intercept-{seq}");
        view.id = id.clone();
        let method = view.method.clone();
        let url = view.url.clone();
        let (action_tx, action_rx) = oneshot::channel();
        let pending = Arc::new(PendingIntercept {
            seq,
            view: Mutex::new(view),
            action: Mutex::new(Some(action_tx)),
            modified_request: Mutex::new(None),
            modified_response: Mutex::new(None),
            modified_frame: Mutex::new(None),
        });
        self.queue.lock().unwrap().insert(id.clone(), pending);
        tracing::info!(request_id = %id, method = %method, url = %url, "intercepted request queued");
        self.emit_queue();
        (id, action_rx)
    }

    pub fn remove(&self, id: &str) -> bool {
        let removed = self.queue.lock().unwrap().remove(id).is_some();
        if removed {
            self.emit_queue();
        }
        removed
    }

    pub fn forward(&self, id: &str) -> Result<(), String> {
        let pending = self
            .queue
            .lock()
            .unwrap()
            .remove(id)
            .ok_or_else(|| format!("intercepted request {id} not found"))?;
        let request = pending.modified_request.lock().unwrap().clone();
        let response = pending.modified_response.lock().unwrap().clone();
        let frame = pending.modified_frame.lock().unwrap().clone();
        let sender = pending
            .action
            .lock()
            .unwrap()
            .take()
            .ok_or_else(|| format!("intercepted request {id} already released"))?;
        let _ = sender.send(InterceptAction {
            action: "forward".to_string(),
            modified_request: request,
            modified_response: response,
            modified_frame: frame,
        });
        tracing::info!(request_id = %id, "intercepted request forwarded");
        self.emit_queue();
        Ok(())
    }

    pub fn peek(&self, id: &str) -> Option<(InterceptView, Option<ModifiedRequest>)> {
        let pending = self.queue.lock().unwrap().get(id).cloned()?;
        let view = pending.view.lock().unwrap().clone();
        let modified = pending.modified_request.lock().unwrap().clone();
        Some((view, modified))
    }

    pub fn update_modified_body_base64(&self, id: &str, body_base64: String) -> Result<(), String> {
        let queue = self.queue.lock().unwrap();
        let pending = queue
            .get(id)
            .ok_or_else(|| format!("intercepted request {id} not found"))?;
        let mut guard = pending.modified_request.lock().unwrap();
        let modified = guard.get_or_insert_with(ModifiedRequest::default);
        modified.body_base64 = Some(body_base64);
        Ok(())
    }

    pub fn drop_request(&self, id: &str) -> Result<(), String> {
        let pending = self
            .queue
            .lock()
            .unwrap()
            .remove(id)
            .ok_or_else(|| format!("intercepted request {id} not found"))?;
        let sender = pending
            .action
            .lock()
            .unwrap()
            .take()
            .ok_or_else(|| format!("intercepted request {id} already released"))?;
        let _ = sender.send(InterceptAction::drop());
        tracing::info!(request_id = %id, "intercepted request dropped");
        self.emit_queue();
        Ok(())
    }

    pub fn modify(&self, id: &str, payload: Value) -> Result<(), String> {
        let pending = self
            .queue
            .lock()
            .unwrap()
            .get(id)
            .cloned()
            .ok_or_else(|| format!("intercepted request {id} not found"))?;

        if pending.view.lock().unwrap().kind == "websocket" {
            let frame_value = payload
                .get("modified_frame")
                .or_else(|| payload.get("modifiedFrame"))
                .cloned()
                .ok_or_else(|| "missing modified_frame for websocket entry".to_string())?;
            let frame: ModifiedFrame = serde_json::from_value(frame_value)
                .map_err(|error| format!("invalid frame modifications: {error}"))?;
            *pending.modified_frame.lock().unwrap() = Some(frame.clone());
            pending.view.lock().unwrap().mark_frame_modified(&frame);
            self.emit_queue();
            return Ok(());
        }

        let request_value = payload
            .get("modified_request")
            .cloned()
            .unwrap_or_else(|| payload.clone());
        let request: ModifiedRequest = serde_json::from_value(request_value)
            .map_err(|error| format!("invalid request modifications: {error}"))?;
        let response: Option<ModifiedResponse> = payload
            .get("modified_response")
            .cloned()
            .map(serde_json::from_value)
            .transpose()
            .map_err(|error| format!("invalid response modifications: {error}"))?;

        *pending.modified_request.lock().unwrap() = Some(request.clone());
        if response.is_some() {
            *pending.modified_response.lock().unwrap() = response.clone();
        }
        pending
            .view
            .lock()
            .unwrap()
            .mark_modified(&request, response);
        self.emit_queue();
        Ok(())
    }

    pub fn queue(&self) -> Vec<InterceptView> {
        let queue = self.queue.lock().unwrap();
        let mut entries: Vec<(u64, InterceptView)> = queue
            .values()
            .map(|pending| (pending.seq, pending.view.lock().unwrap().clone()))
            .collect();
        entries.sort_by_key(|(seq, _)| *seq);
        entries.into_iter().map(|(_, view)| view).collect()
    }

    pub fn rules(&self) -> Vec<InterceptRule> {
        self.rules.read().unwrap().clone()
    }

    pub fn set_rules(&self, rules: Vec<InterceptRule>) -> Result<(), String> {
        {
            let store = self
                .rules_store
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            if let Some(store) = store.as_ref() {
                store.save(&rules)?;
            }
        }
        *self.rules.write().unwrap() = rules;
        Ok(())
    }

    pub fn switch_project(
        &self,
        store: Option<super::rules_store::InterceptRulesStore>,
    ) -> Option<String> {
        let (rules, warning) = match store.as_ref() {
            Some(store) => store.load(),
            None => (Vec::new(), None),
        };
        let mut guard = self
            .rules_store
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        *guard = store;
        drop(guard);
        *self.rules.write().unwrap() = rules;
        self.emit_queue();
        warning
    }

    fn release_all(&self) {
        let pending: Vec<Arc<PendingIntercept>> = self
            .queue
            .lock()
            .unwrap()
            .drain()
            .map(|(_, value)| value)
            .collect();
        for item in pending {
            let request = item.modified_request.lock().unwrap().clone();
            let response = item.modified_response.lock().unwrap().clone();
            let frame = item.modified_frame.lock().unwrap().clone();
            if let Some(sender) = item.action.lock().unwrap().take() {
                let _ = sender.send(InterceptAction {
                    action: "forward".to_string(),
                    modified_request: request,
                    modified_response: response,
                    modified_frame: frame,
                });
            }
        }
    }

    fn emit_status(&self) {
        let payload = serde_json::json!({ "enabled": self.is_enabled() });
        (self.emit)(events::INTERCEPT_STATUS_CHANGED, payload);
    }

    fn emit_queue(&self) {
        let payload = serde_json::to_value(self.queue()).unwrap_or(Value::Array(Vec::new()));
        (self.emit)(events::INTERCEPT_QUEUE_UPDATED, payload);
    }
}

#[cfg(test)]
#[path = "queue/tests.rs"]
mod tests;

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, RwLock};

use serde_json::Value;
use tauri::{AppHandle, Emitter};
use tokio::sync::oneshot;

use crate::events;

use super::rules::{any_rule_matches, InterceptRule};
use super::types::{InterceptAction, InterceptView, ModifiedRequest, ModifiedResponse};

type EmitEvent = Arc<dyn Fn(&'static str, Value) + Send + Sync>;

pub struct InterceptState {
    emit: EmitEvent,
    enabled: AtomicBool,
    rules: RwLock<Vec<InterceptRule>>,
    queue: Mutex<HashMap<String, Arc<PendingIntercept>>>,
    next_id: AtomicU64,
}

struct PendingIntercept {
    seq: u64,
    view: Mutex<InterceptView>,
    action: Mutex<Option<oneshot::Sender<InterceptAction>>>,
    modified_request: Mutex<Option<ModifiedRequest>>,
    modified_response: Mutex<Option<ModifiedResponse>>,
}

impl InterceptState {
    pub fn new(app: AppHandle) -> Self {
        let emit_app = app.clone();
        Self::with_emitter(Arc::new(move |event, payload| {
            if let Err(error) = emit_app.emit(event, payload) {
                tracing::warn!(%error, "failed to emit intercept event");
            }
        }))
    }

    fn with_emitter(emit: EmitEvent) -> Self {
        Self {
            emit,
            enabled: AtomicBool::new(false),
            rules: RwLock::new(Vec::new()),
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

    pub fn set_rules(&self, rules: Vec<InterceptRule>) {
        *self.rules.write().unwrap() = rules;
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
            if let Some(sender) = item.action.lock().unwrap().take() {
                let _ = sender.send(InterceptAction {
                    action: "forward".to_string(),
                    modified_request: request,
                    modified_response: response,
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
mod tests {
    use super::*;
    use serde_json::json;

    fn sample_view() -> InterceptView {
        InterceptView {
            id: String::new(),
            method: "GET".to_string(),
            url: "http://example.com/".to_string(),
            host: "example.com".to_string(),
            path: "/".to_string(),
            headers: HashMap::new(),
            body: String::new(),
            request_body: String::new(),
            content_type: String::new(),
            timestamp: "2026-10-25T12:00:00.000Z".to_string(),
            date_time: "2026-10-25T12:00:00.000Z".to_string(),
            is_modified: false,
            is_modified_camel: false,
            intercepted: true,
            target_port: 80,
            has_params: false,
            has_params_camel: false,
            is_tls: false,
            data_sequence: 0,
            status_code: 0,
            response_length: 0,
            duration: 0,
            modified_request: None,
            modified_response: None,
            decoded_body_base64: None,
            decoded_by: Vec::new(),
            body_decoded: false,
        }
    }

    #[tokio::test]
    async fn modifies_then_forwards_a_queued_request() {
        let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
        state.set_enabled(true);
        assert!(state.matches("GET", "http://example.com/", "example.com", ""));

        let (id, receiver) = state.enqueue(sample_view());
        assert_eq!(state.queue().len(), 1);

        state
            .modify(&id, json!({ "method": "POST", "body": "changed" }))
            .unwrap();
        let queued = state.queue();
        assert!(queued[0].is_modified);
        assert_eq!(queued[0].body, "changed");

        state.forward(&id).unwrap();
        let action = receiver.await.unwrap();
        assert_eq!(action.action, "forward");
        let modifications = action.modified_request.unwrap();
        assert_eq!(modifications.method.as_deref(), Some("POST"));
        assert!(state.queue().is_empty());
    }

    #[tokio::test]
    async fn disabling_releases_all_waiters() {
        let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
        state.set_enabled(true);
        let (_, receiver) = state.enqueue(sample_view());
        state.set_enabled(false);

        let action = receiver.await.unwrap();
        assert_eq!(action.action, "forward");
        assert!(state.queue().is_empty());
        assert!(!state.matches("GET", "http://example.com/", "example.com", ""));
    }

    #[tokio::test]
    async fn drops_a_queued_request() {
        let state = InterceptState::with_emitter(Arc::new(|_, _| {}));
        state.set_enabled(true);
        let (id, receiver) = state.enqueue(sample_view());
        state.drop_request(&id).unwrap();
        let action = receiver.await.unwrap();
        assert_eq!(action.action, "drop");
        assert!(state.queue().is_empty());
    }
}

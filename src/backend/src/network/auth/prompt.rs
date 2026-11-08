//! 平台认证凭据交互：认证失败时前端弹窗请求凭据（120s 超时后放行原响应）。

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tokio::sync::oneshot;

use crate::events::{EventSink, NETWORK_CREDENTIALS_REQUIRED};

pub const PROMPT_TIMEOUT_MS: u64 = 120_000;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CredentialReply {
    pub username: String,
    pub password: String,
    #[serde(default)]
    pub domain: String,
    #[serde(default)]
    pub domain_hostname: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CredentialPromptInfo {
    pub challenge_id: String,
    pub host: String,
    pub auth_type: String,
    pub realm: String,
    pub scheme: u16,
    pub auth_scope: String,
    pub timeout_ms: u64,
}

struct PendingPrompt {
    sender: oneshot::Sender<Option<CredentialReply>>,
}

pub struct CredentialPromptHub {
    pending: Mutex<HashMap<String, PendingPrompt>>,
    emit: EventSink,
}

impl CredentialPromptHub {
    pub fn new(emit: EventSink) -> Self {
        Self {
            pending: Mutex::new(HashMap::new()),
            emit,
        }
    }

    /// 广播弹窗请求并等待用户应答；超时或取消返回 None。
    pub async fn prompt(
        &self,
        host: &str,
        auth_type: &str,
        realm: &str,
        scheme: u16,
        auth_scope: &str,
    ) -> Option<CredentialReply> {
        let challenge_id = random_id();
        let (sender, receiver) = oneshot::channel();
        self.pending
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .insert(challenge_id.clone(), PendingPrompt { sender });
        let info = CredentialPromptInfo {
            challenge_id: challenge_id.clone(),
            host: host.to_string(),
            auth_type: auth_type.to_string(),
            realm: realm.to_string(),
            scheme,
            auth_scope: auth_scope.to_string(),
            timeout_ms: PROMPT_TIMEOUT_MS,
        };
        (self.emit)(
            NETWORK_CREDENTIALS_REQUIRED,
            serde_json::to_value(info).unwrap_or_default(),
        );
        let result = tokio::time::timeout(Duration::from_millis(PROMPT_TIMEOUT_MS), receiver).await;
        self.pending
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .remove(&challenge_id);
        match result {
            Ok(Ok(reply)) => reply,
            _ => None,
        }
    }

    /// 前端应答（`respond_network_credentials` 命令落点）。
    pub fn respond(
        &self,
        challenge_id: &str,
        reply: Option<CredentialReply>,
    ) -> Result<(), String> {
        let pending = self
            .pending
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .remove(challenge_id)
            .ok_or_else(|| format!("认证请求不存在或已超时: {challenge_id}"))?;
        let _ = pending.sender.send(reply);
        Ok(())
    }
}

fn random_id() -> String {
    use rand::RngCore;
    let mut bytes = [0u8; 12];
    rand::thread_rng().fill_bytes(&mut bytes);
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;

    fn hub() -> (CredentialPromptHub, Arc<Mutex<Vec<serde_json::Value>>>) {
        let captured = Arc::new(Mutex::new(Vec::new()));
        let recorded = Arc::clone(&captured);
        let emit: EventSink = Arc::new(move |_event, payload| {
            recorded.lock().unwrap().push(payload);
        });
        (CredentialPromptHub::new(emit), captured)
    }

    #[tokio::test]
    async fn prompt_resolves_with_reply() {
        let (hub, captured) = hub();
        let hub = Arc::new(hub);
        let responder = Arc::clone(&hub);
        let task =
            tokio::spawn(async move { responder.prompt("h", "digest", "r", 401, "origin").await });
        tokio::time::sleep(Duration::from_millis(30)).await;
        let challenge_id = captured.lock().unwrap()[0]["challengeId"]
            .as_str()
            .unwrap()
            .to_string();
        hub.respond(
            &challenge_id,
            Some(CredentialReply {
                username: "u".into(),
                password: "p".into(),
                ..Default::default()
            }),
        )
        .unwrap();
        let reply = task.await.unwrap().unwrap();
        assert_eq!(reply.username, "u");
    }

    #[tokio::test]
    async fn cancelling_prompt_returns_none() {
        let (hub, captured) = hub();
        let hub = Arc::new(hub);
        let responder = Arc::clone(&hub);
        let task =
            tokio::spawn(async move { responder.prompt("h", "basic", "r", 401, "origin").await });
        tokio::time::sleep(Duration::from_millis(30)).await;
        let challenge_id = captured.lock().unwrap()[0]["challengeId"]
            .as_str()
            .unwrap()
            .to_string();
        hub.respond(&challenge_id, None).unwrap();
        assert!(task.await.unwrap().is_none());
    }

    #[tokio::test]
    async fn respond_unknown_id_errors() {
        let (hub, _) = hub();
        assert!(hub.respond("missing", None).is_err());
    }
}

use std::time::Duration;

use tokio::sync::oneshot;
use tracing::warn;

use crate::intercept::{InterceptAction, InterceptState};

/// Waits for a UI decision; returns an automatic forward after the shared 30s timeout.
pub async fn wait_action(
    state: &InterceptState,
    request_id: String,
    receiver: oneshot::Receiver<InterceptAction>,
) -> InterceptAction {
    match tokio::time::timeout(Duration::from_secs(30), receiver).await {
        Ok(Ok(action)) => action,
        _ => {
            state.remove(&request_id);
            warn!(request_id = %request_id, "intercept wait timed out; forwarding original");
            InterceptAction::forward()
        }
    }
}

mod intercept_wait;
mod mock_bridge;
mod network_bridge;
mod persist_bridge;
pub(crate) mod pipeline_bridge;
mod request_flow;
mod request_hooks;
mod response_flow;
mod response_intercept;
mod response_persist;
mod session_hook;
mod tls_gate;
mod types;

pub use network_bridge::NetworkBridge;

use std::future::Future;
use std::sync::Arc;

use hudsucker::hyper::{Request, Response};
use hudsucker::{Body, HttpContext, HttpHandler, RequestOrResponse};

pub(crate) use types::CaptureState;
use types::Pending;

#[derive(Clone)]
pub struct CaptureHandler {
    state: Arc<CaptureState>,
    pending: Option<Pending>,
}

impl CaptureHandler {
    pub fn new(state: Arc<CaptureState>) -> Self {
        Self {
            state,
            pending: None,
        }
    }
}

impl HttpHandler for CaptureHandler {
    async fn should_intercept_connect(
        &mut self,
        context: &HttpContext,
        request: &Request<Body>,
    ) -> bool {
        tls_gate::record_connect(&self.state, context, request);
        true
    }

    async fn should_intercept_tls(
        &mut self,
        context: &HttpContext,
        client_hello: hudsucker::rustls::server::ClientHello<'_>,
    ) -> bool {
        // hudsucker 语义：true = MITM；tls_gate 返回 true = 命中直通，需取反。
        !tls_gate::bypass_tls(&self.state, context, client_hello)
    }

    async fn handle_request(
        &mut self,
        context: &HttpContext,
        request: Request<Body>,
    ) -> RequestOrResponse {
        request_flow::handle_request(&self.state, &mut self.pending, context, request).await
    }

    async fn handle_response(
        &mut self,
        _context: &HttpContext,
        response: Response<Body>,
    ) -> Response<Body> {
        let Some(pending) = self.pending.take() else {
            return response;
        };

        let bridge = &self.state.network_bridge;
        let response = bridge.on_response(&pending.request_view, response).await;
        response_flow::finish_response(Arc::clone(&self.state), pending, response).await
    }

    fn handle_error(
        &mut self,
        _context: &HttpContext,
        err: hyper_util::client::legacy::Error,
    ) -> impl Future<Output = Response<Body>> + Send {
        response_flow::handle_error(Arc::clone(&self.state), err)
    }
}

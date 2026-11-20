use hudsucker::hyper::{Method, Request};
use hudsucker::{Body, HttpContext};

use super::types::CaptureState;

/// CONNECT 到达即登记 authority，供 TLS 直通判定与 SNI 回退使用。
pub(super) fn record_connect(state: &CaptureState, context: &HttpContext, request: &Request<Body>) {
    if request.method() != Method::CONNECT {
        return;
    }
    let Some(authority) = request.uri().authority() else {
        return;
    };
    state
        .proxy_auto
        .record_connect(context.client_addr, authority.to_string());
}

/// true = 命中 TLS 直通，hudsucker 走原始隧道（无 MITM、无 HTTP 历史）。
pub(super) fn bypass_tls(
    state: &CaptureState,
    context: &HttpContext,
    client_hello: hudsucker::rustls::server::ClientHello<'_>,
) -> bool {
    let addr = context.client_addr;
    state.proxy_auto.mark_tls_seen(addr);
    let Some(record) = state.proxy_auto.connect_record(addr) else {
        // 无 CONNECT 记录（理论不达）：默认 MITM，不直通。
        return false;
    };
    let host = client_hello
        .server_name()
        .map(str::to_string)
        .unwrap_or_else(|| record.host());
    let port = record.port();
    let in_scope = state.intercept.in_scope(&format!("https://{host}:{port}"));
    let auto = state.proxy_auto.snapshot();
    auto.tls
        .bypass(&host, port, in_scope, auto.tls_apply_to_out_of_scope)
}

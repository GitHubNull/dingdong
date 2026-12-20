use hudsucker::hyper::{Response, StatusCode};
use hudsucker::Body;

use crate::intercept::{RequestFacts, ResponseFacts, RuleInput};

use super::intercept_wait;
use super::types::{CaptureState, Pending};
use crate::proxy::meta::{
    apply_response_modifications, build_response_intercept_view, error_response, headers_to_map,
    now, ResponseViewData,
};

/// Pauses buffered responses for UI editing. `Err` carries the synthetic drop response;
/// `Ok(bool)` 表示拦截后是否实际改写了响应。
pub async fn apply(
    state: &CaptureState,
    pending: &Pending,
    parts: &mut http::response::Parts,
    collected: &mut Vec<u8>,
) -> Result<bool, Response<Body>> {
    let response_headers = headers_to_map(&parts.headers);
    let response_content_type =
        crate::utils::http_decode::header_value(&response_headers, "content-type");
    let in_scope = state.intercept.in_scope(&pending.request_dto.url);
    let input = RuleInput {
        request: RequestFacts {
            method: &pending.request_dto.method,
            url: &pending.request_dto.url,
            host: &pending.request_dto.host,
            scheme: if pending.request_dto.is_tls {
                "https"
            } else {
                "http"
            },
            client_ip: &pending.client_ip,
            listener_port: pending.listener_port,
            headers: &pending.request_dto.headers,
            body: pending.request_dto.body.as_bytes(),
            content_type: &pending.request_dto.content_type,
            in_scope,
        },
        response: Some(ResponseFacts {
            body: collected,
            content_type: &response_content_type,
            status: parts.status.as_u16(),
        }),
        request_was_modified: pending.request_was_modified,
        request_was_intercepted: pending.request_was_intercepted,
    };
    if !state.intercept.response_matches(input) {
        return Ok(false);
    }

    let queued_at = now();
    let view = build_response_intercept_view(
        &pending.request_dto,
        &pending.request_dto.headers,
        pending.request_dto.body.as_bytes(),
        ResponseViewData {
            parts,
            headers: &response_headers,
            body: collected,
        },
        pending.start.elapsed().as_millis() as i64,
        &queued_at,
    );
    let (id, receiver) = state.intercept.enqueue(view);
    let action = intercept_wait::wait_action(&state.intercept, id, receiver).await;
    if action.action == "drop" {
        return Err(error_response(StatusCode::BAD_GATEWAY));
    }
    if let Some(modifications) = action.modified_response {
        return Ok(apply_response_modifications(
            parts,
            collected,
            &modifications,
            state.intercept.editing().update_content_length_on_response,
        ));
    }
    Ok(false)
}

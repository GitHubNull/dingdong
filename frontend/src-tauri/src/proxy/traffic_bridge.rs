use std::collections::HashMap;

use crate::db::RequestInsert;
use crate::dto::RequestDto;
use crate::traffic::{
    CaptureDecision, CaptureFilterSnapshot, RequestFacts, ResponseFacts, TrafficService,
};

/// 请求阶段判定：返回（是否立即标记为流量日志条目，响应阶段待复核的快照）。
pub fn decide_request(
    traffic: &TrafficService,
    data: &RequestInsert,
) -> (bool, Option<CaptureFilterSnapshot>) {
    let decision = traffic.evaluate_request(&RequestFacts {
        source: &data.source,
        method: &data.method,
        host: &data.host,
        path: &super::meta::traffic_path(&data.path, data.query.as_deref()),
        extension: data.file_extension.as_deref(),
        has_params: data.has_params,
        has_body_params: data.has_body_params,
        content_type: data.content_type.as_deref(),
        headers: &data.headers,
        body: &data.body,
    });
    match decision {
        CaptureDecision::Discard => (false, None),
        CaptureDecision::IncludeNow => (true, None),
        CaptureDecision::Pending(snapshot) => (false, Some(*snapshot)),
    }
}

pub fn should_promote(
    snapshot: Option<&CaptureFilterSnapshot>,
    status_code: i64,
    content_type: Option<&str>,
    headers: &HashMap<String, String>,
    body: &[u8],
) -> bool {
    snapshot.is_some_and(|snapshot| {
        TrafficService::evaluate_response(
            snapshot,
            &ResponseFacts {
                status_code,
                content_type,
                headers,
                body,
            },
        )
    })
}

pub fn promoted_dto(dto: &RequestDto, status_code: i64, size: i64) -> RequestDto {
    let mut promoted = dto.clone();
    promoted.status_code = status_code;
    promoted.response_length = size;
    promoted.has_response = true;
    promoted.logger_captured = true;
    promoted
}

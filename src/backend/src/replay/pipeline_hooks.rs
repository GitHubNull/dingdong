//! 流水线挂点（重放内核）：发送前把编辑后的明文变回线上格式；响应侧按
//! 「接收后 → 显示前」把密文变换为展示明文。Repeater/Intruder/Authz 共用内核，自动覆盖。

use std::collections::HashMap;

use crate::pipeline::{Direction, HookMessage, HookPoint, PipelineService};

/// 发送前：返回（可能改写的）url/headers/body；无生效图或无改动返回 None。
pub async fn apply_pre_send(
    pipeline: &PipelineService,
    method: &str,
    url: &str,
    headers: &HashMap<String, String>,
    body: &[u8],
) -> Option<(String, HashMap<String, String>, Vec<u8>)> {
    if !pipeline.has_live_graph(HookPoint::PreSend, Direction::Request) {
        return None;
    }
    let mut message = HookMessage::request(
        method,
        url,
        headers
            .iter()
            .map(|(k, v)| (k.clone(), v.clone()))
            .collect(),
        body.to_vec(),
    );
    let results = pipeline.run(HookPoint::PreSend, &mut message).await;
    if !results.iter().any(|result| result.applied) {
        return None;
    }
    Some((
        message.url,
        message.headers.into_iter().collect(),
        message.body,
    ))
}

/// 响应展示链：插件 PostReceive 之后依次跑流水线「接收后」→「显示前」；
/// 无生效图或无改动返回 None（调用方保留原值）。
pub async fn apply_pre_display(
    pipeline: &PipelineService,
    status_code: u16,
    headers: &HashMap<String, String>,
    body: &[u8],
    method: &str,
    url: &str,
) -> Option<Vec<u8>> {
    let has_post_receive = pipeline.has_live_graph(HookPoint::PostReceive, Direction::Response);
    let has_pre_display = pipeline.has_live_graph(HookPoint::PreDisplay, Direction::Response);
    if !has_post_receive && !has_pre_display {
        return None;
    }
    let mut message = HookMessage::response(
        status_code,
        headers
            .iter()
            .map(|(k, v)| (k.clone(), v.clone()))
            .collect(),
        body.to_vec(),
        method,
        url,
    );
    let mut applied = false;
    if has_post_receive {
        let results = pipeline.run(HookPoint::PostReceive, &mut message).await;
        applied |= results.iter().any(|result| result.applied);
    }
    if has_pre_display {
        let results = pipeline.run(HookPoint::PreDisplay, &mut message).await;
        applied |= results.iter().any(|result| result.applied);
    }
    applied.then_some(message.body)
}

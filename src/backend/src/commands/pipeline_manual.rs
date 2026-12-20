//! 手动执行流水线命令：对历史/流量/详情的 DB 持久化报文快照运行一张 `manual` 图。
//! 命令本身不写 DB/不发网络/不发 `pipeline:debug`/`pipeline:trace` 事件；
//! 图内显式配置的 httpRequest/exec/file 等节点按用户选定的可信本地图执行。

use std::collections::BTreeMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::State;

use crate::commands::pipeline::{enum_str, PipelineNodeOutcomeDto};
use crate::pipeline::{Direction, HookMessage};
use crate::state::AppState;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineManualRunInput {
    /// 请求 ID：接受 number 或纯数字字符串。
    pub request_id: Value,
    /// 处理侧：`request` | `response`。
    pub side: String,
    pub graph_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineManualRunDto {
    pub request_id: i64,
    pub side: String,
    pub graph_id: String,
    pub graph_name: String,
    pub ok: bool,
    pub applied: bool,
    pub error: Option<String>,
    pub direction: String,
    pub method: String,
    pub url: String,
    pub status_code: u16,
    pub headers: BTreeMap<String, String>,
    pub body_base64: String,
    pub duration_ms: u64,
    pub outcomes: Vec<PipelineNodeOutcomeDto>,
}

fn parse_request_id(value: &Value) -> Result<i64, String> {
    let id = match value {
        Value::Number(number) => number
            .as_i64()
            .ok_or_else(|| "requestId 必须为正整数".to_string())?,
        Value::String(text) => {
            let trimmed = text.trim();
            if trimmed.is_empty() || !trimmed.bytes().all(|byte| byte.is_ascii_digit()) {
                return Err(format!("requestId 非法: {text}"));
            }
            trimmed
                .parse::<i64>()
                .map_err(|_| format!("requestId 非法: {text}"))?
        }
        _ => return Err("requestId 非法".to_string()),
    };
    if id <= 0 {
        return Err(format!("requestId 必须为正整数: {id}"));
    }
    Ok(id)
}

fn decode_body(body_base64: &str, label: &str) -> Result<Vec<u8>, String> {
    STANDARD
        .decode(body_base64.trim())
        .map_err(|error| format!("{label} base64 解码失败: {error}"))
}

/// 手动执行一张已保存的手动图（`hook=manual && enabled && 方向匹配`），
/// 输入为 DB 持久化快照（不经过插件 `decode_detail`）。
#[tauri::command]
pub async fn pipeline_manual_run(
    state: State<'_, AppState>,
    input: PipelineManualRunInput,
) -> Result<PipelineManualRunDto, String> {
    run_manual(&state.db, &state.pipeline, input).await
}

pub(crate) async fn run_manual(
    db: &crate::db::Db,
    pipeline: &crate::pipeline::PipelineService,
    input: PipelineManualRunInput,
) -> Result<PipelineManualRunDto, String> {
    let request_id = parse_request_id(&input.request_id)?;
    let side = match input.side.as_str() {
        "request" => "request",
        "response" => "response",
        other => return Err(format!("未知处理侧: {other}")),
    };
    let side_direction = if side == "response" {
        Direction::Response
    } else {
        Direction::Request
    };
    let detail = db
        .get_request(request_id)
        .await?
        .ok_or_else(|| format!("请求 {request_id} 不存在或已被删除"))?;
    let method = detail.request.method.clone();
    let url = detail.request.url.clone();
    let mut message = if side == "request" {
        let body = decode_body(&detail.request.body, "请求体")?;
        let headers: BTreeMap<String, String> = detail
            .request
            .headers
            .iter()
            .map(|(name, value)| (name.clone(), value.clone()))
            .collect();
        HookMessage::request(&method, &url, headers, body)
    } else {
        let response = detail
            .response
            .as_ref()
            .ok_or_else(|| "该请求没有响应数据，无法处理响应侧".to_string())?;
        let body = decode_body(&response.body, "响应体")?;
        let headers: BTreeMap<String, String> = response
            .headers
            .iter()
            .map(|(name, value)| (name.clone(), value.clone()))
            .collect();
        let status_code = response.status_code.clamp(0, i64::from(u16::MAX)) as u16;
        HookMessage::response(status_code, headers, body, &method, &url)
    };

    let config = pipeline.config();
    let outcome = pipeline
        .run_manual_graph(&config, input.graph_id.trim(), side_direction, &mut message)
        .await?;
    let failed = outcome.result.outcomes.iter().find(|item| !item.ok);
    let ok = failed.is_none();
    let error = failed.map(|item| {
        item.error
            .clone()
            .unwrap_or_else(|| format!("节点「{}」执行失败", item.node_name))
    });
    let duration_ms = outcome.result.duration_ms;
    let outcomes = outcome
        .result
        .outcomes
        .into_iter()
        .map(PipelineNodeOutcomeDto::from)
        .collect();
    Ok(PipelineManualRunDto {
        request_id,
        side: side.to_string(),
        graph_id: outcome.graph_id,
        graph_name: outcome.graph_name,
        ok,
        applied: outcome.result.applied,
        error,
        direction: enum_str(&message.direction),
        method: message.method,
        url: message.url,
        status_code: message.status_code,
        headers: message.headers,
        body_base64: STANDARD.encode(&message.body),
        duration_ms,
        outcomes,
    })
}

#[cfg(test)]
#[path = "pipeline_manual_tests.rs"]
mod tests;

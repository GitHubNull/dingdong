//! 流水线命令：配置读写走泛型 scoped 命令（kind="pipeline"），此处提供
//! 图校验、试算、注入触发、Go 脚本编译测试、Go 环境探测与 YAML 导入导出。

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::State;

use crate::pipeline::transfer::{self, ImportOutcome};
use crate::pipeline::{GoScriptDef, Graph, GraphRunResult, HookMessage, NodeKind, PipelineConfig};
use crate::state::AppState;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineTestRunDto {
    pub applied: bool,
    pub direction: String,
    pub method: String,
    pub url: String,
    pub status_code: u16,
    pub headers: BTreeMap<String, String>,
    pub body_base64: String,
    pub vars: BTreeMap<String, String>,
    pub outcomes: Vec<PipelineNodeOutcomeDto>,
    pub steps: Vec<PipelineStepDto>,
    /// 实际有数据流过的边（试算/注入流动画用）。
    pub edges: Vec<PipelineEdgeTraceDto>,
    pub duration_ms: u64,
    pub trace_version: u32,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineNodeOutcomeDto {
    pub node_id: String,
    pub node_name: String,
    pub ok: bool,
    pub skipped: bool,
    pub error: Option<String>,
    pub duration_ms: u64,
    pub active: bool,
    pub ports: Vec<u32>,
    pub frames_in: usize,
    pub frames_out: usize,
    pub dropped: usize,
    pub at_ms: u64,
}

impl From<crate::pipeline::NodeOutcome> for PipelineNodeOutcomeDto {
    fn from(outcome: crate::pipeline::NodeOutcome) -> Self {
        Self {
            node_id: outcome.node_id,
            node_name: outcome.node_name,
            ok: outcome.ok,
            skipped: outcome.skipped,
            error: outcome.error,
            duration_ms: outcome.duration_ms,
            active: outcome.active,
            ports: outcome.ports,
            frames_in: outcome.frames_in,
            frames_out: outcome.frames_out,
            dropped: outcome.dropped,
            at_ms: outcome.at_ms,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineStepDto {
    pub node_id: String,
    pub node_name: String,
    pub kind: NodeKind,
    pub ok: bool,
    pub skipped: bool,
    pub error: Option<String>,
    pub duration_ms: u64,
    pub active: bool,
    pub ports: Vec<u32>,
    pub at_ms: u64,
    pub direction: String,
    pub method: String,
    pub url: String,
    pub status_code: u16,
    pub headers: BTreeMap<String, String>,
    pub body_base64: String,
    pub vars: BTreeMap<String, String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineEdgeTraceDto {
    pub from: String,
    pub to: String,
    pub from_port: u32,
    pub frames: usize,
}

/// 校验整张流水线配置（环/悬空连线/注释连线/脚本引用/限额）。
#[tauri::command]
pub fn pipeline_validate(config: Value) -> Result<(), String> {
    let mut config: PipelineConfig =
        serde_json::from_value(config).map_err(|error| format!("解析流水线配置失败: {error}"))?;
    config.normalize();
    config.validate()
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineTestRunInput {
    pub graph: Value,
    /// 草稿脚本库（未保存的 Go 脚本也能试算）；缺省回退已保存配置。
    #[serde(default)]
    pub scripts: Option<Vec<GoScriptDef>>,
    pub direction: String,
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub status_code: u16,
    #[serde(default)]
    pub headers: BTreeMap<String, String>,
    pub body_base64: String,
}

/// 试算一张（可未保存的）图：输入样例报文，返回逐节点结果与最终报文。
#[tauri::command]
pub async fn pipeline_test_run(
    state: State<'_, AppState>,
    input: PipelineTestRunInput,
) -> Result<PipelineTestRunDto, String> {
    use base64::Engine;
    let graph: Graph =
        serde_json::from_value(input.graph).map_err(|error| format!("解析图失败: {error}"))?;
    let body = base64::engine::general_purpose::STANDARD
        .decode(input.body_base64.trim())
        .map_err(|error| format!("bodyBase64 非法: {error}"))?;
    let message = HookMessage {
        direction: if input.direction == "response" {
            crate::pipeline::Direction::Response
        } else {
            crate::pipeline::Direction::Request
        },
        method: input.method,
        url: input.url,
        status_code: input.status_code,
        headers: input.headers,
        body,
        content_type: String::new(),
    };
    let (result, final_message, ctx) = state
        .pipeline
        .test_run(&graph, &message, input.scripts.as_deref())
        .await?;
    let applied = result.applied;
    Ok(build_run_dto(
        result,
        &final_message,
        collect_vars(&ctx),
        applied,
    ))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineInjectInput {
    pub graph: Value,
    pub node_id: String,
    /// 草稿脚本库（未保存的 Go 脚本也能触发）；缺省回退已保存配置。
    #[serde(default)]
    pub scripts: Option<Vec<GoScriptDef>>,
}

/// 手动触发 inject 节点：以其参数为种子报文，只跑该节点及其下游子图。
#[tauri::command]
pub async fn pipeline_inject_run(
    state: State<'_, AppState>,
    input: PipelineInjectInput,
) -> Result<PipelineTestRunDto, String> {
    let graph: Graph =
        serde_json::from_value(input.graph).map_err(|error| format!("解析图失败: {error}"))?;
    let (result, final_message, ctx) = state
        .pipeline
        .inject_run(&graph, &input.node_id, input.scripts.as_deref())
        .await?;
    let applied = result.outcomes.iter().all(|outcome| outcome.ok);
    Ok(build_run_dto(
        result,
        &final_message,
        collect_vars(&ctx),
        applied,
    ))
}

/// 编译测试一个 Go 脚本节点定义。
#[tauri::command]
pub async fn pipeline_compile_script(
    state: State<'_, AppState>,
    script: Value,
) -> Result<(), String> {
    let script: GoScriptDef =
        serde_json::from_value(script).map_err(|error| format!("解析脚本失败: {error}"))?;
    state.pipeline.compile_script(&script).await
}

/// 实时轨迹开关：开启后真实流量经门控推送 pipeline:trace 事件。
#[tauri::command]
pub fn pipeline_set_trace(state: State<'_, AppState>, enabled: bool) -> bool {
    state.pipeline.set_trace_enabled(enabled);
    state.pipeline.trace_enabled()
}

/// Go 工具链是否可用（前端据此置灰脚本节点）。
#[tauri::command]
pub async fn pipeline_go_available() -> bool {
    tokio::process::Command::new("go")
        .arg("version")
        .output()
        .await
        .map(|output| output.status.success())
        .unwrap_or(false)
}

/// 导出 YAML：`kind="graph"` 需 `graphId`（自动打包引用的 Go 脚本），`kind="config"` 导出整份配置。
#[tauri::command]
pub fn pipeline_export_yaml(
    config: Value,
    kind: String,
    graph_id: Option<String>,
) -> Result<String, String> {
    let mut config: PipelineConfig =
        serde_json::from_value(config).map_err(|error| format!("解析流水线配置失败: {error}"))?;
    config.normalize();
    match kind.as_str() {
        "graph" => {
            let graph_id = graph_id.ok_or_else(|| "导出单图需要 graphId".to_string())?;
            transfer::export_graph_yaml(&config, &graph_id)
        }
        "config" => transfer::export_config_yaml(&config),
        other => Err(format!("未知导出类型: {other}")),
    }
}

/// 导入 YAML：自动识别单图/整份；`mode` 仅整份配置生效（`merge` 默认 / `replace`）。
#[tauri::command]
pub fn pipeline_import_yaml(
    yaml: String,
    current: Value,
    mode: Option<String>,
) -> Result<ImportOutcome, String> {
    let mut current: PipelineConfig = serde_json::from_value(current)
        .map_err(|error| format!("解析当前流水线配置失败: {error}"))?;
    current.normalize();
    transfer::import_yaml(&yaml, &current, mode.as_deref().unwrap_or("merge"))
}

fn collect_vars(ctx: &crate::pipeline::ExecContext) -> BTreeMap<String, String> {
    ctx.vars()
        .iter()
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect()
}

fn build_run_dto(
    result: GraphRunResult,
    final_message: &HookMessage,
    vars: BTreeMap<String, String>,
    applied: bool,
) -> PipelineTestRunDto {
    use base64::Engine;
    let encoder = base64::engine::general_purpose::STANDARD;
    let edges = result
        .edges
        .iter()
        .map(|edge| PipelineEdgeTraceDto {
            from: edge.from.clone(),
            to: edge.to.clone(),
            from_port: edge.from_port,
            frames: edge.frames,
        })
        .collect();
    let duration_ms = result.duration_ms;
    let result_trace_version = result.trace_version;
    let outcomes = result
        .outcomes
        .into_iter()
        .map(PipelineNodeOutcomeDto::from)
        .collect();
    let steps = result
        .steps
        .into_iter()
        .map(|step| PipelineStepDto {
            node_id: step.node_id,
            node_name: step.node_name,
            kind: step.kind,
            ok: step.ok,
            skipped: step.skipped,
            error: step.error,
            duration_ms: step.duration_ms,
            active: step.active,
            ports: step.ports,
            at_ms: step.at_ms,
            direction: enum_str(&step.message.direction),
            method: step.message.method,
            url: step.message.url,
            status_code: step.message.status_code,
            headers: step.message.headers,
            body_base64: encoder.encode(&step.message.body),
            vars: step.vars,
        })
        .collect();
    PipelineTestRunDto {
        applied,
        direction: enum_str(&final_message.direction),
        method: final_message.method.clone(),
        url: final_message.url.clone(),
        status_code: final_message.status_code,
        headers: final_message.headers.clone(),
        body_base64: encoder.encode(&final_message.body),
        vars,
        outcomes,
        steps,
        edges,
        duration_ms,
        trace_version: result_trace_version,
    }
}

pub(crate) fn enum_str<T: Serialize>(value: &T) -> String {
    serde_json::to_value(value)
        .ok()
        .and_then(|value| value.as_str().map(str::to_string))
        .unwrap_or_default()
}

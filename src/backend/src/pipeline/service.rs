//! 流水线服务：配置快照、按钩子+方向执行图、脚本编译测试与试算。

use std::path::PathBuf;
use std::sync::{Arc, RwLock, RwLockReadGuard, RwLockWriteGuard};

use serde_json::{json, Value};
use tracing::warn;

use crate::events::{EventSink, PIPELINE_DEBUG};
use crate::project::manager::ProjectDirty;

use super::context::ExecContext;
use super::engine::{self, GraphRunResult, StepSnapshot, TraceMode};
use super::go_node;
use super::model::{param_str, Direction, GoScriptDef, Graph, HookPoint, NodeKind, PipelineConfig};
use super::ports::HookMessage;
use super::store::PipelineStore;
use super::trace::TraceGate;

struct ServiceState {
    config: Arc<PipelineConfig>,
}

pub struct PipelineService {
    store: RwLock<Option<PipelineStore>>,
    state: RwLock<ServiceState>,
    cache_dir: PathBuf,
    emit: Option<EventSink>,
    trace: TraceGate,
    #[allow(dead_code)]
    dirty: Option<Arc<ProjectDirty>>,
}

impl PipelineService {
    pub fn new(
        store: Option<PipelineStore>,
        cache_dir: impl Into<PathBuf>,
        dirty: Option<Arc<ProjectDirty>>,
    ) -> Self {
        let (state, warning) = Self::load_state(store.as_ref());
        if let Some(warning) = warning {
            warn!("{}", warning);
        }
        Self {
            store: RwLock::new(store),
            state: RwLock::new(state),
            cache_dir: cache_dir.into(),
            emit: None,
            trace: TraceGate::default(),
            dirty,
        }
    }

    /// 实时轨迹开关（pipeline:trace 事件；关闭时零序列化零事件）。
    pub fn set_trace_enabled(&self, enabled: bool) {
        self.trace.set_enabled(enabled);
    }

    pub fn trace_enabled(&self) -> bool {
        self.trace.enabled()
    }

    /// 注入事件出口（`pipeline:debug` 实时调试事件）；不调用则不推送。
    pub fn with_emitter(mut self, emit: EventSink) -> Self {
        self.emit = Some(emit);
        self
    }

    fn load_state(store: Option<&PipelineStore>) -> (ServiceState, Option<String>) {
        let Some(store) = store else {
            return (
                ServiceState {
                    config: Arc::new(PipelineConfig::default()),
                },
                None,
            );
        };
        let loaded = store.load();
        (
            ServiceState {
                config: Arc::new(loaded.config),
            },
            loaded.warning,
        )
    }

    pub fn config(&self) -> Arc<PipelineConfig> {
        Arc::clone(&read(&self.state).config)
    }

    pub fn reload(&self) -> Option<String> {
        let store_guard = read(&self.store);
        let (state, warning) = Self::load_state(store_guard.as_ref());
        drop(store_guard);
        let mut current = write(&self.state);
        *current = state;
        if let Some(warning) = &warning {
            warn!("{}", warning);
        }
        warning
    }

    pub fn switch_project(&self, store: Option<PipelineStore>) -> Option<String> {
        {
            let mut current_store = write(&self.store);
            *current_store = store;
        }
        self.reload()
    }

    /// 指定钩子 + 方向是否有生效图（挂点用于短路，零配置零开销）。
    /// 钩子启用互斥：每钩子至多一张启用图。
    pub fn has_live_graph(&self, hook: HookPoint, direction: Direction) -> bool {
        let config = self.config();
        config.enabled
            && config
                .enabled_graph(hook)
                .is_some_and(|graph| graph.direction.matches(direction))
    }

    /// 执行指定钩子唯一启用图（方向匹配时）。图级原子生效：
    /// 图内任一节点失败，该图改动整体放弃，线上原样放行。
    pub async fn run(&self, hook: HookPoint, message: &mut HookMessage) -> Vec<GraphRunResult> {
        let config = self.config();
        if !config.enabled || !hook.is_live() {
            return Vec::new();
        }
        let Some(graph) = config
            .enabled_graph(hook)
            .filter(|graph| graph.direction.matches(message.direction))
            .cloned()
        else {
            return Vec::new();
        };
        let scripts: Vec<GoScriptDef> = config.scripts.clone();
        let emit = self.emit.clone();
        let mut ctx = ExecContext::new();
        let result = engine::run_graph_with_mode(
            &graph,
            &scripts,
            &self.cache_dir,
            message,
            &mut ctx,
            Some(TraceMode::DebugOnly),
        )
        .await;
        if let Some(emit) = &emit {
            emit_debug_steps(emit, &graph, "live", result.applied, &result.steps);
        }
        self.emit_live_trace(&graph, message.direction, &result);
        vec![result]
    }

    /// 试算：对样例报文跑一张（可未保存的）图，返回逐节点出入参与最终报文。
    /// `scripts` 为草稿脚本库（未保存的 Go 脚本也能试算）；缺省回退已保存配置。
    pub async fn test_run(
        &self,
        graph: &Graph,
        message: &HookMessage,
        scripts: Option<&[GoScriptDef]>,
    ) -> Result<(GraphRunResult, HookMessage, ExecContext), String> {
        let mut scratch = message.clone();
        let mut ctx = ExecContext::new();
        let scripts = scripts
            .map(<[GoScriptDef]>::to_vec)
            .unwrap_or_else(|| self.config().scripts.clone());
        let result = engine::run_graph_with_mode(
            graph,
            &scripts,
            &self.cache_dir,
            &mut scratch,
            &mut ctx,
            Some(TraceMode::All),
        )
        .await;
        Ok((result, scratch, ctx))
    }

    /// 手动触发一张图里的 inject 节点：以其参数构造种子报文，只跑该节点及其下游子图。
    /// `scripts` 为草稿脚本库（未保存的 Go 脚本也能触发）；缺省回退已保存配置。
    pub async fn inject_run(
        &self,
        graph: &Graph,
        node_id: &str,
        scripts: Option<&[GoScriptDef]>,
    ) -> Result<(GraphRunResult, HookMessage, ExecContext), String> {
        let node = graph
            .nodes
            .iter()
            .find(|node| node.id == node_id)
            .ok_or_else(|| format!("节点 {node_id} 不存在"))?;
        if node.kind != NodeKind::Inject {
            return Err("只有注入节点可以手动触发".to_string());
        }
        let direction = match param_str(&node.params, "direction").as_str() {
            "response" => Direction::Response,
            "request" => Direction::Request,
            _ if graph.direction == Direction::Response => Direction::Response,
            _ => Direction::Request,
        };
        let mut ctx = ExecContext::new();
        let mut message = super::engine_nodes_core::seed_from_inject(node, direction, &mut ctx);
        let subgraph = engine::downstream_subgraph(graph, node_id)?;
        let scripts = scripts
            .map(<[GoScriptDef]>::to_vec)
            .unwrap_or_else(|| self.config().scripts.clone());
        let result = engine::run_graph_with_mode(
            &subgraph,
            &scripts,
            &self.cache_dir,
            &mut message,
            &mut ctx,
            Some(TraceMode::All),
        )
        .await;
        Ok((result, message, ctx))
    }

    /// 编译测试脚本（试算/脚本管理用）。
    pub async fn compile_script(&self, script: &GoScriptDef) -> Result<(), String> {
        go_node::compile_script(&self.cache_dir, script)
            .await
            .map(|_| ())
    }

    /// 门控通过后向 `pipeline:trace` 推送一次轻量运行轨迹（不含 body/vars/headers）。
    fn emit_live_trace(&self, graph: &Graph, direction: Direction, result: &GraphRunResult) {
        let Some(run_seq) = self.trace.try_acquire() else {
            return;
        };
        let Some(emit) = &self.emit else {
            return;
        };
        const MAX_TRACE_NODES: usize = 200;
        let truncated = result.outcomes.len() > MAX_TRACE_NODES;
        let nodes: Vec<Value> = result
            .outcomes
            .iter()
            .take(MAX_TRACE_NODES)
            .map(|outcome| {
                json!({
                    "nodeId": outcome.node_id,
                    "nodeName": outcome.node_name,
                    "kind": outcome_kind(graph, &outcome.node_id),
                    "active": outcome.active,
                    "ok": outcome.ok,
                    "skipped": outcome.skipped,
                    "error": outcome.error,
                    "ports": outcome.ports,
                    "framesIn": outcome.frames_in,
                    "framesOut": outcome.frames_out,
                    "dropped": outcome.dropped,
                    "durationMs": outcome.duration_ms,
                    "atMs": outcome.at_ms,
                })
            })
            .collect();
        let edges: Vec<Value> = result
            .edges
            .iter()
            .map(|edge| {
                json!({
                    "from": edge.from,
                    "to": edge.to,
                    "fromPort": edge.from_port,
                    "frames": edge.frames,
                })
            })
            .collect();
        let failed_node_id = result
            .outcomes
            .iter()
            .find(|outcome| !outcome.ok)
            .map(|outcome| outcome.node_id.clone());
        emit(
            crate::events::PIPELINE_TRACE,
            json!({
                "source": "live",
                "runSeq": run_seq,
                "at": now_millis(),
                "graphId": graph.id,
                "graphName": graph.name,
                "hook": enum_key(&graph.hook),
                "direction": enum_key(&direction),
                "applied": result.applied,
                "durationMs": result.duration_ms,
                "droppedRuns": self.trace.dropped_runs(),
                "truncated": truncated,
                "nodes": nodes,
                "edges": edges,
                "failedNodeId": failed_node_id,
            }),
        );
    }
}

fn outcome_kind(graph: &Graph, node_id: &str) -> String {
    graph
        .nodes
        .iter()
        .find(|node| node.id == node_id)
        .map(|node| enum_key(&node.kind))
        .unwrap_or_default()
}

fn read<T>(lock: &RwLock<T>) -> RwLockReadGuard<'_, T> {
    lock.read().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn write<T>(lock: &RwLock<T>) -> RwLockWriteGuard<'_, T> {
    lock.write()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn emit_debug_steps(
    emit: &EventSink,
    graph: &Graph,
    source: &str,
    applied: bool,
    steps: &[StepSnapshot],
) {
    for step in steps {
        emit(PIPELINE_DEBUG, debug_payload(graph, source, applied, step));
    }
}

fn debug_payload(graph: &Graph, source: &str, applied: bool, step: &StepSnapshot) -> Value {
    use base64::Engine;
    let node = graph.nodes.iter().find(|node| node.id == step.node_id);
    let label = node
        .map(|node| param_str(&node.params, "label"))
        .filter(|label| !label.is_empty())
        .unwrap_or_else(|| step.node_name.clone());
    let output = node
        .map(|node| param_str(&node.params, "output"))
        .filter(|output| !output.is_empty())
        .unwrap_or_else(|| "all".to_string());
    json!({
        "source": source,
        "graphId": graph.id,
        "graphName": graph.name,
        "hook": enum_key(&graph.hook),
        "nodeId": step.node_id,
        "nodeName": step.node_name,
        "kind": enum_key(&step.kind),
        "label": label,
        "output": output,
        "ok": step.ok,
        "skipped": step.skipped,
        "error": step.error,
        "durationMs": step.duration_ms,
        "applied": applied,
        "message": {
            "direction": enum_key(&step.message.direction),
            "method": step.message.method,
            "url": step.message.url,
            "statusCode": step.message.status_code,
            "headers": step.message.headers,
            "bodyBase64": base64::engine::general_purpose::STANDARD.encode(&step.message.body),
        },
        "vars": step.vars,
        "timestamp": now_millis(),
    })
}

fn enum_key<T: serde::Serialize>(value: &T) -> String {
    serde_json::to_value(value)
        .ok()
        .and_then(|value| value.as_str().map(str::to_string))
        .unwrap_or_default()
}

fn now_millis() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0)
}

#[path = "service_manual.rs"]
mod service_manual;

#[cfg(test)]
#[path = "service_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "service_manual_tests.rs"]
mod manual_tests;

#[cfg(test)]
#[path = "service_trace_tests.rs"]
mod trace_tests;

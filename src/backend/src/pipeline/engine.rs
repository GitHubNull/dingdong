//! 执行器：拓扑排序 + 激活传播；图级原子 fail-open；Main/Seq 双平面（共享写权令牌 + 只读帧流），
//! 无激活包到达的分支整枝跳过；旧 11 节点恒单端口发 Main，保持旧图等价。

use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::Path;
use std::time::{Duration, Instant};

use tracing::warn;

use super::context::ExecContext;
use super::engine_types::{EdgeTrace, Packet};
use super::model::{param_bool, param_str, Edge, GoScriptDef, Graph, Node, NodeKind};
use super::ports::HookMessage;

pub const MAX_NODE_TIMEOUT: Duration = Duration::from_secs(30);
pub const DEFAULT_NODE_TIMEOUT: Duration = Duration::from_secs(10);
/// 轨迹载荷结构版本（前端据此识别增量字段）。
pub const TRACE_VERSION: u32 = 1;

/// 步进追踪模式：不传（None）=线上默认零开销；DebugOnly=仅带 listenLive 的 debug 节点留快照；
/// All=每个节点执行后都留快照（试算 / inject 触发）；Flow=仅节点/边轻量流信息（实时轨迹事件）。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TraceMode {
    DebugOnly,
    All,
    /// W6 实时轨迹事件使用（仅轻量节点/边流信息，不留报文快照）。
    #[allow(dead_code)]
    Flow,
}

#[derive(Debug, Clone)]
pub struct NodeOutcome {
    pub node_id: String,
    pub node_name: String,
    pub ok: bool,
    pub skipped: bool,
    pub error: Option<String>,
    pub duration_ms: u64,
    /// 是否有激活包到达（无入边源节点视为 true）。
    pub active: bool,
    /// 实际发出数据的端口。
    pub ports: Vec<u32>,
    pub frames_in: usize,
    pub frames_out: usize,
    pub dropped: usize,
    /// 相对运行起点的毫秒时间（前端流动画排序用）。
    pub at_ms: u64,
}

impl NodeOutcome {
    pub(super) fn new(node: &Node, at_ms: u64) -> Self {
        Self {
            node_id: node.id.clone(),
            node_name: node.name.clone(),
            ok: true,
            skipped: false,
            error: None,
            duration_ms: 0,
            active: true,
            ports: Vec::new(),
            frames_in: 0,
            frames_out: 0,
            dropped: 0,
            at_ms,
        }
    }
}

/// 单步快照：节点执行后的报文与上下文变量（调试窗口展示用）。
#[derive(Debug, Clone)]
pub struct StepSnapshot {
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
    pub message: HookMessage,
    pub vars: BTreeMap<String, String>,
}

#[derive(Debug, Clone)]
pub struct GraphRunResult {
    /// 图是否实际改动了报文（全部失败/跳过时为 false）。
    pub applied: bool,
    pub outcomes: Vec<NodeOutcome>,
    pub steps: Vec<StepSnapshot>,
    /// 实际有数据流过的边（按激活顺序）。
    pub edges: Vec<EdgeTrace>,
    pub duration_ms: u64,
    pub trace_version: u32,
}

impl GraphRunResult {
    fn empty() -> Self {
        Self {
            applied: false,
            outcomes: Vec::new(),
            steps: Vec::new(),
            edges: Vec::new(),
            duration_ms: 0,
            trace_version: TRACE_VERSION,
        }
    }
}

/// Kahn 拓扑排序；发现环返回错误。孤立节点按声明序纳入。
pub fn topological_order(graph: &Graph) -> Result<Vec<&Node>, String> {
    let index: HashMap<&str, usize> = graph
        .nodes
        .iter()
        .enumerate()
        .map(|(index, node)| (node.id.as_str(), index))
        .collect();
    if index.len() != graph.nodes.len() {
        return Err("存在重复节点 ID".to_string());
    }
    let mut indegree: HashMap<&str, usize> = HashMap::new();
    let mut downstream: HashMap<&str, Vec<&str>> = HashMap::new();
    for node in &graph.nodes {
        indegree.entry(node.id.as_str()).or_insert(0);
    }
    for edge in &graph.edges {
        if !index.contains_key(edge.from.as_str()) || !index.contains_key(edge.to.as_str()) {
            return Err("存在悬空连线".to_string());
        }
        *indegree.entry(edge.to.as_str()).or_insert(0) += 1;
        downstream
            .entry(edge.from.as_str())
            .or_default()
            .push(edge.to.as_str());
    }
    let mut ready: Vec<&str> = graph
        .nodes
        .iter()
        .filter(|node| indegree.get(node.id.as_str()).copied().unwrap_or(0) == 0)
        .map(|node| node.id.as_str())
        .collect();
    let mut order: Vec<&Node> = Vec::with_capacity(graph.nodes.len());
    while let Some(id) = ready.first().copied() {
        ready.remove(0);
        let node = &graph.nodes[index[id]];
        order.push(node);
        if let Some(tos) = downstream.get(id) {
            for to in tos {
                let entry = indegree.entry(to).or_insert(0);
                *entry -= 1;
                if *entry == 0 {
                    ready.push(to);
                }
            }
        }
    }
    if order.len() != graph.nodes.len() {
        return Err("存在环形连线".to_string());
    }
    Ok(order)
}

/// 执行一张图：在报文副本上跑激活传播，任一节点失败则放弃整图改动（fail-open）。
#[cfg(test)]
pub async fn run_graph(
    graph: &Graph,
    scripts: &[GoScriptDef],
    cache_dir: &Path,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> GraphRunResult {
    run_graph_with_mode(graph, scripts, cache_dir, message, ctx, None).await
}

/// 从 `start_id` 出发收集可达节点构成的子图（注入节点触发下游用）。
pub fn downstream_subgraph(graph: &Graph, start_id: &str) -> Result<Graph, String> {
    if !graph.nodes.iter().any(|node| node.id == start_id) {
        return Err(format!("节点 {start_id} 不存在"));
    }
    let mut reachable: HashSet<&str> = HashSet::new();
    reachable.insert(start_id);
    let mut queue: Vec<&str> = vec![start_id];
    while let Some(current) = queue.pop() {
        for edge in &graph.edges {
            if edge.from == current && reachable.insert(edge.to.as_str()) {
                queue.push(edge.to.as_str());
            }
        }
    }
    let nodes = graph
        .nodes
        .iter()
        .filter(|node| reachable.contains(node.id.as_str()))
        .cloned()
        .collect();
    let edges = graph
        .edges
        .iter()
        .filter(|edge| {
            reachable.contains(edge.from.as_str()) && reachable.contains(edge.to.as_str())
        })
        .cloned()
        .collect();
    Ok(Graph {
        id: graph.id.clone(),
        name: graph.name.clone(),
        hook: graph.hook,
        direction: graph.direction,
        enabled: graph.enabled,
        nodes,
        edges,
    })
}

/// 按追踪模式执行一张图。
pub async fn run_graph_with_mode(
    graph: &Graph,
    scripts: &[GoScriptDef],
    cache_dir: &Path,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    mode: Option<TraceMode>,
) -> GraphRunResult {
    let run_started = Instant::now();
    let mut result = GraphRunResult::empty();
    let order = match topological_order(graph) {
        Ok(order) => order,
        Err(error) => {
            warn!(graph = %graph.name, %error, "流水线图拓扑排序失败，跳过");
            return result;
        }
    };
    let mut downstream: HashMap<&str, Vec<&Edge>> = HashMap::new();
    let mut has_incoming: HashSet<&str> = HashSet::new();
    for edge in &graph.edges {
        downstream.entry(edge.from.as_str()).or_default().push(edge);
        has_incoming.insert(edge.to.as_str());
    }
    let mut inbox: HashMap<&str, Vec<Packet>> = HashMap::new();
    let mut scratch = message.clone();
    // 显式入口：图含钩子输入节点时，它是唯一播种点（inject 手动触发走下游子图，不受影响）；
    // 其余无入边节点不再自动执行。无钩子输入的旧图保持「全部起点播种」的隐式语义。
    let explicit_entry = graph.nodes.iter().any(|node| node.kind == NodeKind::HookIn);
    for node in order {
        if node.kind == NodeKind::Comment {
            continue;
        }
        let at_ms = run_started.elapsed().as_millis() as u64;
        let packets = inbox.remove(node.id.as_str()).unwrap_or_default();
        let is_root = !has_incoming.contains(node.id.as_str());
        if explicit_entry && is_root && node.kind != NodeKind::HookIn {
            let mut outcome = NodeOutcome::new(node, at_ms);
            outcome.skipped = true;
            outcome.active = false;
            if mode == Some(TraceMode::All) {
                result
                    .steps
                    .push(step_snapshot(&outcome, node.kind, &scratch, ctx));
            }
            result.outcomes.push(outcome);
            continue;
        }
        if has_incoming.contains(node.id.as_str()) && packets.is_empty() {
            let mut outcome = NodeOutcome::new(node, at_ms);
            outcome.skipped = true;
            outcome.active = false;
            if mode == Some(TraceMode::All) {
                result
                    .steps
                    .push(step_snapshot(&outcome, node.kind, &scratch, ctx));
            }
            result.outcomes.push(outcome);
            continue;
        }
        if !node.enabled || skipped_by_disabled_script(node, scripts) {
            let outcome = super::engine_router::passthrough_disabled(
                node,
                at_ms,
                packets,
                &downstream,
                &mut inbox,
                &mut result.edges,
            );
            if mode == Some(TraceMode::All) {
                result
                    .steps
                    .push(step_snapshot(&outcome, node.kind, &scratch, ctx));
            }
            result.outcomes.push(outcome);
            continue;
        }
        let started = Instant::now();
        let executed = super::engine_nodes::execute_activated(
            node,
            graph.hook,
            scripts,
            cache_dir,
            &mut scratch,
            ctx,
            packets,
        )
        .await;
        let duration_ms = started.elapsed().as_millis() as u64;
        match executed {
            Ok(node_result) => {
                result.applied |= node_result.changed;
                let mut outcome = NodeOutcome::new(node, at_ms);
                outcome.duration_ms = duration_ms;
                outcome.frames_in = node_result.frames_in;
                outcome.frames_out = node_result.frames_out;
                outcome.dropped = node_result.dropped;
                super::engine_router::emit(
                    node,
                    &node_result,
                    &downstream,
                    &mut inbox,
                    &mut result.edges,
                    &mut outcome.ports,
                );
                let trace = match mode {
                    Some(TraceMode::All) => true,
                    Some(TraceMode::DebugOnly) => {
                        node.kind == NodeKind::Debug && param_bool(&node.params, "listenLive")
                    }
                    _ => false,
                };
                if trace {
                    result
                        .steps
                        .push(step_snapshot(&outcome, node.kind, &scratch, ctx));
                }
                result.outcomes.push(outcome);
            }
            Err(error) => {
                warn!(graph = %graph.name, node = %node.name, %error, "流水线节点失败，整图放弃改动");
                let mut outcome = NodeOutcome::new(node, at_ms);
                outcome.ok = false;
                outcome.error = Some(error);
                outcome.duration_ms = duration_ms;
                if mode == Some(TraceMode::All) {
                    result
                        .steps
                        .push(step_snapshot(&outcome, node.kind, &scratch, ctx));
                }
                result.outcomes.push(outcome);
                result.applied = false;
                result.duration_ms = run_started.elapsed().as_millis() as u64;
                return result;
            }
        }
    }
    if result.applied {
        *message = scratch;
    }
    result.duration_ms = run_started.elapsed().as_millis() as u64;
    result
}

/// 脚本库条目停用时，引用它的 goScript 节点按停用节点语义跳过（透传主端口）。
fn skipped_by_disabled_script(node: &Node, scripts: &[GoScriptDef]) -> bool {
    node.kind == NodeKind::GoScript
        && scripts
            .iter()
            .any(|s| s.id == param_str(&node.params, "scriptId") && !s.enabled)
}

fn step_snapshot(
    outcome: &NodeOutcome,
    kind: NodeKind,
    message: &HookMessage,
    ctx: &ExecContext,
) -> StepSnapshot {
    StepSnapshot {
        node_id: outcome.node_id.clone(),
        node_name: outcome.node_name.clone(),
        kind,
        ok: outcome.ok,
        skipped: outcome.skipped,
        error: outcome.error.clone(),
        duration_ms: outcome.duration_ms,
        active: outcome.active,
        ports: outcome.ports.clone(),
        at_ms: outcome.at_ms,
        message: message.clone(),
        vars: ctx
            .vars()
            .iter()
            .map(|(key, value)| (key.clone(), value.clone()))
            .collect(),
    }
}

#[cfg(test)]
#[path = "engine_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "engine_trace_tests.rs"]
mod trace_tests;

//! 执行器：拓扑排序 + 逐节点变换；图级原子 fail-open（任一节点失败则整图不生效）。

use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::Path;
use std::time::{Duration, Instant};

use tracing::warn;

use super::context::ExecContext;
use super::model::{param_bool, Edge, GoScriptDef, Graph, Node, NodeKind};
use super::ports::HookMessage;

pub const MAX_NODE_TIMEOUT: Duration = Duration::from_secs(30);
pub const DEFAULT_NODE_TIMEOUT: Duration = Duration::from_secs(10);

/// 步进追踪模式：不传（None）=线上默认零开销；DebugOnly=仅带 listenLive 的 debug 节点留快照；
/// All=每个节点执行后都留快照（试算 / inject 触发）。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TraceMode {
    DebugOnly,
    All,
}

#[derive(Debug, Clone)]
pub struct NodeOutcome {
    pub node_id: String,
    pub node_name: String,
    pub ok: bool,
    pub skipped: bool,
    pub error: Option<String>,
    pub duration_ms: u64,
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
    pub message: HookMessage,
    pub vars: BTreeMap<String, String>,
}

#[derive(Debug, Clone)]
pub struct GraphRunResult {
    /// 图是否实际改动了报文（全部失败/跳过时为 false）。
    pub applied: bool,
    pub outcomes: Vec<NodeOutcome>,
    pub steps: Vec<StepSnapshot>,
}

/// Kahn 拓扑排序；发现环返回错误。孤立节点按声明序纳入。
pub fn topological_order(graph: &Graph) -> Result<Vec<&Node>, String> {
    let index: HashMap<&str, usize> = graph
        .nodes
        .iter()
        .enumerate()
        .map(|(index, node)| (node.id.as_str(), index))
        .collect();
    let mut indegree: HashMap<&str, usize> = HashMap::new();
    let mut downstream: HashMap<&str, Vec<&str>> = HashMap::new();
    for node in &graph.nodes {
        indegree.entry(node.id.as_str()).or_insert(0);
    }
    for Edge { from, to } in &graph.edges {
        if !index.contains_key(from.as_str()) || !index.contains_key(to.as_str()) {
            return Err("存在悬空连线".to_string());
        }
        *indegree.entry(to.as_str()).or_insert(0) += 1;
        downstream
            .entry(from.as_str())
            .or_default()
            .push(to.as_str());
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

/// 执行一张图：在报文副本上依次跑节点，任一节点失败则放弃整图改动（fail-open）。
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
    let mut outcomes = Vec::with_capacity(graph.nodes.len());
    let mut steps = Vec::new();
    let order = match topological_order(graph) {
        Ok(order) => order,
        Err(error) => {
            warn!(graph = %graph.name, %error, "流水线图拓扑排序失败，跳过");
            return GraphRunResult {
                applied: false,
                outcomes,
                steps,
            };
        }
    };
    let mut scratch = message.clone();
    let mut applied = false;
    for node in order {
        if node.kind == NodeKind::Comment {
            continue;
        }
        if !node.enabled {
            let outcome = NodeOutcome {
                node_id: node.id.clone(),
                node_name: node.name.clone(),
                ok: true,
                skipped: true,
                error: None,
                duration_ms: 0,
            };
            if mode == Some(TraceMode::All) {
                steps.push(step_snapshot(&outcome, node.kind, &scratch, ctx));
            }
            outcomes.push(outcome);
            continue;
        }
        let started = Instant::now();
        let result = super::engine_nodes::execute_node(
            node,
            graph.hook,
            scripts,
            cache_dir,
            &mut scratch,
            ctx,
        )
        .await;
        let duration_ms = started.elapsed().as_millis() as u64;
        match result {
            Ok(changed) => {
                applied |= changed;
                let outcome = NodeOutcome {
                    node_id: node.id.clone(),
                    node_name: node.name.clone(),
                    ok: true,
                    skipped: false,
                    error: None,
                    duration_ms,
                };
                let trace = match mode {
                    Some(TraceMode::All) => true,
                    Some(TraceMode::DebugOnly) => {
                        node.kind == NodeKind::Debug && param_bool(&node.params, "listenLive")
                    }
                    None => false,
                };
                if trace {
                    steps.push(step_snapshot(&outcome, node.kind, &scratch, ctx));
                }
                outcomes.push(outcome);
            }
            Err(error) => {
                warn!(graph = %graph.name, node = %node.name, %error, "流水线节点失败，整图放弃改动");
                let outcome = NodeOutcome {
                    node_id: node.id.clone(),
                    node_name: node.name.clone(),
                    ok: false,
                    skipped: false,
                    error: Some(error),
                    duration_ms,
                };
                if mode == Some(TraceMode::All) {
                    steps.push(step_snapshot(&outcome, node.kind, &scratch, ctx));
                }
                outcomes.push(outcome);
                return GraphRunResult {
                    applied: false,
                    outcomes,
                    steps,
                };
            }
        }
    }
    if applied {
        *message = scratch;
    }
    GraphRunResult {
        applied,
        outcomes,
        steps,
    }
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

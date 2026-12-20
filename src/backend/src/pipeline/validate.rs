//! 流水线配置校验：图结构（环/悬空/自环/注释连线/端口）、脚本引用与钩子启用互斥。
//! 校验是保存与导入的硬门禁；旧配置加载走 `enforce_single_enabled_per_hook` 迁移兜底。

use std::collections::{HashMap, HashSet};

use super::model::{
    param_str, Graph, HookPoint, NodeKind, PipelineConfig, MAX_EDGES_PER_GRAPH, MAX_GRAPHS,
    MAX_NAME_LEN, MAX_NODES_PER_GRAPH, MAX_OUTPUT_PORTS, MAX_SCRIPTS,
};
use super::node_kind;

impl PipelineConfig {
    pub fn validate(&self) -> Result<(), String> {
        if self.graphs.len() > MAX_GRAPHS {
            return Err(format!("图数量超过上限 {MAX_GRAPHS}"));
        }
        if self.scripts.len() > MAX_SCRIPTS {
            return Err(format!("脚本数量超过上限 {MAX_SCRIPTS}"));
        }
        validate_hook_exclusivity(self)?;
        let mut graph_ids = HashSet::new();
        for graph in &self.graphs {
            if graph.id.is_empty() || !graph_ids.insert(graph.id.as_str()) {
                return Err(format!("图 ID 为空或重复: {}", graph.id));
            }
            if graph.name.chars().count() > MAX_NAME_LEN {
                return Err(format!("图名称超过 {MAX_NAME_LEN} 字符"));
            }
            validate_graph(graph)?;
        }
        let mut script_ids = HashSet::new();
        for script in &self.scripts {
            if script.id.is_empty() || !script_ids.insert(script.id.as_str()) {
                return Err(format!("脚本 ID 为空或重复: {}", script.id));
            }
            for file in &script.files {
                if file.name.is_empty() || !file.name.ends_with(".go") {
                    return Err(format!("伴随文件名必须是 .go 文件: {}", file.name));
                }
            }
        }
        for graph in &self.graphs {
            for node in &graph.nodes {
                if node.kind == NodeKind::GoScript {
                    let script_id = param_str(&node.params, "scriptId");
                    if script_id.is_empty() {
                        return Err(format!("图「{}」的 Go 脚本节点未选择脚本", graph.name));
                    }
                    if !self.scripts.iter().any(|script| script.id == script_id) {
                        return Err(format!(
                            "图「{}」引用了不存在的脚本 {script_id}",
                            graph.name
                        ));
                    }
                }
            }
        }
        Ok(())
    }
}

/// 钩子启用互斥：同一钩子下启用图不得超过一张（不按方向细分）；手动执行图默认不互斥，
/// 激活模式为互斥激活（exclusive）时手动执行图同样至多一张启用。
fn validate_hook_exclusivity(config: &PipelineConfig) -> Result<(), String> {
    let manual_exclusive =
        config.manual_activation == super::model::ManualActivationMode::Exclusive;
    let mut enabled_by_hook: HashMap<HookPoint, Vec<&str>> = HashMap::new();
    for graph in &config.graphs {
        let exclusive_hook =
            graph.hook.exclusive() || (manual_exclusive && graph.hook == HookPoint::Manual);
        if graph.enabled && exclusive_hook {
            enabled_by_hook
                .entry(graph.hook)
                .or_default()
                .push(graph.name.as_str());
        }
    }
    for (hook, names) in enabled_by_hook {
        if names.len() > 1 {
            return Err(format!(
                "钩子「{}」只能启用一张图，当前启用了 {} 张（{}）",
                super::model::hook_label(hook),
                names.len(),
                names.join("、")
            ));
        }
    }
    Ok(())
}

fn validate_graph(graph: &Graph) -> Result<(), String> {
    if graph.nodes.len() > MAX_NODES_PER_GRAPH {
        return Err(format!(
            "图「{}」节点数超过上限 {MAX_NODES_PER_GRAPH}",
            graph.name
        ));
    }
    if graph.edges.len() > MAX_EDGES_PER_GRAPH {
        return Err(format!(
            "图「{}」连线数超过上限 {MAX_EDGES_PER_GRAPH}",
            graph.name
        ));
    }
    let mut node_ids = HashSet::new();
    let mut node_kinds = HashMap::new();
    let mut hook_in_count = 0usize;
    let mut hook_out_count = 0usize;
    for node in &graph.nodes {
        if node.id.is_empty() || !node_ids.insert(node.id.as_str()) {
            return Err(format!("图「{}」节点 ID 为空或重复", graph.name));
        }
        node_kinds.insert(node.id.as_str(), node.kind);
        match node.kind {
            NodeKind::HookIn => hook_in_count += 1,
            NodeKind::HookOut => hook_out_count += 1,
            _ => {}
        }
        validate_node_ports(graph, node)?;
    }
    if hook_in_count > 1 {
        return Err(format!("图「{}」至多一个接收钩子节点", graph.name));
    }
    if hook_out_count > 1 {
        return Err(format!("图「{}」至多一个返回钩子节点", graph.name));
    }
    let mut seen_edges = HashSet::new();
    for edge in &graph.edges {
        if !node_ids.contains(edge.from.as_str()) || !node_ids.contains(edge.to.as_str()) {
            return Err(format!("图「{}」存在悬空连线", graph.name));
        }
        if edge.from == edge.to {
            return Err(format!("图「{}」存在自环连线", graph.name));
        }
        if node_kinds.get(edge.from.as_str()) == Some(&NodeKind::Comment)
            || node_kinds.get(edge.to.as_str()) == Some(&NodeKind::Comment)
        {
            return Err(format!("图「{}」的注释节点不能连线", graph.name));
        }
        if node_kinds.get(edge.to.as_str()) == Some(&NodeKind::HookIn) {
            return Err(format!(
                "图「{}」的接收钩子节点不能作为连线目标",
                graph.name
            ));
        }
        if !seen_edges.insert((edge.from.as_str(), edge.from_port, edge.to.as_str())) {
            return Err(format!("图「{}」存在重复连线", graph.name));
        }
        let from_node = graph
            .nodes
            .iter()
            .find(|node| node.id == edge.from)
            .expect("from 已校验存在");
        let ports = node_kind::output_ports(from_node.kind, &from_node.params);
        if edge.from_port as usize >= ports.len()
            || ports.iter().all(|port| port.port != edge.from_port)
        {
            return Err(format!(
                "图「{}」连线端口越界：节点「{}」无输出端口 {}",
                graph.name, from_node.name, edge.from_port
            ));
        }
    }
    super::engine::topological_order(graph)
        .map_err(|error| format!("图「{}」{error}", graph.name))?;
    Ok(())
}

/// 节点级端口参数校验：switch 声明端口数不得超过上限。
fn validate_node_ports(graph: &Graph, node: &super::model::Node) -> Result<(), String> {
    if node.kind == NodeKind::Switch {
        let rules = node
            .params
            .get("rules")
            .and_then(serde_json::Value::as_array)
            .map(|rules| rules.len())
            .unwrap_or(0);
        let total = rules + usize::from(super::model::param_bool(&node.params, "otherwise"));
        if total > MAX_OUTPUT_PORTS {
            return Err(format!(
                "图「{}」分支节点规则数超过上限 {}",
                graph.name, MAX_OUTPUT_PORTS
            ));
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "validate_tests.rs"]
mod tests;

//! 激活路由器辅助：disabled 透传、按 NodeResult 向出边投递激活包并记录边轨迹。

use std::collections::HashMap;

use super::engine::NodeOutcome;
use super::engine_types::{EdgeTrace, NodeResult, Packet};
use super::model::{Edge, Node};
use super::node_kind;

/// disabled 节点透传：输入包原样发往全部声明端口（等价旧图「跳过但下游照常」）。
pub(super) fn passthrough_disabled<'a>(
    node: &Node,
    at_ms: u64,
    packets: Vec<Packet>,
    downstream: &HashMap<&'a str, Vec<&'a Edge>>,
    inbox: &mut HashMap<&'a str, Vec<Packet>>,
    traces: &mut Vec<EdgeTrace>,
) -> NodeOutcome {
    let input = if packets.is_empty() {
        vec![Packet::Main]
    } else {
        packets
    };
    let mut outcome = NodeOutcome::new(node, at_ms);
    outcome.skipped = true;
    outcome.frames_in = input.iter().map(Packet::frames).sum();
    let ports = node_kind::output_ports(node.kind, &node.params);
    for packet in &input {
        for port in &ports {
            outcome.frames_out += packet.frames();
            deliver(node, port.port, packet.clone(), downstream, inbox, traces);
        }
    }
    outcome.ports = ports.iter().map(|port| port.port).collect();
    outcome
}

/// 按 NodeResult 向出边投递激活包。
pub(super) fn emit<'a>(
    node: &Node,
    result: &NodeResult,
    downstream: &HashMap<&'a str, Vec<&'a Edge>>,
    inbox: &mut HashMap<&'a str, Vec<Packet>>,
    traces: &mut Vec<EdgeTrace>,
    emitted_ports: &mut Vec<u32>,
) {
    for port in &result.main_ports {
        emitted_ports.push(*port);
        deliver(node, *port, Packet::Main, downstream, inbox, traces);
    }
    for (port, batch) in &result.seq_ports {
        emitted_ports.push(*port);
        deliver(
            node,
            *port,
            Packet::Seq(batch.clone()),
            downstream,
            inbox,
            traces,
        );
    }
}

/// 向 `node` 的指定端口出边投递一个数据包并记录边轨迹。
pub(super) fn deliver<'a>(
    node: &Node,
    port: u32,
    packet: Packet,
    downstream: &HashMap<&'a str, Vec<&'a Edge>>,
    inbox: &mut HashMap<&'a str, Vec<Packet>>,
    traces: &mut Vec<EdgeTrace>,
) {
    let Some(edges) = downstream.get(node.id.as_str()) else {
        return;
    };
    for edge in edges {
        if edge.from_port != port {
            continue;
        }
        inbox
            .entry(edge.to.as_str())
            .or_default()
            .push(packet.clone());
        match traces.iter_mut().find(|trace| {
            trace.from == edge.from && trace.to == edge.to && trace.from_port == edge.from_port
        }) {
            Some(trace) => trace.frames += packet.frames(),
            None => traces.push(EdgeTrace {
                from: edge.from.clone(),
                to: edge.to.clone(),
                from_port: edge.from_port,
                frames: packet.frames(),
            }),
        }
    }
}

#[cfg(test)]
#[path = "engine_router_tests.rs"]
mod tests;

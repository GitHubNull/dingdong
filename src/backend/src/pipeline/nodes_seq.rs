//! 序列化节点：split 拆分 / join 合并 / sort 排序 / batch 分批折叠。

use std::collections::BTreeMap;

use serde_json::Value;

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch, SeqItem};
use super::model::{param_str, Node};
use super::ports::HookMessage;
use super::values::snapshot_vars;
use super::values::{EvalEnv, Property, VarSink, WriteRef};

const DEFAULT_MAX_ITEMS: usize = 200;
const MAX_ITEMS: usize = 1000;

fn max_items(node: &Node) -> usize {
    node.params
        .get("maxItems")
        .and_then(Value::as_u64)
        .map(|value| (value as usize).clamp(1, MAX_ITEMS))
        .unwrap_or(DEFAULT_MAX_ITEMS)
}

// ---------- split ----------

/// 按模式把正文拆成片段。
fn split_parts(node: &Node, body: &[u8]) -> Result<Vec<Vec<u8>>, String> {
    let mode = param_str(&node.params, "mode");
    let text = || String::from_utf8_lossy(body).into_owned();
    match mode.as_str() {
        "array" => {
            let value: Value = serde_json::from_slice(body)
                .map_err(|error| format!("body 不是合法 JSON: {error}"))?;
            let Value::Array(items) = value else {
                return Err("split array 需要顶层 JSON 数组".to_string());
            };
            items
                .iter()
                .map(|item| {
                    serde_json::to_vec(item).map_err(|error| format!("序列化失败: {error}"))
                })
                .collect()
        }
        "ndjson" => text()
            .lines()
            .filter(|line| !line.trim().is_empty())
            .map(|line| {
                let value: Value = serde_json::from_str(line)
                    .map_err(|error| format!("NDJSON 行不是合法 JSON: {error}"))?;
                serde_json::to_vec(&value).map_err(|error| format!("序列化失败: {error}"))
            })
            .collect(),
        "lines" => {
            let text = text();
            let mut parts: Vec<&str> = text.split('\n').collect();
            if parts.last().is_some_and(|part| part.is_empty()) {
                parts.pop();
            }
            Ok(parts
                .into_iter()
                .map(|part| part.strip_suffix('\r').unwrap_or(part).as_bytes().to_vec())
                .collect())
        }
        "delimiter" => {
            let delimiter = param_str(&node.params, "delimiter");
            if delimiter.is_empty() {
                return Err("split delimiter 需要 delimiter 参数".to_string());
            }
            Ok(text()
                .split(&delimiter)
                .map(|part| part.as_bytes().to_vec())
                .collect())
        }
        "chunks" => {
            let size = node
                .params
                .get("chunkSize")
                .and_then(Value::as_u64)
                .filter(|size| *size > 0)
                .ok_or_else(|| "split chunks 需要 chunkSize > 0".to_string())?
                as usize;
            Ok(body.chunks(size).map(<[u8]>::to_vec).collect())
        }
        other => Err(format!("未知 split 模式: {other}")),
    }
}

fn split_frames(
    node: &Node,
    message: &HookMessage,
    base_vars: BTreeMap<String, String>,
    start_index: usize,
    total: usize,
    max_items: usize,
) -> Result<Vec<SeqItem>, String> {
    let parts = split_parts(node, &message.body)?;
    if start_index + parts.len() > max_items {
        return Err(format!("split 片段数超过上限 {max_items}"));
    }
    Ok(parts
        .into_iter()
        .enumerate()
        .map(|(offset, part)| {
            let mut vars = base_vars.clone();
            vars.insert("seq.index".to_string(), (start_index + offset).to_string());
            vars.insert("seq.count".to_string(), total.to_string());
            let mut frame = message.clone();
            frame.body = part;
            SeqItem {
                message: frame,
                vars,
            }
        })
        .collect())
}

fn total_parts(node: &Node, batch: &SeqBatch) -> Result<usize, String> {
    let mut total = 0usize;
    for item in &batch.items {
        total += split_parts(node, &item.message.body)?.len();
    }
    Ok(total)
}

pub fn split_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let limit = max_items(node);
    let total = split_parts(node, &message.body)?.len();
    let frames = split_frames(node, message, snapshot_vars(ctx), 0, total, limit)?;
    let frames_out = frames.len();
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, SeqBatch { items: frames })],
        frames_in: 1,
        frames_out,
        dropped: 0,
    })
}

pub fn split_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    let limit = max_items(node);
    let total = total_parts(node, batch)?;
    if total > limit {
        return Err(format!("split 片段数超过上限 {limit}"));
    }
    let _ = ctx;
    let mut all: Vec<SeqItem> = Vec::with_capacity(total);
    for item in std::mem::take(&mut batch.items) {
        let start = all.len();
        let frames = split_frames(node, &item.message, item.vars, start, total, limit)?;
        all.extend(frames);
    }
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, SeqBatch { items: all })],
        frames_in,
        frames_out: total,
        dropped: 0,
    })
}

// ---------- join ----------

fn body_as_value(body: &[u8]) -> Value {
    serde_json::from_slice(body)
        .unwrap_or_else(|_| Value::String(String::from_utf8_lossy(body).into_owned()))
}

pub fn join_main(
    _node: &Node,
    _message: &mut HookMessage,
    _ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    // 仅 Main 到达：无可合并序列，原样透传。
    Ok(NodeResult::main(false))
}

pub fn join_seq(
    node: &Node,
    batch: &mut SeqBatch,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    let items = std::mem::take(&mut batch.items);
    // 变量并集：按帧顺序，后者覆盖。
    let mut union = BTreeMap::new();
    for item in &items {
        for (key, value) in &item.vars {
            union.insert(key.clone(), value.clone());
        }
    }
    let mode = param_str(&node.params, "mode");
    let merged = match mode.as_str() {
        "array" => {
            let values: Vec<Value> = items
                .iter()
                .map(|item| body_as_value(&item.message.body))
                .collect();
            serde_json::to_string(&values).map_err(|error| format!("序列化失败: {error}"))?
        }
        "keyedObject" => {
            let key_property = Property::from_params(&node.params);
            let mut object = serde_json::Map::new();
            for item in &items {
                let env = EvalEnv {
                    message: &item.message,
                    ctx,
                    frame_vars: Some(&item.vars),
                };
                let key = key_property.read(&env);
                if key.is_empty() {
                    return Err("join keyedObject 需要非空 keyProperty".to_string());
                }
                object.insert(key, body_as_value(&item.message.body));
            }
            serde_json::to_string(&Value::Object(object))
                .map_err(|error| format!("序列化失败: {error}"))?
        }
        _ => {
            let separator = param_str(&node.params, "separator");
            items
                .iter()
                .map(|item| String::from_utf8_lossy(&item.message.body).into_owned())
                .collect::<Vec<_>>()
                .join(&separator)
        }
    };
    for (key, value) in union {
        ctx.set(&key, value);
    }
    let output = WriteRef::from_params(&node.params, "output")?.unwrap_or(WriteRef::Target(
        super::locate::TargetSpec {
            location: super::locate::TargetLocation::Body,
            selector: String::new(),
        },
    ));
    let mut sink = VarSink {
        message,
        ctx,
        frame_vars: None,
    };
    let changed = output.write(&mut sink, &merged)?;
    Ok(NodeResult {
        changed,
        main_ports: vec![0],
        seq_ports: Vec::new(),
        frames_in,
        frames_out: 1,
        dropped: 0,
    })
}

#[cfg(test)]
#[path = "nodes_seq_tests.rs"]
mod tests;

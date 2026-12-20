//! 序列排序与分批节点：sort 稳定排序 / batch 分组与整体折叠。

use std::collections::BTreeMap;

use serde_json::Value;

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch, SeqItem};
use super::model::{param_opt_u64, param_str, Node};
use super::ports::HookMessage;
use super::values::{EvalEnv, Property};

fn body_as_value(body: &[u8]) -> Value {
    serde_json::from_slice(body)
        .unwrap_or_else(|_| Value::String(String::from_utf8_lossy(body).into_owned()))
}

const MAX_ITEMS: usize = 1000;

// ---------- sort ----------

pub fn sort_main(
    _node: &Node,
    _message: &mut HookMessage,
    _ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    Ok(NodeResult::main(false))
}

pub fn sort_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    let key_property = Property::from_params(&node.params);
    let desc = param_str(&node.params, "order") == "desc";
    let as_string = param_str(&node.params, "as") == "string";
    let mut keyed: Vec<(String, bool, SeqItem)> = Vec::new();
    for item in std::mem::take(&mut batch.items) {
        let key = {
            let env = EvalEnv {
                message: &item.message,
                ctx,
                frame_vars: Some(&item.vars),
            };
            key_property.read(&env)
        };
        keyed.push((key.clone(), key.is_empty(), item));
    }
    keyed.sort_by(|(a_key, a_missing, _), (b_key, b_missing, _)| {
        if *a_missing != *b_missing {
            return a_missing.cmp(b_missing); // 缺 key 排最后
        }
        // as=number/auto：双数值可解析时数值比较；as=string 或不可解析时字典序。
        let numeric = if as_string {
            None
        } else {
            a_key
                .trim()
                .parse::<f64>()
                .ok()
                .zip(b_key.trim().parse::<f64>().ok())
        };
        let ordering = match numeric {
            Some((left, right)) => left
                .partial_cmp(&right)
                .unwrap_or(std::cmp::Ordering::Equal),
            None => a_key.cmp(b_key),
        };
        if desc {
            ordering.reverse()
        } else {
            ordering
        }
    });
    let items = keyed.into_iter().map(|(_, _, item)| item).collect();
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, SeqBatch { items })],
        frames_in,
        frames_out: frames_in,
        dropped: 0,
    })
}

// ---------- batch ----------

fn batch_size(node: &Node) -> Result<usize, String> {
    let size = param_opt_u64(&node.params, "size")?.unwrap_or(1);
    if size == 0 || size > MAX_ITEMS as u64 {
        return Err(format!("batch size 须在 1..{MAX_ITEMS} 之间"));
    }
    Ok(size as usize)
}

pub fn batch_main(
    _node: &Node,
    _message: &mut HookMessage,
    _ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    Ok(NodeResult::main(false))
}

pub fn batch_seq(
    node: &Node,
    batch: &mut SeqBatch,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    let size = batch_size(node)?;
    let items = std::mem::take(&mut batch.items);
    let collapse = param_str(&node.params, "mode") == "collapseToArray";
    let groups: Vec<Vec<SeqItem>> = if collapse {
        vec![items]
    } else {
        let mut groups = Vec::new();
        let mut current: Vec<SeqItem> = Vec::new();
        for item in items {
            current.push(item);
            if current.len() == size {
                groups.push(std::mem::take(&mut current));
            }
        }
        if !current.is_empty() {
            groups.push(current);
        }
        groups
    };
    let total = groups.len();
    let mut frames: Vec<SeqItem> = Vec::with_capacity(total);
    for (index, group) in groups.into_iter().enumerate() {
        let mut vars = BTreeMap::new();
        let values: Vec<Value> = group
            .iter()
            .map(|item| {
                for (key, value) in &item.vars {
                    vars.insert(key.clone(), value.clone());
                }
                body_as_value(&item.message.body)
            })
            .collect();
        let body =
            serde_json::to_string(&values).map_err(|error| format!("序列化失败: {error}"))?;
        let template = group
            .into_iter()
            .next()
            .map(|item| item.message)
            .ok_or_else(|| "batch 分组为空".to_string())?;
        if collapse {
            // collapseToArray：整体折叠回 Main —— 写正文 + 变量并集进上下文。
            for (key, value) in vars {
                ctx.set(&key, value);
            }
            message.body = body.into_bytes();
            return Ok(NodeResult {
                changed: true,
                main_ports: vec![0],
                seq_ports: Vec::new(),
                frames_in,
                frames_out: 1,
                dropped: 0,
            });
        }
        vars.insert("seq.index".to_string(), index.to_string());
        vars.insert("seq.count".to_string(), total.to_string());
        frames.push(SeqItem {
            message: HookMessage {
                body: body.into_bytes(),
                ..template
            },
            vars,
        });
    }
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, SeqBatch { items: frames })],
        frames_in,
        frames_out: total,
        dropped: 0,
    })
}

#[cfg(test)]
#[path = "nodes_seq_order_tests.rs"]
mod tests;

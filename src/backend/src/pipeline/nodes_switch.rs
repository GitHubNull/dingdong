//! 路由节点：switch 条件分支 / filter 条件过滤与去重。

use std::collections::{HashMap, HashSet};

use serde_json::Value;

use super::condition::Condition;
use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch, SeqItem};
use super::model::{param_bool, param_str, Node};
use super::ports::HookMessage;
use super::values::{EvalEnv, Property};

const MAX_DEDUPE_KEYS: usize = 64;

// ---------- switch ----------

struct SwitchPlan {
    property: Property,
    rules: Vec<Condition>,
    stop_after_first: bool,
    otherwise: bool,
}

fn parse_switch(node: &Node) -> Result<SwitchPlan, String> {
    let rules = node
        .params
        .get("rules")
        .and_then(Value::as_array)
        .ok_or_else(|| "分支节点缺少 rules".to_string())?;
    if rules.is_empty() {
        return Err("分支节点 rules 不能为空".to_string());
    }
    let conditions = rules
        .iter()
        .map(Condition::from_value)
        .collect::<Result<Vec<_>, _>>()?;
    Ok(SwitchPlan {
        property: Property::from_params(&node.params),
        rules: conditions,
        stop_after_first: param_bool(&node.params, "stopAfterFirst"),
        otherwise: param_bool(&node.params, "otherwise"),
    })
}

impl SwitchPlan {
    /// 计算输入值命中的端口列表；无命中时回退 otherwise 端口。
    fn matched_ports(&self, env: &EvalEnv, input: &str) -> Result<Vec<u32>, String> {
        let mut ports = Vec::new();
        for (index, rule) in self.rules.iter().enumerate() {
            if rule.eval(env, input)? {
                ports.push(index as u32);
                if self.stop_after_first {
                    break;
                }
            }
        }
        if ports.is_empty() && self.otherwise {
            ports.push(self.rules.len() as u32);
        }
        Ok(ports)
    }
}

pub fn switch_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let plan = parse_switch(node)?;
    let env = EvalEnv::main(message, ctx);
    let input = plan.property.read(&env);
    let ports = plan.matched_ports(&env, &input)?;
    if ports.is_empty() {
        return Ok(NodeResult::silent(1, 1));
    }
    let frames_out = ports.len();
    Ok(NodeResult {
        changed: false,
        main_ports: ports,
        seq_ports: Vec::new(),
        frames_in: 1,
        frames_out,
        dropped: 0,
    })
}

pub fn switch_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let plan = parse_switch(node)?;
    let frames_in = batch.frames();
    let mut buckets: HashMap<u32, Vec<SeqItem>> = HashMap::new();
    let mut dropped = 0usize;
    for item in std::mem::take(&mut batch.items) {
        let ports = {
            let env = EvalEnv {
                message: &item.message,
                ctx,
                frame_vars: Some(&item.vars),
            };
            let input = plan.property.read(&env);
            plan.matched_ports(&env, &input)?
        };
        if ports.is_empty() {
            dropped += 1;
            continue;
        }
        for port in ports {
            buckets.entry(port).or_default().push(item.clone());
        }
    }
    let mut seq_ports: Vec<(u32, SeqBatch)> = buckets
        .into_iter()
        .map(|(port, items)| (port, SeqBatch { items }))
        .collect();
    seq_ports.sort_by_key(|(port, _)| *port);
    let frames_out = seq_ports.iter().map(|(_, batch)| batch.frames()).sum();
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports,
        frames_in,
        frames_out,
        dropped,
    })
}

// ---------- filter ----------

struct FilterPlan {
    property: Property,
    condition: Condition,
    dedupe: bool,
    dedupe_key: Option<Property>,
}

fn parse_filter(node: &Node) -> Result<FilterPlan, String> {
    let mode = param_str(&node.params, "mode");
    let dedupe = mode == "dedupe";
    if !dedupe && !mode.is_empty() && mode != "condition" {
        return Err(format!("未知过滤模式: {mode}"));
    }
    let dedupe_key = if dedupe {
        let key = Property::from_params(&node.params);
        Some(key)
    } else {
        None
    };
    let condition = if dedupe {
        Condition {
            op: super::condition::ConditionOp::Always,
            value: String::new(),
            value2: String::new(),
        }
    } else {
        let rule = node
            .params
            .get("rule")
            .cloned()
            .unwrap_or(Value::Object(serde_json::Map::new()));
        Condition::from_value(&rule)?
    };
    Ok(FilterPlan {
        property: Property::from_params(&node.params),
        condition,
        dedupe,
        dedupe_key,
    })
}

pub fn filter_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let plan = parse_filter(node)?;
    let env = EvalEnv::main(message, ctx);
    // dedupe 模式单帧必为首次出现 → 端口 0。
    let pass = if plan.dedupe {
        true
    } else {
        let input = plan.property.read(&env);
        plan.condition.eval(&env, &input)?
    };
    let port = if pass { 0 } else { 1 };
    Ok(NodeResult {
        changed: false,
        main_ports: vec![port],
        seq_ports: Vec::new(),
        frames_in: 1,
        frames_out: 1,
        dropped: 0,
    })
}

pub fn filter_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let plan = parse_filter(node)?;
    let frames_in = batch.frames();
    let mut passed: Vec<SeqItem> = Vec::new();
    let mut dropped_items: Vec<SeqItem> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    for item in std::mem::take(&mut batch.items) {
        let pass = {
            let env = EvalEnv {
                message: &item.message,
                ctx,
                frame_vars: Some(&item.vars),
            };
            if plan.dedupe {
                let key = plan
                    .dedupe_key
                    .as_ref()
                    .map(|property| property.read(&env))
                    .filter(|key| !key.is_empty())
                    .unwrap_or_else(|| String::from_utf8_lossy(&item.message.body).into_owned());
                if seen.contains(&key) {
                    false
                } else if seen.len() < MAX_DEDUPE_KEYS {
                    seen.insert(key);
                    true
                } else {
                    // 超过去重键上限：按重复处理（fail-safe）。
                    false
                }
            } else {
                let input = plan.property.read(&env);
                plan.condition.eval(&env, &input)?
            }
        };
        if pass {
            passed.push(item);
        } else {
            dropped_items.push(item);
        }
    }
    let dropped = dropped_items.len();
    let frames_out = passed.len() + dropped;
    let mut seq_ports = Vec::new();
    if !passed.is_empty() {
        seq_ports.push((0, SeqBatch { items: passed }));
    }
    if !dropped_items.is_empty() {
        seq_ports.push((
            1,
            SeqBatch {
                items: dropped_items,
            },
        ));
    }
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports,
        frames_in,
        frames_out,
        dropped,
    })
}

#[cfg(test)]
#[path = "nodes_switch_tests.rs"]
mod tests;

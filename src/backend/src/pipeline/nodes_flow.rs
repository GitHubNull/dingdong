//! 功能节点（纯逻辑）：change 改写 / range 范围映射 / textTemplate 文本模板。
//! 执行分两个阶段：只读阶段用 EvalEnv 展开模板/读取属性并固化为动作，
//! 写入阶段经 VarSink 落到报文与变量（Main 写上下文，序列帧写帧变量）。

use std::collections::BTreeMap;

use serde_json::{Map, Value};

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch};
use super::model::Node;
use super::ports::HookMessage;
use super::values::{EvalEnv, Property, PropertySource, VarSink, WriteRef};

const MAX_CHANGE_RULES: usize = 10;
const MAX_VALUE_BYTES: usize = 1024 * 1024;

type FrameVars<'a> = Option<&'a mut BTreeMap<String, String>>;

fn env_of<'a>(
    message: &'a HookMessage,
    ctx: &'a ExecContext,
    frame_vars: &'a FrameVars<'a>,
) -> EvalEnv<'a> {
    EvalEnv {
        message,
        ctx,
        frame_vars: frame_vars.as_ref().map(|vars| &**vars),
    }
}

fn take_sink<'a>(
    message: &'a mut HookMessage,
    ctx: &'a mut ExecContext,
    frame_vars: FrameVars<'a>,
) -> VarSink<'a, 'a> {
    VarSink {
        message,
        ctx,
        frame_vars,
    }
}

// ---------- change ----------

enum ChangeAction {
    Set {
        to: WriteRef,
        value: ChangeValue,
    },
    Delete {
        to: WriteRef,
    },
    Move {
        from: WriteRef,
        to: WriteRef,
        value: ChangeValue,
    },
}

enum ChangeValue {
    Text(String),
    Json(Value),
}

enum ChangeOp {
    Set,
    Delete,
    Move,
}

/// 解析并校验 change 规则结构。
fn parse_change_rules(node: &Node) -> Result<Vec<(ChangeOp, Value)>, String> {
    let rules = node
        .params
        .get("rules")
        .and_then(Value::as_array)
        .ok_or_else(|| "改写节点缺少 rules".to_string())?;
    if rules.len() > MAX_CHANGE_RULES {
        return Err(format!("改写规则超过上限 {MAX_CHANGE_RULES}"));
    }
    rules
        .iter()
        .map(|rule| {
            let op = match rule.get("op").and_then(Value::as_str).unwrap_or_default() {
                "set" => ChangeOp::Set,
                "delete" => ChangeOp::Delete,
                "move" => ChangeOp::Move,
                other => return Err(format!("未知改写操作: {other}")),
            };
            Ok((op, rule.clone()))
        })
        .collect()
}

fn change_value(rule: &Value, env: &EvalEnv) -> Result<ChangeValue, String> {
    let raw = rule
        .get("value")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let rendered = env.expand(raw);
    if rendered.len() > MAX_VALUE_BYTES {
        return Err("改写值超过 1 MiB 上限".to_string());
    }
    match rule.get("valueType").and_then(Value::as_str) {
        Some("json") => {
            let parsed: Value = serde_json::from_str(&rendered)
                .map_err(|error| format!("改写值不是合法 JSON: {error}"))?;
            Ok(ChangeValue::Json(parsed))
        }
        _ => Ok(ChangeValue::Text(rendered)),
    }
}

/// 读取规则中的属性字段（key 下的对象）。
fn rule_property(rule: &Value, key: &str) -> Property {
    let mut wrapper = Map::new();
    if let Some(value) = rule.get(key) {
        wrapper.insert("property".to_string(), value.clone());
    }
    Property::from_params(&wrapper)
}

/// 规划单条规则为具体动作（模板展开与属性读取在此完成）。
fn plan_change_rule(op: ChangeOp, rule: &Value, env: &EvalEnv) -> Result<ChangeAction, String> {
    let to = WriteRef::from_value(rule.get("to"))?
        .ok_or_else(|| "改写规则缺少 to".to_string())?
        .resolved(env);
    match op {
        ChangeOp::Set => Ok(ChangeAction::Set {
            to,
            value: change_value(rule, env)?,
        }),
        ChangeOp::Delete => Ok(ChangeAction::Delete { to }),
        ChangeOp::Move => {
            let property = rule_property(rule, "from");
            if property.source == PropertySource::Meta {
                return Err("move 源不支持 meta".to_string());
            }
            let raw = property.read(env);
            if raw.is_empty() {
                return Err("move 源缺失或为空".to_string());
            }
            let from = property_to_delete_ref(&property, env);
            let value = if matches!(rule.get("valueType").and_then(Value::as_str), Some("json")) {
                ChangeValue::Json(
                    serde_json::from_str(&raw)
                        .map_err(|error| format!("move 源不是合法 JSON: {error}"))?,
                )
            } else {
                ChangeValue::Text(raw)
            };
            Ok(ChangeAction::Move { from, to, value })
        }
    }
}

fn property_to_delete_ref(property: &Property, env: &EvalEnv) -> WriteRef {
    use super::locate::{TargetLocation, TargetSpec};
    let target = |location: TargetLocation| {
        WriteRef::Target(TargetSpec {
            location,
            selector: env.expand(&property.selector),
        })
    };
    match property.source {
        PropertySource::Var => WriteRef::Var(property.selector.clone()),
        PropertySource::Payload => target(TargetLocation::Body),
        PropertySource::JsonPointer => target(TargetLocation::JsonPointer),
        PropertySource::FormField => target(TargetLocation::FormField),
        PropertySource::Header => target(TargetLocation::Header),
        PropertySource::UrlQuery => target(TargetLocation::UrlQuery),
        PropertySource::Meta => WriteRef::Var(String::new()),
    }
}

fn apply_change(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    frame_vars: FrameVars<'_>,
) -> Result<bool, String> {
    let rules = parse_change_rules(node)?;
    let mut actions = Vec::with_capacity(rules.len());
    {
        let env = env_of(message, ctx, &frame_vars);
        for (op, rule) in rules {
            actions.push(plan_change_rule(op, &rule, &env)?);
        }
    }
    let mut sink = take_sink(message, ctx, frame_vars);
    let mut changed = false;
    for action in actions {
        match action {
            ChangeAction::Set { to, value } => {
                changed |= match value {
                    ChangeValue::Text(text) => to.write(&mut sink, &text)?,
                    ChangeValue::Json(json) => to.write_json(&mut sink, &json)?,
                };
            }
            ChangeAction::Delete { to } => {
                changed |= to.delete(&mut sink)?;
            }
            ChangeAction::Move { from, to, value } => {
                changed |= match value {
                    ChangeValue::Text(text) => to.write(&mut sink, &text)?,
                    ChangeValue::Json(json) => to.write_json(&mut sink, &json)?,
                };
                changed |= from.delete(&mut sink)?;
            }
        }
    }
    Ok(changed)
}

pub fn change_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let changed = apply_change(node, message, ctx, None)?;
    Ok(NodeResult::main(changed))
}

pub fn change_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    for item in &mut batch.items {
        apply_change(node, &mut item.message, ctx, Some(&mut item.vars))?;
    }
    Ok(seq_result(frames_in, batch))
}

/// 序列节点统一出口：加工后的批次从端口 0 继续下发。
fn seq_result(frames_in: usize, batch: &mut SeqBatch) -> NodeResult {
    NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, std::mem::take(batch))],
        frames_in,
        frames_out: frames_in,
        dropped: 0,
    }
}

#[cfg(test)]
#[path = "nodes_flow_tests.rs"]
mod tests;

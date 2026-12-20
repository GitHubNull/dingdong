//! 功能节点（纯逻辑）：range 范围映射 / textTemplate 文本模板。

use std::collections::BTreeMap;

use serde_json::{Map, Value};

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch};
use super::model::{param_bool, param_str, Node};
use super::ports::HookMessage;
use super::values::{EvalEnv, Property, VarSink, WriteRef};

const MAX_TEMPLATE_BYTES: usize = 64 * 1024;
const MAX_RENDER_BYTES: usize = 4 * 1024 * 1024;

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

// ---------- range ----------

fn read_bound(env: &EvalEnv, params: &Map<String, Value>, key: &str) -> Result<f64, String> {
    let raw = env.expand(&param_str(params, key));
    let value: f64 = raw
        .trim()
        .parse()
        .map_err(|_| format!("范围映射 {key} 不是数字: {raw}"))?;
    if !value.is_finite() {
        return Err(format!("范围映射 {key} 非法（NaN/Inf）"));
    }
    Ok(value)
}

fn compute_range(node: &Node, env: &EvalEnv, input: f64) -> Result<f64, String> {
    let params = &node.params;
    let min_in = read_bound(env, params, "minIn")?;
    let max_in = read_bound(env, params, "maxIn")?;
    let min_out = read_bound(env, params, "minOut")?;
    let max_out = read_bound(env, params, "maxOut")?;
    if min_in == max_in {
        return Err("范围映射 minIn 与 maxIn 不能相等".to_string());
    }
    let scale = |v: f64| (v - min_in) / (max_in - min_in) * (max_out - min_out) + min_out;
    let lo = min_out.min(max_out);
    let hi = min_out.max(max_out);
    let mode = param_str(params, "mode");
    let value = match mode.as_str() {
        "" | "scaleClamp" => scale(input).clamp(lo, hi),
        "clamp" => {
            let clamped = input.clamp(min_in.min(max_in), min_in.max(max_in));
            scale(clamped)
        }
        "wrap" => {
            if hi <= lo {
                return Err("范围映射 wrap 需要 minOut 与 maxOut 构成区间".to_string());
            }
            let span = hi - lo;
            lo + (scale(input) - lo).rem_euclid(span)
        }
        other => return Err(format!("未知范围映射模式: {other}")),
    };
    if !value.is_finite() {
        return Err("范围映射结果非法（NaN/Inf）".to_string());
    }
    Ok(value)
}

fn format_number(value: f64) -> String {
    if value.fract() == 0.0 && value.abs() < 9.0e15 {
        return format!("{}", value as i64);
    }
    serde_json::Number::from_f64(value)
        .map(|number| number.to_string())
        .unwrap_or_else(|| format!("{value}"))
}

/// asNumber 写入：整数值写 JSON 整数，否则写浮点。
fn number_value(value: f64) -> Result<Value, String> {
    if value.fract() == 0.0 && value.abs() < 9.0e15 {
        return Ok(Value::Number(serde_json::Number::from(value as i64)));
    }
    serde_json::Number::from_f64(value)
        .map(Value::Number)
        .ok_or_else(|| "范围映射结果无法表示为 JSON 数字".to_string())
}

fn apply_range(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    frame_vars: FrameVars<'_>,
) -> Result<(), String> {
    let (mapped, output) = {
        let env = env_of(message, ctx, &frame_vars);
        let property = Property::from_params(&node.params);
        let raw = property.read(&env);
        let Ok(input) = raw.trim().parse::<f64>() else {
            return Ok(()); // 非数字原样通过（不报错）
        };
        let mapped = compute_range(node, &env, input)?;
        let output = WriteRef::from_params(&node.params, "output")?
            .ok_or_else(|| "范围映射节点缺少 output".to_string())?
            .resolved(&env);
        (mapped, output)
    };
    let mut sink = take_sink(message, ctx, frame_vars);
    if param_bool(&node.params, "asNumber") {
        output.write_json(&mut sink, &number_value(mapped)?)?;
    } else {
        output.write(&mut sink, &format_number(mapped))?;
    }
    Ok(())
}

pub fn range_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let before = message.clone();
    apply_range(node, message, ctx, None)?;
    Ok(NodeResult::main(*message != before))
}

pub fn range_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    for item in &mut batch.items {
        apply_range(node, &mut item.message, ctx, Some(&mut item.vars))?;
    }
    Ok(seq_result(frames_in, batch))
}

// ---------- textTemplate ----------

fn apply_text_template(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    frame_vars: FrameVars<'_>,
) -> Result<(), String> {
    let (rendered, output) = {
        let env = env_of(message, ctx, &frame_vars);
        let template = param_str(&node.params, "template");
        if template.len() > MAX_TEMPLATE_BYTES {
            return Err("文本模板超过 64 KiB 上限".to_string());
        }
        let rendered = env.expand(&template);
        if rendered.len() > MAX_RENDER_BYTES {
            return Err("文本模板渲染结果超过 4 MiB 上限".to_string());
        }
        let output = WriteRef::from_params(&node.params, "output")?
            .ok_or_else(|| "文本模板节点缺少 output".to_string())?
            .resolved(&env);
        (rendered, output)
    };
    let mut sink = take_sink(message, ctx, frame_vars);
    output.write(&mut sink, &rendered)?;
    Ok(())
}

pub fn text_template_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let before = message.clone();
    apply_text_template(node, message, ctx, None)?;
    Ok(NodeResult::main(*message != before))
}

pub fn text_template_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    for item in &mut batch.items {
        apply_text_template(node, &mut item.message, ctx, Some(&mut item.vars))?;
    }
    Ok(seq_result(frames_in, batch))
}

#[cfg(test)]
#[path = "nodes_range_tests.rs"]
mod tests;

//! function 节点执行：FnMessage 构造、FnOutput 应用到 Main 工作副本或 Seq 帧桶。

use std::collections::BTreeMap;
use std::path::Path;
use std::time::Duration;

use base64::Engine;

use super::context::ExecContext;
use super::engine::{DEFAULT_NODE_TIMEOUT, MAX_NODE_TIMEOUT};
use super::engine_types::{NodeResult, SeqBatch, SeqItem};
use super::fn_node::{self, FnMessage, FnOutput};
use super::model::{param_opt_u64, param_str, Node, MAX_OUTPUT_PORTS};
use super::ports::{set_header, HookMessage};
use super::values::EvalEnv;

/// 单次执行产出帧数上限（多输出分桶）。
const MAX_OUTPUT_FRAMES: usize = super::engine_types::MAX_FRAMES_PER_EXEC;

fn fn_timeout(node: &Node) -> Duration {
    param_opt_u64(&node.params, "timeoutMs")
        .ok()
        .flatten()
        .map(|ms| Duration::from_millis(ms).min(MAX_NODE_TIMEOUT))
        .filter(|duration| !duration.is_zero())
        .unwrap_or(DEFAULT_NODE_TIMEOUT)
}

fn build_fn_message(
    node: &Node,
    message: &HookMessage,
    ctx: &ExecContext,
    frame_vars: Option<&BTreeMap<String, String>>,
    part_index: usize,
    part_count: usize,
) -> FnMessage {
    let vars: BTreeMap<String, String> = match frame_vars {
        Some(vars) => vars.clone(),
        None => ctx
            .vars()
            .iter()
            .map(|(key, value)| (key.clone(), value.clone()))
            .collect(),
    };
    let env = EvalEnv {
        message,
        ctx,
        frame_vars,
    };
    FnMessage {
        payload_base64: base64::engine::general_purpose::STANDARD.encode(&message.body),
        payload_text: String::from_utf8_lossy(&message.body).into_owned(),
        topic: env.expand(&param_str(&node.params, "topic")),
        headers: message.headers.clone(),
        vars,
        method: message.method.clone(),
        url: message.url.clone(),
        status_code: message.status_code,
        direction: format!("{:?}", message.direction).to_lowercase(),
        part_index,
        part_count,
    }
}

/// 校验输出端口范围并过滤 Drop；返回（有效输出，丢弃数）。
fn collect_outputs(outputs: Vec<FnOutput>) -> Result<(Vec<FnOutput>, usize), String> {
    let mut kept = Vec::with_capacity(outputs.len());
    let mut dropped = 0usize;
    for output in outputs {
        if output.drop {
            dropped += 1;
            continue;
        }
        if output.port as usize >= MAX_OUTPUT_PORTS {
            return Err(format!("函数输出端口越界: {}", output.port));
        }
        kept.push(output);
    }
    if kept.len() > MAX_OUTPUT_FRAMES {
        return Err(format!("函数输出帧数超过上限 {MAX_OUTPUT_FRAMES}"));
    }
    Ok((kept, dropped))
}

fn decode_payload(output: &FnOutput) -> Result<Option<Vec<u8>>, String> {
    output
        .payload_base64
        .as_deref()
        .map(|payload| {
            base64::engine::general_purpose::STANDARD
                .decode(payload.trim())
                .map_err(|error| format!("函数返回 payloadBase64 非法: {error}"))
        })
        .transpose()
}

/// 应用输出到报文与变量；返回是否改动报文。
fn apply_output(
    output: &FnOutput,
    message: &mut HookMessage,
    set_var: &mut (dyn FnMut(&str, &str) + Send),
) -> Result<bool, String> {
    let mut changed = false;
    if let Some(body) = decode_payload(output)? {
        message.body = body;
        changed = true;
    }
    if let Some(headers) = &output.headers {
        for (name, value) in headers {
            set_header(&mut message.headers, name, value.clone());
        }
        changed = true;
    }
    if let Some(vars) = &output.set_vars {
        for (name, value) in vars {
            set_var(name, value);
        }
    }
    Ok(changed)
}

fn check_fn_error(result: &fn_node::FnResult) -> Result<(), String> {
    if let Some(error) = result
        .error
        .as_deref()
        .map(str::trim)
        .filter(|e| !e.is_empty())
    {
        let stack = result.stack.as_deref().unwrap_or_default();
        return Err(if stack.is_empty() {
            error.to_string()
        } else {
            format!("{error}\n{stack}")
        });
    }
    Ok(())
}

pub async fn function_main(
    node: &Node,
    cache_dir: &Path,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let code = param_str(&node.params, "code");
    let input = build_fn_message(node, message, ctx, None, 0, 1);
    let results = fn_node::run_batch(cache_dir, &code, &[input], fn_timeout(node)).await?;
    let result = results.into_iter().next().unwrap_or_default();
    check_fn_error(&result)?;
    let (outputs, dropped) = collect_outputs(result.outputs)?;
    if outputs.is_empty() {
        return Ok(NodeResult::silent(1, dropped));
    }
    if outputs.len() == 1 {
        let output = &outputs[0];
        let port = output.port;
        let changed = {
            let ctx = &mut *ctx;
            apply_output(output, message, &mut |name, value| ctx.set(name, value))?
        };
        return Ok(NodeResult {
            changed,
            main_ports: vec![port],
            seq_ports: Vec::new(),
            frames_in: 1,
            frames_out: 1,
            dropped,
        });
    }
    // 多输出：按端口分桶为序列帧（克隆报文 + 应用输出）。
    let mut buckets: Vec<(u32, Vec<SeqItem>)> = Vec::new();
    for output in &outputs {
        let mut frame = message.clone();
        let mut frame_vars: BTreeMap<String, String> = ctx
            .vars()
            .iter()
            .map(|(key, value)| (key.clone(), value.clone()))
            .collect();
        {
            let vars = &mut frame_vars;
            apply_output(output, &mut frame, &mut |name, value| {
                vars.insert(name.to_string(), value.to_string());
            })?;
        }
        push_bucket(
            &mut buckets,
            output.port,
            SeqItem {
                message: frame,
                vars: frame_vars,
            },
        );
    }
    let frames_out = outputs.len();
    let seq_ports = buckets
        .into_iter()
        .map(|(port, items)| (port, SeqBatch { items }))
        .collect();
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports,
        frames_in: 1,
        frames_out,
        dropped,
    })
}

pub async fn function_seq(
    node: &Node,
    cache_dir: &Path,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let code = param_str(&node.params, "code");
    let frames_in = batch.frames();
    let part_count = frames_in;
    let messages: Vec<FnMessage> = batch
        .items
        .iter()
        .enumerate()
        .map(|(index, item)| {
            build_fn_message(
                node,
                &item.message,
                ctx,
                Some(&item.vars),
                index,
                part_count,
            )
        })
        .collect();
    let results = fn_node::run_batch(cache_dir, &code, &messages, fn_timeout(node)).await?;
    let originals = std::mem::take(&mut batch.items);
    let mut buckets: Vec<(u32, Vec<SeqItem>)> = Vec::new();
    let mut total_out = 0usize;
    let mut dropped = 0usize;
    for (mut item, result) in originals.into_iter().zip(results) {
        check_fn_error(&result)?;
        let (outputs, drop_count) = collect_outputs(result.outputs)?;
        dropped += drop_count;
        total_out += outputs.len();
        if total_out > super::engine_types::MAX_SEQ_ITEMS {
            return Err(format!(
                "函数输出帧数超过上限 {}",
                super::engine_types::MAX_SEQ_ITEMS
            ));
        }
        if outputs.is_empty() {
            dropped += 1;
            continue;
        }
        if outputs.len() == 1 {
            let output = &outputs[0];
            let vars = &mut item.vars;
            apply_output(output, &mut item.message, &mut |name, value| {
                vars.insert(name.to_string(), value.to_string());
            })?;
            push_bucket(&mut buckets, output.port, item);
            continue;
        }
        for output in &outputs {
            let mut frame = item.clone();
            let vars = &mut frame.vars;
            apply_output(output, &mut frame.message, &mut |name, value| {
                vars.insert(name.to_string(), value.to_string());
            })?;
            push_bucket(&mut buckets, output.port, frame);
        }
    }
    let seq_ports = buckets
        .into_iter()
        .map(|(port, items)| (port, SeqBatch { items }))
        .collect();
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports,
        frames_in,
        frames_out: total_out,
        dropped,
    })
}

fn push_bucket(buckets: &mut Vec<(u32, Vec<SeqItem>)>, port: u32, item: SeqItem) {
    if let Some((_, items)) = buckets.iter_mut().find(|(p, _)| *p == port) {
        items.push(item);
    } else {
        buckets.push((port, vec![item]));
    }
}

#[cfg(test)]
#[path = "nodes_function_tests.rs"]
mod tests;

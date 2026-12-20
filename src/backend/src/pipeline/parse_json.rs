//! json 解析节点：pretty / minify / extract / validate，many 顶层数组展开为序列。

use serde_json::Value;

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch};
use super::model::{param_bool, param_str, Node};
use super::nodes_parse::{self, frame_vars_snapshot};
use super::ports::HookMessage;
use super::values::{EvalEnv, VarSink, WriteRef};

enum JsonOutcome {
    Written(bool),
    Frames(SeqBatch),
}

fn process_json(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    frame_vars: Option<&mut std::collections::BTreeMap<String, String>>,
) -> Result<JsonOutcome, String> {
    let text = nodes_parse::body_text(message)?;
    let value: Value =
        serde_json::from_str(&text).map_err(|error| format!("body 不是合法 JSON: {error}"))?;
    let action = param_str(&node.params, "action");
    let many = param_bool(&node.params, "many");
    if many {
        let Value::Array(items) = value else {
            return Err("many 需要顶层 JSON 数组".to_string());
        };
        if items.len() > super::engine_types::MAX_SEQ_ITEMS {
            return Err(format!(
                "序列帧数超过上限 {}",
                super::engine_types::MAX_SEQ_ITEMS
            ));
        }
        let texts = items
            .iter()
            .map(serde_json::to_string)
            .collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("序列化失败: {error}"))?;
        let vars = frame_vars_snapshot(ctx, frame_vars.as_deref());
        return Ok(JsonOutcome::Frames(nodes_parse::frames_from_texts(
            texts, message, vars,
        )?));
    }
    let (rendered, output) = {
        let env = EvalEnv {
            message,
            ctx,
            frame_vars: frame_vars.as_deref(),
        };
        let rendered = match action.as_str() {
            "pretty" => serde_json::to_string_pretty(&value)
                .map_err(|error| format!("序列化失败: {error}"))?,
            "" | "minify" => {
                serde_json::to_string(&value).map_err(|error| format!("序列化失败: {error}"))?
            }
            "validate" => return Ok(JsonOutcome::Written(false)),
            "extract" => {
                let selector = env.expand(&param_str(&node.params, "selector"));
                if selector.trim().is_empty() {
                    return Err("json extract 需要 selector".to_string());
                }
                crate::session::json_path::get_value(&text, &selector)
                    .ok_or_else(|| format!("JSON 路径 {selector} 未命中"))?
            }
            other => return Err(format!("未知 json 动作: {other}")),
        };
        let output = WriteRef::from_params(&node.params, "output")?
            .unwrap_or(WriteRef::Target(super::locate::TargetSpec {
                location: super::locate::TargetLocation::Body,
                selector: String::new(),
            }))
            .resolved(&env);
        (rendered, output)
    };
    let mut sink = VarSink {
        message,
        ctx,
        frame_vars,
    };
    let changed = output.write(&mut sink, &rendered)?;
    Ok(JsonOutcome::Written(changed))
}

pub fn json_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    match process_json(node, message, ctx, None)? {
        JsonOutcome::Written(changed) => Ok(NodeResult::main(changed)),
        JsonOutcome::Frames(frames) => {
            let frames_out = frames.frames();
            Ok(NodeResult {
                changed: false,
                main_ports: Vec::new(),
                seq_ports: vec![(0, frames)],
                frames_in: 1,
                frames_out,
                dropped: 0,
            })
        }
    }
}

pub fn json_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    let items = std::mem::take(&mut batch.items);
    let mut out: Vec<super::engine_types::SeqItem> = Vec::new();
    for mut item in items {
        match process_json(node, &mut item.message, ctx, Some(&mut item.vars))? {
            JsonOutcome::Written(_) => out.push(item),
            JsonOutcome::Frames(frames) => out.extend(frames.items),
        }
    }
    let frames_out = out.len();
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, SeqBatch { items: out })],
        frames_in,
        frames_out,
        dropped: 0,
    })
}

#[cfg(test)]
#[path = "parse_json_tests.rs"]
mod tests;

//! yaml 解析节点：toJson / fromYaml / validate；many 多文档（---）展开为序列。

use serde::Deserialize;
use serde_json::Value;

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch};
use super::model::{param_bool, param_str, Node};
use super::nodes_parse::{self, frame_vars_snapshot};
use super::ports::HookMessage;

enum YamlOutcome {
    Written(bool),
    Frames(SeqBatch),
}

fn process_yaml(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    frame_vars: Option<&std::collections::BTreeMap<String, String>>,
) -> Result<YamlOutcome, String> {
    let text = nodes_parse::body_text(message)?;
    let action = param_str(&node.params, "action");
    if param_bool(&node.params, "many") {
        let mut texts = Vec::new();
        for document in serde_yaml::Deserializer::from_str(&text) {
            if texts.len() >= super::engine_types::MAX_SEQ_ITEMS {
                return Err(format!(
                    "序列帧数超过上限 {}",
                    super::engine_types::MAX_SEQ_ITEMS
                ));
            }
            let value =
                Value::deserialize(document).map_err(|error| format!("YAML 解析失败: {error}"))?;
            texts.push(
                serde_json::to_string(&value).map_err(|error| format!("序列化失败: {error}"))?,
            );
        }
        if texts.is_empty() {
            return Err("many 需要至少一个 YAML 文档".to_string());
        }
        let vars = frame_vars_snapshot(ctx, frame_vars);
        return Ok(YamlOutcome::Frames(nodes_parse::frames_from_texts(
            texts, message, vars,
        )?));
    }
    match action.as_str() {
        "toJson" => {
            let value: Value =
                serde_yaml::from_str(&text).map_err(|error| format!("YAML 解析失败: {error}"))?;
            message.body = serde_json::to_string(&value)
                .map_err(|error| format!("序列化失败: {error}"))?
                .into_bytes();
            Ok(YamlOutcome::Written(true))
        }
        "fromYaml" => {
            let value: Value = serde_json::from_str(&text)
                .map_err(|error| format!("body 不是合法 JSON: {error}"))?;
            message.body = serde_yaml::to_string(&value)
                .map_err(|error| format!("YAML 序列化失败: {error}"))?
                .into_bytes();
            Ok(YamlOutcome::Written(true))
        }
        "validate" => {
            serde_yaml::from_str::<Value>(&text)
                .map_err(|error| format!("YAML 解析失败: {error}"))?;
            Ok(YamlOutcome::Written(false))
        }
        other => Err(format!("未知 yaml 动作: {other}")),
    }
}

pub fn yaml_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    match process_yaml(node, message, ctx, None)? {
        YamlOutcome::Written(changed) => Ok(NodeResult::main(changed)),
        YamlOutcome::Frames(frames) => {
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

pub fn yaml_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    let items = std::mem::take(&mut batch.items);
    let mut out = Vec::new();
    for mut item in items {
        match process_yaml(node, &mut item.message, ctx, Some(&item.vars))? {
            YamlOutcome::Written(_) => out.push(item),
            YamlOutcome::Frames(frames) => out.extend(frames.items),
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
#[path = "parse_yaml_tests.rs"]
mod tests;

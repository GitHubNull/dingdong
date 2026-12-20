//! html 解析节点：CSS 选择器提取（text / html / attr），all 全匹配展开为序列。
//! 不执行脚本、不加载外部资源；匹配 ≤1000。

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch};
use super::model::{param_bool, param_str, Node};
use super::nodes_parse::{self, frame_vars_snapshot};
use super::ports::HookMessage;
use super::values::{EvalEnv, VarSink, WriteRef};

const MAX_MATCHES: usize = 1_000;

enum HtmlOutcome {
    Written(bool),
    Frames(SeqBatch),
}

fn extract_values(node: &Node, text: &str) -> Result<Vec<String>, String> {
    let selector_raw = param_str(&node.params, "selector");
    if selector_raw.trim().is_empty() {
        return Err("html 节点需要 selector".to_string());
    }
    let selector = scraper::Selector::parse(&selector_raw)
        .map_err(|error| format!("CSS 选择器无效: {error}"))?;
    let document = scraper::Html::parse_document(text);
    let extract = param_str(&node.params, "extract");
    let attr = param_str(&node.params, "attr");
    let all = param_bool(&node.params, "all");
    let trim = param_bool(&node.params, "trim");
    let mut values = Vec::new();
    for element in document.select(&selector) {
        let value = match extract.as_str() {
            "" | "text" => element.text().collect::<String>(),
            "html" => element.inner_html(),
            "attr" => {
                if attr.trim().is_empty() {
                    return Err("html attr 提取需要 attr 参数".to_string());
                }
                element
                    .value()
                    .attr(attr.trim())
                    .unwrap_or_default()
                    .to_string()
            }
            other => return Err(format!("未知 html 提取方式: {other}")),
        };
        let value = if trim {
            value.trim().to_string()
        } else {
            value
        };
        values.push(value);
        if values.len() >= MAX_MATCHES {
            break;
        }
        if !all {
            break;
        }
    }
    if values.is_empty() {
        return Err(format!("选择器未命中: {selector_raw}"));
    }
    Ok(values)
}

fn process_html(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    frame_vars: Option<&mut std::collections::BTreeMap<String, String>>,
) -> Result<HtmlOutcome, String> {
    let text = nodes_parse::body_text(message)?;
    let values = extract_values(node, &text)?;
    if param_bool(&node.params, "all") {
        let vars = frame_vars_snapshot(ctx, frame_vars.as_deref());
        return Ok(HtmlOutcome::Frames(nodes_parse::frames_from_texts(
            values, message, vars,
        )?));
    }
    let output = {
        let env = EvalEnv {
            message,
            ctx,
            frame_vars: frame_vars.as_deref(),
        };
        WriteRef::from_params(&node.params, "output")?
            .unwrap_or(WriteRef::Target(super::locate::TargetSpec {
                location: super::locate::TargetLocation::Body,
                selector: String::new(),
            }))
            .resolved(&env)
    };
    let mut sink = VarSink {
        message,
        ctx,
        frame_vars,
    };
    let changed = output.write(&mut sink, &values[0])?;
    Ok(HtmlOutcome::Written(changed))
}

pub fn html_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    match process_html(node, message, ctx, None)? {
        HtmlOutcome::Written(changed) => Ok(NodeResult::main(changed)),
        HtmlOutcome::Frames(frames) => {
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

pub fn html_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    let items = std::mem::take(&mut batch.items);
    let mut out = Vec::new();
    for mut item in items {
        match process_html(node, &mut item.message, ctx, Some(&mut item.vars))? {
            HtmlOutcome::Written(_) => out.push(item),
            HtmlOutcome::Frames(frames) => out.extend(frames.items),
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
#[path = "parse_html_tests.rs"]
mod tests;

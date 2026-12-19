//! httpRequest 节点：出站 HTTP 调用（rustls、不跟随重定向、不走系统代理）。

use std::time::Duration;

use serde_json::Value;

use super::context::ExecContext;
use super::engine::{DEFAULT_NODE_TIMEOUT, MAX_NODE_TIMEOUT};
use super::engine_types::{NodeResult, SeqBatch, SeqItem};
use super::http_client;
use super::model::{param_str, Node};
use super::ports::HookMessage;
use super::values::EvalEnv;

const MAX_SEQ_FRAMES: usize = 20;
const MAX_RESPONSE_BYTES: usize = 4 * 1024 * 1024;

// ---------- httpRequest ----------

struct HttpRequestPlan {
    method: String,
    url: String,
    headers: Vec<(String, String)>,
    body: Vec<u8>,
    timeout: Duration,
    max_response_bytes: usize,
    save_as: String,
    extract_pointer: String,
    status_save_as: String,
    write_back_body: bool,
}

fn parse_http_request(
    node: &Node,
    env: &EvalEnv,
    message: &HookMessage,
) -> Result<HttpRequestPlan, String> {
    let method = {
        let value = env.expand(&param_str(&node.params, "method"));
        if value.trim().is_empty() {
            message.method.clone()
        } else {
            value.trim().to_uppercase()
        }
    };
    let url = {
        let value = env.expand(&param_str(&node.params, "url"));
        if value.trim().is_empty() {
            message.url.clone()
        } else {
            value
        }
    };
    let mut headers = Vec::new();
    for line in param_str(&node.params, "headers").lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let Some((name, value)) = line.split_once(':') else {
            return Err(format!("请求头行缺少冒号: {line}"));
        };
        headers.push((name.trim().to_string(), env.expand(value.trim())));
    }
    let body = match param_str(&node.params, "bodySource").as_str() {
        "template" => env
            .expand(&param_str(&node.params, "bodyTemplate"))
            .into_bytes(),
        "message" => message.body.clone(),
        _ => Vec::new(),
    };
    let timeout_ms = node
        .params
        .get("timeoutMs")
        .and_then(Value::as_u64)
        .unwrap_or(DEFAULT_NODE_TIMEOUT.as_millis() as u64)
        .clamp(1_000, MAX_NODE_TIMEOUT.as_millis() as u64);
    let max_response_bytes = node
        .params
        .get("maxResponseBytes")
        .and_then(Value::as_u64)
        .map(|bytes| (bytes as usize).min(MAX_RESPONSE_BYTES))
        .unwrap_or(MAX_RESPONSE_BYTES);
    Ok(HttpRequestPlan {
        method,
        url,
        headers,
        body,
        timeout: Duration::from_millis(timeout_ms),
        max_response_bytes,
        save_as: param_str(&node.params, "saveAs"),
        extract_pointer: param_str(&node.params, "extractPointer"),
        status_save_as: param_str(&node.params, "statusSaveAs"),
        write_back_body: param_str(&node.params, "writeBack") == "body",
    })
}

async fn run_http_request(
    plan: &HttpRequestPlan,
    message: &mut HookMessage,
    set_var: &mut (dyn FnMut(&str, &str) + Send),
) -> Result<NodeResult, String> {
    let response = http_client::send(
        &plan.method,
        &plan.url,
        &plan.headers,
        plan.body.clone(),
        plan.timeout,
        plan.max_response_bytes,
    )
    .await?;
    let mut changed = false;
    if !plan.status_save_as.trim().is_empty() {
        set_var(plan.status_save_as.trim(), &response.status.to_string());
    }
    if !plan.save_as.trim().is_empty() {
        let body_text = String::from_utf8_lossy(&response.body).into_owned();
        let value = if plan.extract_pointer.trim().is_empty() {
            body_text
        } else {
            crate::session::json_path::get_value(&body_text, plan.extract_pointer.trim())
                .unwrap_or_default()
        };
        set_var(plan.save_as.trim(), &value);
    }
    if plan.write_back_body {
        message.body = response.body;
        changed = true;
    }
    Ok(NodeResult {
        changed,
        main_ports: vec![if (200..300).contains(&response.status) {
            0
        } else {
            1
        }],
        seq_ports: Vec::new(),
        frames_in: 1,
        frames_out: 1,
        dropped: 0,
    })
}

pub async fn http_request_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let plan = {
        let env = EvalEnv::main(message, ctx);
        parse_http_request(node, &env, message)?
    };
    let ctx = &mut *ctx;
    run_http_request(&plan, message, &mut |name, value| {
        ctx.set(name, value);
    })
    .await
}

pub async fn http_request_seq(
    node: &Node,
    batch: &mut SeqBatch,
    _ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    if frames_in > MAX_SEQ_FRAMES {
        return Err(format!("httpRequest 节点序列帧数超过上限 {MAX_SEQ_FRAMES}"));
    }
    let items = std::mem::take(&mut batch.items);
    let mut port0: Vec<SeqItem> = Vec::new();
    let mut port1: Vec<SeqItem> = Vec::new();
    for mut item in items {
        let plan = {
            let env = EvalEnv {
                message: &item.message,
                ctx: _ctx,
                frame_vars: Some(&item.vars),
            };
            parse_http_request(node, &env, &item.message)?
        };
        let result = {
            let vars = &mut item.vars;
            run_http_request(&plan, &mut item.message, &mut |name, value| {
                vars.insert(name.to_string(), value.to_string());
            })
            .await?
        };
        if result.main_ports == [0] {
            port0.push(item);
        } else {
            port1.push(item);
        }
    }
    let frames_out = port0.len() + port1.len();
    let mut seq_ports = Vec::new();
    if !port0.is_empty() {
        seq_ports.push((0, SeqBatch { items: port0 }));
    }
    if !port1.is_empty() {
        seq_ports.push((1, SeqBatch { items: port1 }));
    }
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports,
        frames_in,
        frames_out,
        dropped: 0,
    })
}

#[cfg(test)]
#[path = "nodes_http_req_tests.rs"]
mod tests;

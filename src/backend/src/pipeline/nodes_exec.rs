//! exec 节点：直接执行外部命令（不经 shell），按退出码路由端口。

use std::sync::atomic::AtomicBool;
use std::time::Duration;

use super::context::ExecContext;
use super::engine::{DEFAULT_NODE_TIMEOUT, MAX_NODE_TIMEOUT};
use super::engine_types::{NodeResult, SeqBatch, SeqItem};
use super::model::{param_str, Node};
use super::ports::HookMessage;
use super::values::EvalEnv;

const MAX_SEQ_FRAMES: usize = 10;

struct ExecPlan {
    program: String,
    args: Vec<String>,
    timeout: Duration,
    stdin_body: bool,
    stdout_to: StdoutTo,
    save_as: String,
    save_exit_code_as: String,
    save_stderr_as: String,
}

#[derive(PartialEq)]
enum StdoutTo {
    None,
    Var,
    Body,
}

fn parse_exec(node: &Node, env: &EvalEnv) -> Result<ExecPlan, String> {
    let program = env.expand(&param_str(&node.params, "program"));
    if program.trim().is_empty() {
        return Err("执行命令节点缺少 program".to_string());
    }
    let args = param_str(&node.params, "args")
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(|line| env.expand(line))
        .collect();
    let timeout_ms = node
        .params
        .get("timeoutMs")
        .and_then(serde_json::Value::as_u64)
        .unwrap_or(DEFAULT_NODE_TIMEOUT.as_millis() as u64)
        .clamp(1_000, MAX_NODE_TIMEOUT.as_millis() as u64);
    let stdout_to = match param_str(&node.params, "stdoutTo").as_str() {
        "body" => StdoutTo::Body,
        "var" => StdoutTo::Var,
        _ => StdoutTo::None,
    };
    Ok(ExecPlan {
        program,
        args,
        timeout: Duration::from_millis(timeout_ms),
        stdin_body: param_str(&node.params, "stdin") == "body",
        stdout_to,
        save_as: param_str(&node.params, "saveAs"),
        save_exit_code_as: param_str(&node.params, "saveExitCodeAs"),
        save_stderr_as: param_str(&node.params, "saveStderrAs"),
    })
}

struct ExecOutcome {
    exit_code: i32,
    stdout: Vec<u8>,
    stderr: String,
}

async fn run_process(plan: &ExecPlan, stdin: Option<Vec<u8>>) -> Result<ExecOutcome, String> {
    let mut command = tokio::process::Command::new(&plan.program);
    command.args(&plan.args);
    let cancel = AtomicBool::new(false);
    let output = crate::filter_script::execute(
        &mut command,
        stdin,
        &cancel,
        plan.timeout,
        "流水线 exec 节点",
    )
    .await
    .map_err(|error| format!("命令执行失败: {error}"))?;
    Ok(ExecOutcome {
        exit_code: output.status.code().unwrap_or(-1),
        stdout: output.stdout,
        stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
    })
}

fn apply_outcome(
    plan: &ExecPlan,
    outcome: &ExecOutcome,
    message: &mut HookMessage,
    set_var: &mut (dyn FnMut(&str, &str) + Send),
) -> Result<NodeResult, String> {
    let mut changed = false;
    if !plan.save_exit_code_as.trim().is_empty() {
        set_var(
            plan.save_exit_code_as.trim(),
            &outcome.exit_code.to_string(),
        );
    }
    if !plan.save_stderr_as.trim().is_empty() {
        set_var(plan.save_stderr_as.trim(), outcome.stderr.trim());
    }
    match plan.stdout_to {
        StdoutTo::Body => {
            message.body = outcome.stdout.clone();
            changed = true;
        }
        StdoutTo::Var => {
            let name = if plan.save_as.trim().is_empty() {
                "stdout"
            } else {
                plan.save_as.trim()
            };
            set_var(name, &String::from_utf8_lossy(&outcome.stdout));
        }
        StdoutTo::None => {}
    }
    Ok(NodeResult {
        changed,
        main_ports: vec![if outcome.exit_code == 0 { 0 } else { 1 }],
        seq_ports: Vec::new(),
        frames_in: 1,
        frames_out: 1,
        dropped: 0,
    })
}

pub async fn exec_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let plan = {
        let env = EvalEnv::main(message, ctx);
        parse_exec(node, &env)?
    };
    let stdin = plan.stdin_body.then(|| message.body.clone());
    let outcome = run_process(&plan, stdin).await?;
    let ctx = &mut *ctx;
    apply_outcome(&plan, &outcome, message, &mut |name, value| {
        ctx.set(name, value);
    })
}

pub async fn exec_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    if frames_in == 0 {
        return Ok(NodeResult::silent(0, 0));
    }
    if frames_in > MAX_SEQ_FRAMES {
        return Err(format!("exec 节点序列帧数超过上限 {MAX_SEQ_FRAMES}"));
    }
    let plan = {
        let first = batch.items.first().expect("frames_in > 0");
        let env = EvalEnv {
            message: &first.message,
            ctx,
            frame_vars: Some(&first.vars),
        };
        parse_exec(node, &env)?
    };
    let items = std::mem::take(&mut batch.items);
    let mut port0: Vec<SeqItem> = Vec::new();
    let mut port1: Vec<SeqItem> = Vec::new();
    for mut item in items {
        let stdin = plan.stdin_body.then(|| item.message.body.clone());
        let outcome = run_process(&plan, stdin).await?;
        let result = {
            let vars = &mut item.vars;
            apply_outcome(&plan, &outcome, &mut item.message, &mut |name, value| {
                vars.insert(name.to_string(), value.to_string());
            })?
        };
        if result.main_ports == [0] {
            port0.push(item);
        } else {
            port1.push(item);
        }
    }
    let mut seq_ports = Vec::new();
    let frames_out = port0.len() + port1.len();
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
#[path = "nodes_exec_tests.rs"]
mod tests;

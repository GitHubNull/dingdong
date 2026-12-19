//! 网络节点：httpIn 入口门卫 / httpResponse 响应改写 / httpRequest 出站请求。

use std::collections::BTreeMap;

use serde_json::Value;

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch, SeqItem};
use super::model::{param_str, Direction, Node};
use super::ports::{set_header, HookMessage};
use super::values::EvalEnv;

// ---------- httpIn ----------

struct HttpInPlan {
    direction: Option<Direction>,
    methods: Vec<String>,
    url_match: UrlMatch,
    status_match: Option<StatusMatch>,
}

enum UrlMatch {
    Any,
    Contains(String),
    Prefix(String),
    Regex(regex::Regex),
}

enum StatusMatch {
    Exact(u16),
    Twoxx,
    Range(u16, u16),
}

impl StatusMatch {
    fn matches(&self, status: u16) -> bool {
        match self {
            Self::Exact(expect) => status == *expect,
            Self::Twoxx => (200..300).contains(&status),
            Self::Range(min, max) => status >= *min && status <= *max,
        }
    }
}

fn parse_http_in(node: &Node, env: &EvalEnv) -> Result<HttpInPlan, String> {
    let direction = match param_str(&node.params, "direction").as_str() {
        "request" => Some(Direction::Request),
        "response" => Some(Direction::Response),
        _ => None,
    };
    let methods = match node.params.get("methods") {
        Some(Value::Array(items)) => items
            .iter()
            .filter_map(Value::as_str)
            .map(str::to_uppercase)
            .collect(),
        _ => param_str(&node.params, "methods")
            .split([',', ' '])
            .map(str::trim)
            .filter(|item| !item.is_empty())
            .map(str::to_uppercase)
            .collect(),
    };
    let url_match = match param_str(&node.params, "urlMatch").as_str() {
        "" | "any" => UrlMatch::Any,
        "contains" => UrlMatch::Contains(env.expand(&param_str(&node.params, "urlPattern"))),
        "prefix" => UrlMatch::Prefix(env.expand(&param_str(&node.params, "urlPattern"))),
        "regex" => {
            let pattern = env.expand(&param_str(&node.params, "urlPattern"));
            UrlMatch::Regex(
                regex::Regex::new(&pattern).map_err(|error| format!("正则无效: {error}"))?,
            )
        }
        other => return Err(format!("未知 urlMatch: {other}")),
    };
    let status_match = match param_str(&node.params, "statusMatch").as_str() {
        "" => None,
        "2xx" => Some(StatusMatch::Twoxx),
        exact if exact.chars().all(|c| c.is_ascii_digit()) => Some(StatusMatch::Exact(
            exact
                .parse()
                .map_err(|_| format!("非法 statusMatch: {exact}"))?,
        )),
        range if range.contains('-') => {
            let (min, max) = range.split_once('-').unwrap_or_default();
            let min: u16 = min
                .trim()
                .parse()
                .map_err(|_| format!("非法 statusMatch: {range}"))?;
            let max: u16 = max
                .trim()
                .parse()
                .map_err(|_| format!("非法 statusMatch: {range}"))?;
            Some(StatusMatch::Range(min, max))
        }
        other => return Err(format!("非法 statusMatch: {other}")),
    };
    Ok(HttpInPlan {
        direction,
        methods,
        url_match,
        status_match,
    })
}

impl HttpInPlan {
    fn matches(&self, message: &HookMessage) -> bool {
        if let Some(direction) = self.direction {
            if message.direction != direction {
                return false;
            }
        }
        if !self.methods.is_empty() && !self.methods.iter().any(|m| m == &message.method) {
            return false;
        }
        let url_ok = match &self.url_match {
            UrlMatch::Any => true,
            UrlMatch::Contains(pattern) => message.url.contains(pattern.as_str()),
            UrlMatch::Prefix(prefix) => message.url.starts_with(prefix.as_str()),
            UrlMatch::Regex(regex) => regex.is_match(&message.url),
        };
        if !url_ok {
            return false;
        }
        match &self.status_match {
            Some(status_match) => {
                message.direction == Direction::Response
                    && status_match.matches(message.status_code)
            }
            None => true,
        }
    }
}

pub fn http_in_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let plan = {
        let env = EvalEnv::main(message, ctx);
        parse_http_in(node, &env)?
    };
    let port = if plan.matches(message) { 0 } else { 1 };
    Ok(NodeResult {
        changed: false,
        main_ports: vec![port],
        seq_ports: Vec::new(),
        frames_in: 1,
        frames_out: 1,
        dropped: 0,
    })
}

pub fn http_in_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let plan = {
        let first = batch.items.first();
        let env = first.map(|item| EvalEnv {
            message: &item.message,
            ctx,
            frame_vars: Some(&item.vars),
        });
        let fallback;
        let env = match &env {
            Some(env) => env,
            None => {
                fallback = EvalEnv {
                    message: &FALLBACK_MESSAGE,
                    ctx,
                    frame_vars: None,
                };
                &fallback
            }
        };
        parse_http_in(node, env)?
    };
    let frames_in = batch.frames();
    let mut hit: Vec<SeqItem> = Vec::new();
    let mut miss: Vec<SeqItem> = Vec::new();
    for item in std::mem::take(&mut batch.items) {
        if plan.matches(&item.message) {
            hit.push(item);
        } else {
            miss.push(item);
        }
    }
    let frames_out = hit.len() + miss.len();
    let mut seq_ports = Vec::new();
    if !hit.is_empty() {
        seq_ports.push((0, SeqBatch { items: hit }));
    }
    if !miss.is_empty() {
        seq_ports.push((1, SeqBatch { items: miss }));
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

static FALLBACK_MESSAGE: HookMessage = HookMessage {
    direction: Direction::Request,
    method: String::new(),
    url: String::new(),
    status_code: 0,
    headers: BTreeMap::new(),
    body: Vec::new(),
    content_type: String::new(),
};

// ---------- httpResponse ----------

fn apply_http_response(
    node: &Node,
    message: &mut HookMessage,
    ctx: &ExecContext,
    frame_vars: Option<&BTreeMap<String, String>>,
) -> Result<bool, String> {
    if message.direction != Direction::Response {
        return Ok(false); // 请求帧原样透传
    }
    // 先展开全部取值（只读），再统一写回。
    let (status, headers, body) = {
        let env = EvalEnv {
            message,
            ctx,
            frame_vars,
        };
        let status_raw = env.expand(&param_str(&node.params, "statusCode"));
        let status = if status_raw.trim().is_empty() {
            None
        } else {
            let status: u16 = status_raw
                .trim()
                .parse()
                .map_err(|_| format!("非法 statusCode: {status_raw}"))?;
            if !(100..=599).contains(&status) {
                return Err(format!("statusCode 超出 100..599: {status}"));
            }
            Some(status)
        };
        let mut headers = Vec::new();
        for line in param_str(&node.params, "headers").lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let Some((name, value)) = line.split_once(':') else {
                return Err(format!("响应头行缺少冒号: {line}"));
            };
            let name = name.trim();
            if name.is_empty() {
                return Err("响应头名为空".to_string());
            }
            headers.push((name.to_string(), env.expand(value.trim())));
        }
        let body = if param_str(&node.params, "bodyMode") == "keep" {
            None
        } else {
            let body = param_str(&node.params, "body");
            (!body.is_empty()).then(|| env.expand(&body))
        };
        (status, headers, body)
    };
    let mut changed = false;
    if let Some(status) = status {
        message.status_code = status;
        changed = true;
    }
    for (name, value) in headers {
        set_header(&mut message.headers, &name, value);
        changed = true;
    }
    if let Some(body) = body {
        message.body = body.into_bytes();
        changed = true;
    }
    Ok(changed)
}

pub fn http_response_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let changed = apply_http_response(node, message, ctx, None)?;
    Ok(NodeResult::main(changed))
}

pub fn http_response_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    for item in &mut batch.items {
        apply_http_response(node, &mut item.message, ctx, Some(&item.vars))?;
    }
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, std::mem::take(batch))],
        frames_in,
        frames_out: frames_in,
        dropped: 0,
    })
}

//! 旧 11 节点的参数解析与执行（dispatch 之外的执行体）。

use std::collections::BTreeMap;
use std::path::Path;
use std::time::Duration;

use super::builtin::{self, CodecKind, HashKind};
use super::context::ExecContext;
use super::crypto_asym::{self, RsaPadding, Sm2CipherOrder};
use super::crypto_sym::{self, DataEncoding, KeyEncoding, SymAlgorithm};
use super::engine::{DEFAULT_NODE_TIMEOUT, MAX_NODE_TIMEOUT};
use super::engine_types::NodeResult;
use super::go_node;
use super::locate::{read_target, write_target, TargetLocation, TargetSpec};
use super::model::{
    param_opt_u64, param_str, param_u64, Direction, GoScriptDef, HookPoint, Node, NodeKind,
};
use super::ports::HookMessage;

pub(super) async fn execute_node_main(
    node: &Node,
    hook: HookPoint,
    scripts: &[GoScriptDef],
    cache_dir: &Path,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    match node.kind {
        NodeKind::Extract => execute_extract(node, message, ctx).map(|_| NodeResult::main(false)),
        NodeKind::Template => {
            let save_as = param_str(&node.params, "saveAs");
            if save_as.trim().is_empty() {
                return Err("模板节点缺少 saveAs".to_string());
            }
            let template = param_str(&node.params, "template");
            let value = ctx.expand(&template);
            ctx.set(&save_as, value);
            Ok(NodeResult::main(false))
        }
        NodeKind::Decode | NodeKind::Encode => {
            execute_codec(node, message, ctx).map(NodeResult::main)
        }
        NodeKind::Decrypt | NodeKind::Encrypt => {
            execute_crypto(node, message, ctx).map(NodeResult::main)
        }
        NodeKind::Hash => execute_hash(node, message, ctx).map(NodeResult::main),
        NodeKind::GoScript => {
            let script_id = param_str(&node.params, "scriptId");
            let script = scripts
                .iter()
                .find(|script| script.id == script_id)
                .ok_or_else(|| format!("脚本 {script_id} 不存在"))?;
            if !script.enabled {
                return Ok(NodeResult::main(false));
            }
            let timeout = param_opt_u64(&node.params, "timeoutMs")
                .ok()
                .flatten()
                .map(|ms| Duration::from_millis(ms).min(MAX_NODE_TIMEOUT))
                .filter(|duration| !duration.is_zero())
                .unwrap_or(DEFAULT_NODE_TIMEOUT);
            go_node::run(cache_dir, script, node, hook, message, ctx, timeout)
                .await
                .map(NodeResult::main)
        }
        // 注入节点只在手动触发时作为种子（正常链路不执行）；调试节点纯透传；注释不执行；
        // 钩子输入/输出是图的边界锚点，本身不改报文（播种与跳过逻辑在 engine 编排层）。
        NodeKind::Inject
        | NodeKind::Debug
        | NodeKind::Comment
        | NodeKind::HookIn
        | NodeKind::HookOut => Ok(NodeResult::main(false)),
        // W2 功能节点（纯逻辑/时序）。
        NodeKind::Switch => super::nodes_switch::switch_main(node, message, ctx),
        NodeKind::Filter => super::nodes_switch::filter_main(node, message, ctx),
        NodeKind::Change => super::nodes_flow::change_main(node, message, ctx),
        NodeKind::Range => super::nodes_range::range_main(node, message, ctx),
        NodeKind::TextTemplate => super::nodes_range::text_template_main(node, message, ctx),
        NodeKind::Delay => super::nodes_timing::delay_main(node, message, ctx).await,
        NodeKind::Trigger => super::nodes_timing::trigger_main(node, message, ctx).await,
        NodeKind::TimeRange => super::nodes_timing::time_range_main(node, message, ctx),
        // W3 进程/网络/存储节点。
        NodeKind::Function => {
            super::nodes_function::function_main(node, cache_dir, message, ctx).await
        }
        NodeKind::Exec => super::nodes_exec::exec_main(node, message, ctx).await,
        NodeKind::HttpIn => super::nodes_net::http_in_main(node, message, ctx),
        NodeKind::HttpResponse => super::nodes_net::http_response_main(node, message, ctx),
        NodeKind::HttpRequest => super::nodes_http_req::http_request_main(node, message, ctx).await,
        NodeKind::FileWrite => super::nodes_storage::file_write_main(node, message, ctx).await,
        NodeKind::FileRead => super::nodes_storage::file_read_main(node, message, ctx).await,
        // W4 序列化与解析节点。
        NodeKind::Split => super::nodes_seq::split_main(node, message, ctx),
        NodeKind::Join => super::nodes_seq::join_main(node, message, ctx),
        NodeKind::Sort => super::nodes_seq_order::sort_main(node, message, ctx),
        NodeKind::Batch => super::nodes_seq_order::batch_main(node, message, ctx),
        NodeKind::Json => super::parse_json::json_main(node, message, ctx),
        NodeKind::Xml => super::parse_xml::xml_main(node, message, ctx),
        NodeKind::Yaml => super::parse_yaml::yaml_main(node, message, ctx),
        NodeKind::Csv => super::parse_csv::csv_main(node, message, ctx),
        NodeKind::Html => super::parse_html::html_main(node, message, ctx),
    }
}

/// 从 inject 节点参数构造种子报文，并把 `vars`（每行 `name=value`）写入上下文。
pub(crate) fn seed_from_inject(
    node: &Node,
    direction: Direction,
    ctx: &mut ExecContext,
) -> HookMessage {
    let method = {
        let value = param_str(&node.params, "method").trim().to_uppercase();
        if value.is_empty() {
            "GET".to_string()
        } else {
            value
        }
    };
    let url = {
        let value = param_str(&node.params, "url").trim().to_string();
        if value.is_empty() {
            "http://example.test/".to_string()
        } else {
            value
        }
    };
    let headers = parse_header_lines(&param_str(&node.params, "headers"));
    let body = param_str(&node.params, "body").into_bytes();
    let vars = param_str(&node.params, "vars");
    for line in vars.lines() {
        let Some((name, value)) = line.split_once('=') else {
            continue;
        };
        let value = ctx.expand(value.trim());
        ctx.set(name, value);
    }
    let status = param_u64(&node.params, "statusCode", 200) as u16;
    match direction {
        Direction::Response => HookMessage::response(status, headers, body, method, url),
        _ => HookMessage::request(method, url, headers, body),
    }
}

fn parse_header_lines(text: &str) -> BTreeMap<String, String> {
    let mut headers = BTreeMap::new();
    for line in text.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if let Some((name, value)) = line.split_once(':') {
            let name = name.trim();
            if !name.is_empty() {
                headers.insert(name.to_string(), value.trim().to_string());
            }
        }
    }
    headers
}

fn execute_extract(
    node: &Node,
    message: &HookMessage,
    ctx: &mut ExecContext,
) -> Result<bool, String> {
    let save_as = param_str(&node.params, "saveAs");
    if save_as.trim().is_empty() {
        return Err("提取节点缺少 saveAs".to_string());
    }
    let source = param_str(&node.params, "source");
    let selector = ctx.expand(&param_str(&node.params, "selector"));
    let mut value = match source.as_str() {
        "header" => super::ports::lookup_header(&message.headers, &selector)
            .ok_or_else(|| format!("请求头 {selector} 不存在"))?,
        "json" => {
            let json = std::str::from_utf8(&message.body)
                .map_err(|_| "body 不是合法 UTF-8".to_string())?;
            crate::session::json_path::get_value(json, &selector)
                .ok_or_else(|| format!("JSON 路径 {selector} 未命中"))?
        }
        "form" => {
            let spec = TargetSpec {
                location: TargetLocation::FormField,
                selector: selector.clone(),
            };
            read_target(message, &spec)?
        }
        "query" => {
            let spec = TargetSpec {
                location: TargetLocation::UrlQuery,
                selector: selector.clone(),
            };
            read_target(message, &spec)?
        }
        "body" => String::from_utf8(message.body.clone())
            .map_err(|_| "body 不是合法 UTF-8".to_string())?,
        "" => return Err("提取节点缺少 source".to_string()),
        other => return Err(format!("未知提取来源: {other}")),
    };
    let pattern = param_str(&node.params, "regex");
    if !pattern.trim().is_empty() {
        let regex = regex::Regex::new(&pattern).map_err(|error| format!("正则无效: {error}"))?;
        let captures = regex
            .captures(&value)
            .ok_or_else(|| format!("正则未命中: {pattern}"))?;
        value = captures
            .get(1)
            .or_else(|| captures.get(0))
            .map(|matched| matched.as_str().to_string())
            .unwrap_or_default();
    }
    ctx.set(&save_as, value);
    Ok(false)
}

fn execute_codec(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<bool, String> {
    let codec = CodecKind::parse(&param_str(&node.params, "codec"))?;
    let spec = codec_target(node, ctx)?;
    let input = if spec.location == TargetLocation::Body {
        message.body.clone()
    } else {
        read_target(message, &spec)?.into_bytes()
    };
    let result = match node.kind {
        NodeKind::Decode => builtin::decode(codec, &input)?,
        _ => builtin::encode(codec, &input)?,
    };
    write_transformed(message, &spec, &result)
}

fn execute_crypto(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<bool, String> {
    let algorithm = ctx.expand(&param_str(&node.params, "algorithm"));
    let spec = codec_target(node, ctx)?;
    let input_encoding = DataEncoding::parse(&param_str(&node.params, "inputEncoding"));
    let output_encoding = match node.kind {
        // 解密默认 base64 入 / UTF-8 出；加密默认 UTF-8 入 / base64 出。
        NodeKind::Decrypt => {
            let parsed = DataEncoding::parse(&param_str(&node.params, "outputEncoding"));
            if node.params.contains_key("outputEncoding") {
                parsed
            } else {
                DataEncoding::Raw
            }
        }
        _ => {
            if node.params.contains_key("outputEncoding") {
                DataEncoding::parse(&param_str(&node.params, "outputEncoding"))
            } else {
                DataEncoding::Base64
            }
        }
    };
    let input_encoding = if node.params.contains_key("inputEncoding") {
        input_encoding
    } else if node.kind == NodeKind::Decrypt {
        DataEncoding::Base64
    } else {
        DataEncoding::Raw
    };
    let input = if spec.location == TargetLocation::Body && input_encoding == DataEncoding::Raw {
        message.body.clone()
    } else {
        let text = read_target(message, &spec)?;
        input_encoding.decode(&text)?
    };
    let output = run_cipher(node, &algorithm, &input, ctx)?;
    if spec.location == TargetLocation::Body && output_encoding == DataEncoding::Raw {
        message.body = output;
        return Ok(true);
    }
    let rendered = output_encoding.encode(&output)?;
    write_target(message, &spec, &rendered)?;
    Ok(true)
}

fn run_cipher(
    node: &Node,
    algorithm: &str,
    input: &[u8],
    ctx: &ExecContext,
) -> Result<Vec<u8>, String> {
    let key_encoding = KeyEncoding::parse(&param_str(&node.params, "keyEncoding"));
    let key_text = ctx.expand(&param_str(&node.params, "key"));
    if key_text.trim().is_empty() {
        return Err("缺少 key 参数".to_string());
    }
    let decrypting = node.kind == NodeKind::Decrypt;
    if let Some(algorithm) = SymAlgorithm::parse(algorithm) {
        let key = key_encoding.decode(&key_text)?;
        let iv = if algorithm.iv_len().is_some() {
            let iv_text = ctx.expand(&param_str(&node.params, "iv"));
            KeyEncoding::parse(&param_str(&node.params, "ivEncoding")).decode(&iv_text)?
        } else {
            Vec::new()
        };
        return if decrypting {
            crypto_sym::sym_decrypt(algorithm, &key, &iv, input)
        } else {
            crypto_sym::sym_encrypt(algorithm, &key, &iv, input)
        };
    }
    if let Some(padding) = RsaPadding::parse(algorithm) {
        return if decrypting {
            let key = crypto_asym::rsa_private_key(&key_text, key_encoding)?;
            crypto_asym::rsa_decrypt(padding, &key, input)
        } else {
            let key = crypto_asym::rsa_public_key(&key_text, key_encoding)?;
            crypto_asym::rsa_encrypt(padding, &key, input)
        };
    }
    if algorithm == "sm2" {
        let order = Sm2CipherOrder::parse(&param_str(&node.params, "cipherOrder"));
        return if decrypting {
            crypto_asym::sm2_decrypt(&key_text, key_encoding, order, input)
        } else {
            crypto_asym::sm2_encrypt(&key_text, key_encoding, order, input)
        };
    }
    Err(format!("未知加解密算法: {algorithm}"))
}

fn execute_hash(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<bool, String> {
    let algorithm = HashKind::parse(&param_str(&node.params, "hash"))?;
    let spec = codec_target(node, ctx)?;
    let digest = if spec.location == TargetLocation::Body {
        builtin::hash(algorithm, &message.body)
    } else {
        builtin::hash(algorithm, read_target(message, &spec)?.as_bytes())
    };
    let rendered = if param_str(&node.params, "outputEncoding") == "base64" {
        use base64::Engine;
        base64::engine::general_purpose::STANDARD.encode(&digest)
    } else {
        builtin::hex_encode(&digest)
    };
    let save_as = param_str(&node.params, "saveAs");
    if !save_as.trim().is_empty() {
        ctx.set(&save_as, rendered);
        return Ok(false);
    }
    write_target(message, &spec, &rendered)?;
    Ok(true)
}

fn codec_target(node: &Node, ctx: &ExecContext) -> Result<TargetSpec, String> {
    let mut spec = TargetSpec::from_params(&node.params)?;
    spec.selector = ctx.expand(&spec.selector);
    Ok(spec)
}

/// 编解码结果写回：整体 body 允许任意字节，其余定位必须 UTF-8。
fn write_transformed(
    message: &mut HookMessage,
    spec: &TargetSpec,
    result: &[u8],
) -> Result<bool, String> {
    if spec.location == TargetLocation::Body {
        message.body = result.to_vec();
        return Ok(true);
    }
    let text = String::from_utf8(result.to_vec())
        .map_err(|_| "结果不是合法 UTF-8，无法写入字段级定位".to_string())?;
    write_target(message, spec, &text)?;
    Ok(true)
}

//! 绑定重放：解析 `request_data.manualPipeline` 绑定，并以运行时保存配置
//! 严格运行绑定的手动加密图（fail-closed：任何异常都在发网前中止）。
//! 错误文案只含图名/节点名/原因，不拼接请求明文或敏感头。

use std::collections::{BTreeMap, HashMap};

use serde_json::Value;

use crate::pipeline::{Direction, HookMessage, PipelineService};

const MAX_GRAPH_ID_LEN: usize = 256;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ManualBinding {
    pub encrypt_graph_id: String,
    pub encrypt_graph_name: Option<String>,
    pub decrypt_graph_id: Option<String>,
    pub decrypt_graph_name: Option<String>,
    pub source_request_id: Option<String>,
}

/// `manualPipeline` / `manual_pipeline` 的解析结论；存在但非法也视为“携带绑定”。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum BindingState {
    Absent,
    Invalid(String),
    Valid(ManualBinding),
}

impl BindingState {
    pub fn is_present(&self) -> bool {
        !matches!(self, Self::Absent)
    }
}

/// 请求数据是否携带绑定字段（任一键存在即视为带绑定，即使结构非法）。
pub fn has_binding(request_data: &Value) -> bool {
    request_data.get("manualPipeline").is_some() || request_data.get("manual_pipeline").is_some()
}

fn opt_string(object: &serde_json::Map<String, Value>, camel: &str, snake: &str) -> Option<String> {
    let value = object.get(camel).or_else(|| object.get(snake))?;
    let text = value.as_str()?.trim();
    (!text.is_empty()).then(|| text.to_string())
}

/// 解析绑定（camelCase 优先；只白名单读取已知字段，未知字段忽略）。
pub fn parse_binding(request_data: &Value) -> BindingState {
    let Some(value) = request_data
        .get("manualPipeline")
        .or_else(|| request_data.get("manual_pipeline"))
    else {
        return BindingState::Absent;
    };
    let Some(object) = value.as_object() else {
        return BindingState::Invalid("manualPipeline 必须是对象".to_string());
    };
    let id_value = object
        .get("encryptGraphId")
        .or_else(|| object.get("encrypt_graph_id"));
    let Some(id_value) = id_value else {
        return BindingState::Invalid("缺少 encryptGraphId".to_string());
    };
    let Some(id_text) = id_value.as_str() else {
        return BindingState::Invalid("encryptGraphId 必须是字符串".to_string());
    };
    let encrypt_graph_id = id_text.trim().to_string();
    if encrypt_graph_id.is_empty() {
        return BindingState::Invalid("encryptGraphId 不能为空".to_string());
    }
    if encrypt_graph_id.chars().count() > MAX_GRAPH_ID_LEN {
        return BindingState::Invalid("encryptGraphId 过长".to_string());
    }
    let source_request_id = object
        .get("sourceRequestId")
        .or_else(|| object.get("source_request_id"))
        .and_then(|value| match value {
            Value::Number(number) => Some(number.to_string()),
            Value::String(text) if !text.trim().is_empty() => Some(text.trim().to_string()),
            _ => None,
        });
    BindingState::Valid(ManualBinding {
        encrypt_graph_id,
        encrypt_graph_name: opt_string(object, "encryptGraphName", "encrypt_graph_name"),
        decrypt_graph_id: opt_string(object, "decryptGraphId", "decrypt_graph_id"),
        decrypt_graph_name: opt_string(object, "decryptGraphName", "decrypt_graph_name"),
        source_request_id,
    })
}

/// 绑定加密图改写后的 URL 必须可解析，否则严格阻止发送（fail-closed）。
fn validate_bound_url(raw: &str) -> Result<(), String> {
    reqwest::Url::parse(raw)
        .map(|_| ())
        .map_err(|error| format!("改写后的 URL 无效，已阻止发送: {error}"))
}

/// 以保存配置快照严格运行绑定加密图（要求 `manual && enabled && 方向含 request`、
/// 全部节点成功且确有改动）；成功返回处理后的 (url, headers, body)。
pub async fn apply_manual_binding(
    pipeline: &PipelineService,
    binding: &ManualBinding,
    method: &str,
    url: &str,
    headers: &HashMap<String, String>,
    body: &[u8],
) -> Result<(String, HashMap<String, String>, Vec<u8>), String> {
    let config = pipeline.config();
    let graph_label = config
        .graphs
        .iter()
        .find(|graph| graph.id == binding.encrypt_graph_id)
        .map(|graph| graph.name.clone())
        .or_else(|| binding.encrypt_graph_name.clone())
        .unwrap_or_else(|| binding.encrypt_graph_id.clone());
    if !config
        .graphs
        .iter()
        .any(|graph| graph.id == binding.encrypt_graph_id)
    {
        return Err(format!("绑定加密流水线图「{graph_label}」不存在或已被删除"));
    }
    let message_headers: BTreeMap<String, String> = headers
        .iter()
        .map(|(name, value)| (name.clone(), value.clone()))
        .collect();
    let mut message = HookMessage::request(method, url, message_headers, body.to_vec());
    let original_url = message.url.clone();
    let original_headers = message.headers.clone();
    let original_body = message.body.clone();
    let outcome = pipeline
        .run_manual_graph(
            &config,
            &binding.encrypt_graph_id,
            Direction::Request,
            &mut message,
        )
        .await?;
    if let Some(failed) = outcome.result.outcomes.iter().find(|item| !item.ok) {
        let reason = failed
            .error
            .clone()
            .unwrap_or_else(|| "节点执行失败".to_string());
        return Err(format!(
            "绑定加密图「{}」节点「{}」执行失败: {reason}",
            outcome.graph_name, failed.node_name
        ));
    }
    let unchanged = message.url == original_url
        && message.headers == original_headers
        && message.body == original_body;
    if !outcome.result.applied || unchanged {
        return Err(format!(
            "绑定加密图「{}」未修改报文（no-op），已阻止发送",
            outcome.graph_name
        ));
    }
    validate_bound_url(&message.url)
        .map_err(|reason| format!("绑定加密图「{}」{reason}", outcome.graph_name))?;
    Ok((
        message.url,
        message.headers.into_iter().collect(),
        message.body,
    ))
}

#[cfg(test)]
#[path = "manual_binding_tests.rs"]
mod tests;

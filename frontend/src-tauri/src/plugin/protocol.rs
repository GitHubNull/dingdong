use std::collections::BTreeMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::{Deserialize, Serialize};

use super::model::{Annotation, ChainInfo, RequestHook, RequestMod, ResponseHook, ResponseMod};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum WireHook {
    #[default]
    PreSend,
    PostReceive,
    DecodeRequest,
    DecodeResponse,
    EncodeRequest,
    AnnotateRequest,
    AnnotateResponse,
    Load,
    Unload,
    ConfigPush,
    Action,
}

impl WireHook {
    pub fn as_str(self) -> &'static str {
        match self {
            WireHook::PreSend => "preSend",
            WireHook::PostReceive => "postReceive",
            WireHook::DecodeRequest => "decodeRequest",
            WireHook::DecodeResponse => "decodeResponse",
            WireHook::EncodeRequest => "encodeRequest",
            WireHook::AnnotateRequest => "annotateRequest",
            WireHook::AnnotateResponse => "annotateResponse",
            WireHook::Load => "load",
            WireHook::Unload => "unload",
            WireHook::ConfigPush => "config",
            WireHook::Action => "action",
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WireRequest {
    pub method: String,
    pub url: String,
    pub headers: BTreeMap<String, String>,
    pub body_base64: String,
    pub content_type: String,
}

impl WireRequest {
    pub fn from_hook(request: &RequestHook) -> Self {
        Self {
            method: request.method.clone(),
            url: request.url.clone(),
            headers: request.headers.clone(),
            body_base64: STANDARD.encode(&request.body),
            content_type: request.content_type.clone(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WireResponse {
    pub status_code: u16,
    pub headers: BTreeMap<String, String>,
    pub body_base64: String,
    pub content_type: String,
}

impl WireResponse {
    pub fn from_hook(response: &ResponseHook) -> Self {
        Self {
            status_code: response.status_code,
            headers: response.headers.clone(),
            body_base64: STANDARD.encode(&response.body),
            content_type: response.content_type.clone(),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(tag = "type", rename = "hello")]
pub struct HelloFrame {
    pub protocol: &'static str,
}

#[derive(Debug, Clone, Default)]
pub struct Invoke {
    pub hook: WireHook,
    pub chain: Option<ChainInfo>,
    pub request: Option<WireRequest>,
    pub response: Option<WireResponse>,
    pub scope: Option<&'static str>,
    pub action: Option<String>,
    pub payload: Option<serde_json::Value>,
    pub config: Option<serde_json::Value>,
}

impl Invoke {
    pub fn empty(hook: WireHook) -> Self {
        Self {
            hook,
            ..Self::default()
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(tag = "type", rename = "invoke", rename_all = "camelCase")]
pub struct InvokeFrame {
    pub id: u64,
    pub hook: &'static str,
    pub chain: ChainInfo,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub request: Option<WireRequest>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub response: Option<WireResponse>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scope: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub action: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub payload: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub config: Option<serde_json::Value>,
}

impl InvokeFrame {
    pub fn from_invoke(id: u64, invoke: Invoke) -> Self {
        Self {
            id,
            hook: invoke.hook.as_str(),
            chain: invoke.chain.unwrap_or_else(|| ChainInfo {
                own: super::model::PluginRef::builtin_next(),
                prev: super::model::PluginRef::builtin_prev(),
                next: super::model::PluginRef::builtin_next(),
            }),
            request: invoke.request,
            response: invoke.response,
            scope: invoke.scope,
            action: invoke.action,
            payload: invoke.payload,
            config: invoke.config,
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type")]
pub enum PluginFrame {
    #[serde(rename = "ready")]
    Ready {
        protocol: String,
        #[serde(default)]
        hooks: Vec<String>,
    },
    #[serde(rename = "result")]
    Result(Box<ResultFrame>),
    #[serde(rename = "log")]
    Log {
        #[serde(default = "default_log_level")]
        level: String,
        message: String,
    },
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultFrame {
    pub id: u64,
    #[serde(default)]
    pub request_mod: Option<WireRequestMod>,
    #[serde(default)]
    pub response_mod: Option<WireResponseMod>,
    #[serde(default)]
    pub annotation: Option<WireAnnotation>,
    #[serde(default)]
    pub value: Option<serde_json::Value>,
    #[serde(default)]
    pub error: Option<String>,
}

fn default_log_level() -> String {
    "info".to_string()
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WireRequestMod {
    pub method: Option<String>,
    pub url: Option<String>,
    pub headers: Option<BTreeMap<String, String>>,
    pub body_base64: Option<String>,
    pub content_type: Option<String>,
}

impl WireRequestMod {
    pub fn into_mod(self) -> Result<RequestMod, String> {
        Ok(RequestMod {
            method: self.method,
            url: self.url,
            headers: self.headers,
            body: decode_body(self.body_base64)?,
            content_type: self.content_type,
        })
    }
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WireResponseMod {
    pub status_code: Option<u16>,
    pub headers: Option<BTreeMap<String, String>>,
    pub body_base64: Option<String>,
    pub content_type: Option<String>,
}

impl WireResponseMod {
    pub fn into_mod(self) -> Result<ResponseMod, String> {
        Ok(ResponseMod {
            status_code: self.status_code,
            headers: self.headers,
            body: decode_body(self.body_base64)?,
            content_type: self.content_type,
        })
    }
}

#[derive(Debug, Default, Deserialize)]
pub struct WireAnnotation {
    pub color: Option<String>,
    pub note: Option<String>,
}

impl WireAnnotation {
    pub fn into_annotation(self) -> Annotation {
        Annotation {
            color: self.color.filter(|value| !value.is_empty()),
            note: self.note.filter(|value| !value.is_empty()),
        }
    }
}

fn decode_body(body_base64: Option<String>) -> Result<Option<Vec<u8>>, String> {
    body_base64
        .map(|value| {
            STANDARD
                .decode(value.as_bytes())
                .map_err(|error| format!("invalid bodyBase64: {error}"))
        })
        .transpose()
}

#[derive(Debug)]
pub enum HookOutcome {
    Request(RequestMod),
    Response(ResponseMod),
    Annotation(Annotation),
    Action(serde_json::Value),
    Empty,
}

pub fn outcome_for(
    hook: WireHook,
    id: u64,
    request_mod: Option<WireRequestMod>,
    response_mod: Option<WireResponseMod>,
    annotation: Option<WireAnnotation>,
    value: Option<serde_json::Value>,
    error: Option<String>,
) -> Result<HookOutcome, String> {
    let content_fields = request_mod.is_some() as u8
        + response_mod.is_some() as u8
        + annotation.is_some() as u8
        + value.is_some() as u8;
    if content_fields > 1 {
        return Err(format!("result {id} carries more than one content field"));
    }
    if let Some(error) = error {
        if content_fields > 0 {
            return Err(format!("result {id} carries both error and content"));
        }
        return Err(error);
    }
    match hook {
        WireHook::PreSend | WireHook::DecodeRequest | WireHook::EncodeRequest => {
            if response_mod.is_some() || annotation.is_some() || value.is_some() {
                return Err(format!(
                    "result {id} has wrong content for hook {}",
                    hook.as_str()
                ));
            }
            Ok(HookOutcome::Request(
                request_mod.unwrap_or_default().into_mod()?,
            ))
        }
        WireHook::PostReceive | WireHook::DecodeResponse => {
            if request_mod.is_some() || annotation.is_some() || value.is_some() {
                return Err(format!(
                    "result {id} has wrong content for hook {}",
                    hook.as_str()
                ));
            }
            Ok(HookOutcome::Response(
                response_mod.unwrap_or_default().into_mod()?,
            ))
        }
        WireHook::AnnotateRequest | WireHook::AnnotateResponse => {
            if request_mod.is_some() || response_mod.is_some() || value.is_some() {
                return Err(format!(
                    "result {id} has wrong content for hook {}",
                    hook.as_str()
                ));
            }
            Ok(HookOutcome::Annotation(
                annotation.unwrap_or_default().into_annotation(),
            ))
        }
        WireHook::Action => {
            if request_mod.is_some() || response_mod.is_some() || annotation.is_some() {
                return Err(format!(
                    "result {id} has wrong content for hook {}",
                    hook.as_str()
                ));
            }
            Ok(HookOutcome::Action(
                value.unwrap_or(serde_json::Value::Null),
            ))
        }
        WireHook::Load | WireHook::Unload | WireHook::ConfigPush => {
            if content_fields > 0 {
                return Err(format!(
                    "result {id} has wrong content for hook {}",
                    hook.as_str()
                ));
            }
            Ok(HookOutcome::Empty)
        }
    }
}

use std::collections::BTreeMap;

use serde::{Deserialize, Deserializer, Serialize, Serializer};

pub const MIN_PRIORITY: u32 = 1;
pub const MAX_PRIORITY: u32 = 999_999;
pub const BUILTIN_PREV_PRIORITY: u32 = 0;
pub const BUILTIN_NEXT_PRIORITY: u32 = 1_000_000;
pub const BUILTIN_PLUGIN_NAME: &str = "dingdong";
pub const DEFAULT_PRIORITY: u32 = 500;
pub const DEFAULT_TIMEOUT_MS: u64 = 200;
pub const MIN_TIMEOUT_MS: u64 = 50;
pub const MAX_TIMEOUT_MS: u64 = 5000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum HookKind {
    PreSend,
    PostReceive,
    Decode,
    Encode,
    Annotate,
    Lifecycle,
    Passive,
}

impl HookKind {
    pub fn as_str(self) -> &'static str {
        match self {
            HookKind::PreSend => "preSend",
            HookKind::PostReceive => "postReceive",
            HookKind::Decode => "decode",
            HookKind::Encode => "encode",
            HookKind::Annotate => "annotate",
            HookKind::Lifecycle => "lifecycle",
            HookKind::Passive => "passive",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        Some(match value {
            "preSend" => HookKind::PreSend,
            "postReceive" => HookKind::PostReceive,
            "decode" => HookKind::Decode,
            "encode" => HookKind::Encode,
            "annotate" => HookKind::Annotate,
            "lifecycle" => HookKind::Lifecycle,
            "passive" => HookKind::Passive,
            _ => return None,
        })
    }
}

impl Serialize for HookKind {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(self.as_str())
    }
}

impl<'de> Deserialize<'de> for HookKind {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let value = String::deserialize(deserializer)?;
        HookKind::parse(&value)
            .ok_or_else(|| serde::de::Error::custom(format!("unknown hook {value}")))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum HookScope {
    Proxy,
    Replay,
}

impl HookScope {
    pub fn as_str(self) -> &'static str {
        match self {
            HookScope::Proxy => "proxy",
            HookScope::Replay => "replay",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        Some(match value {
            "proxy" => HookScope::Proxy,
            "replay" => HookScope::Replay,
            _ => return None,
        })
    }
}

impl Serialize for HookScope {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(self.as_str())
    }
}

impl<'de> Deserialize<'de> for HookScope {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let value = String::deserialize(deserializer)?;
        HookScope::parse(&value)
            .ok_or_else(|| serde::de::Error::custom(format!("unknown scope {value}")))
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginRef {
    pub name: String,
    pub version: String,
    pub priority: u32,
}

impl PluginRef {
    pub fn builtin_prev() -> Self {
        Self {
            name: BUILTIN_PLUGIN_NAME.to_string(),
            version: env!("CARGO_PKG_VERSION").to_string(),
            priority: BUILTIN_PREV_PRIORITY,
        }
    }

    pub fn builtin_next() -> Self {
        Self {
            name: BUILTIN_PLUGIN_NAME.to_string(),
            version: env!("CARGO_PKG_VERSION").to_string(),
            priority: BUILTIN_NEXT_PRIORITY,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChainInfo {
    #[serde(rename = "self")]
    pub own: PluginRef,
    pub prev: PluginRef,
    pub next: PluginRef,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PluginStatus {
    Stopped,
    Starting,
    Running,
    Error,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RequestHook {
    pub method: String,
    pub url: String,
    pub headers: BTreeMap<String, String>,
    pub body: Vec<u8>,
    pub content_type: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResponseHook {
    pub status_code: u16,
    pub headers: BTreeMap<String, String>,
    pub body: Vec<u8>,
    pub content_type: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct RequestMod {
    pub method: Option<String>,
    pub url: Option<String>,
    pub headers: Option<BTreeMap<String, String>>,
    pub body: Option<Vec<u8>>,
    pub content_type: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ResponseMod {
    pub status_code: Option<u16>,
    pub headers: Option<BTreeMap<String, String>>,
    pub body: Option<Vec<u8>>,
    pub content_type: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Annotation {
    pub color: Option<String>,
    pub note: Option<String>,
}

impl Annotation {
    pub fn is_empty(&self) -> bool {
        self.color.is_none() && self.note.is_none()
    }

    pub fn merge_from(&mut self, other: Annotation) {
        if other.color.is_some() {
            self.color = other.color;
        }
        if other.note.is_some() {
            self.note = other.note;
        }
    }
}

#[allow(dead_code)]
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Finding {
    pub severity: String,
    pub title: String,
    pub detail: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginLogEntry {
    pub seq: u64,
    pub ts: String,
    pub stream: String,
    pub level: String,
    pub message: String,
}

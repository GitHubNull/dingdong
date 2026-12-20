//! 取值与写入环境：新节点的 `{{var}}` 展开（帧变量 > 上下文变量 > 内置变量）、
//! Property 属性读取与 Ref 写入/删除引用。

use std::collections::BTreeMap;

use serde_json::{Map, Value};

use super::context::{expand_template, ExecContext};
use super::locate::{delete_target, read_target, write_target, TargetLocation, TargetSpec};
use super::model::param_str;
use super::ports::HookMessage;

/// 求值环境：帧变量（序列帧注入 seq.index/count 等）覆盖上下文变量，再到内置变量。
pub struct EvalEnv<'a> {
    pub message: &'a HookMessage,
    pub ctx: &'a ExecContext,
    pub frame_vars: Option<&'a BTreeMap<String, String>>,
}

impl<'a> EvalEnv<'a> {
    pub fn main(message: &'a HookMessage, ctx: &'a ExecContext) -> Self {
        Self {
            message,
            ctx,
            frame_vars: None,
        }
    }

    pub fn expand(&self, template: &str) -> String {
        expand_template(template, |name| self.lookup(name))
    }

    pub fn lookup(&self, name: &str) -> Option<String> {
        if let Some(vars) = self.frame_vars {
            if let Some(value) = vars.get(name) {
                return Some(value.clone());
            }
        }
        if let Some(value) = self.ctx.get(name) {
            return Some(value.to_string());
        }
        match name {
            "body" => Some(String::from_utf8_lossy(&self.message.body).into_owned()),
            "method" => Some(self.message.method.clone()),
            "url" => Some(self.message.url.clone()),
            "statusCode" => Some(self.message.status_code.to_string()),
            "direction" => Some(format!("{:?}", self.message.direction).to_lowercase()),
            "contentType" => Some(self.message.content_type.clone()),
            _ => None,
        }
    }
}

/// 属性读取来源。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PropertySource {
    Payload,
    JsonPointer,
    FormField,
    Header,
    UrlQuery,
    Var,
    Meta,
}

#[derive(Debug, Clone)]
pub struct Property {
    pub source: PropertySource,
    pub selector: String,
}

impl Property {
    /// 从节点参数 `property` 解析；缺省为整体 body。
    pub fn from_params(params: &Map<String, Value>) -> Self {
        let property = params
            .get("property")
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        let source = match param_str(&property, "source").as_str() {
            "jsonPointer" | "json" => PropertySource::JsonPointer,
            "formField" | "form" => PropertySource::FormField,
            "header" => PropertySource::Header,
            "urlQuery" | "query" => PropertySource::UrlQuery,
            "var" => PropertySource::Var,
            "meta" => PropertySource::Meta,
            _ => PropertySource::Payload,
        };
        Self {
            source,
            selector: param_str(&property, "selector"),
        }
    }

    /// 读取属性；读失败返回空串（不报错，供条件判定容忍缺失）。
    pub fn read(&self, env: &EvalEnv) -> String {
        let selector = env.expand(&self.selector);
        match self.source {
            PropertySource::Payload => String::from_utf8_lossy(&env.message.body).into_owned(),
            PropertySource::JsonPointer => std::str::from_utf8(&env.message.body)
                .ok()
                .and_then(|json| crate::session::json_path::get_value(json, &selector))
                .unwrap_or_default(),
            PropertySource::FormField => read_target(
                env.message,
                &TargetSpec {
                    location: TargetLocation::FormField,
                    selector,
                },
            )
            .unwrap_or_default(),
            PropertySource::Header => read_target(
                env.message,
                &TargetSpec {
                    location: TargetLocation::Header,
                    selector,
                },
            )
            .unwrap_or_default(),
            PropertySource::UrlQuery => read_target(
                env.message,
                &TargetSpec {
                    location: TargetLocation::UrlQuery,
                    selector,
                },
            )
            .unwrap_or_default(),
            PropertySource::Var => env
                .frame_vars
                .and_then(|vars| vars.get(&selector).cloned())
                .or_else(|| env.ctx.get(&selector).map(str::to_string))
                .unwrap_or_default(),
            PropertySource::Meta => env.lookup(&selector).unwrap_or_default(),
        }
    }
}

/// 写入引用：变量或报文位置。
#[derive(Debug, Clone)]
pub enum WriteRef {
    Var(String),
    Target(TargetSpec),
}

impl WriteRef {
    /// 从对象参数解析：`{"var": "name"}` 或 `{"location": ..., "selector": ...}`。
    pub fn from_value(value: Option<&Value>) -> Result<Option<Self>, String> {
        let Some(object) = value.and_then(Value::as_object) else {
            return Ok(None);
        };
        let var = param_str(object, "var");
        if !var.trim().is_empty() {
            return Ok(Some(Self::Var(var)));
        }
        let location = param_str(object, "location");
        if location.is_empty() {
            return Ok(None);
        }
        let mut wrapper = Map::new();
        wrapper.insert("target".to_string(), Value::Object(object.clone()));
        let spec = TargetSpec::from_params(&wrapper)?;
        Ok(Some(Self::Target(spec)))
    }

    pub fn from_params(params: &Map<String, Value>, key: &str) -> Result<Option<Self>, String> {
        Self::from_value(params.get(key))
    }

    /// 以当前环境展开 selector，生成可直接写入的具体引用。
    pub fn resolved(&self, env: &EvalEnv) -> Self {
        match self {
            Self::Var(name) => Self::Var(name.clone()),
            Self::Target(spec) => Self::Target(TargetSpec {
                location: spec.location,
                selector: env.expand(&spec.selector),
            }),
        }
    }

    /// 写入字符串值；返回是否改动了报文。
    pub fn write(&self, sink: &mut VarSink<'_, '_>, value: &str) -> Result<bool, String> {
        match self {
            Self::Var(name) => {
                sink.set(name, value);
                Ok(false)
            }
            Self::Target(spec) => {
                write_target(sink.message, spec, value)?;
                Ok(true)
            }
        }
    }

    /// 写入类型化 JSON 值：jsonPointer 走类型化写入，变量存紧凑 JSON 文本，其余写文本。
    pub fn write_json(&self, sink: &mut VarSink<'_, '_>, value: &Value) -> Result<bool, String> {
        match self {
            Self::Target(spec) if spec.location == TargetLocation::JsonPointer => {
                let json = std::str::from_utf8(&sink.message.body)
                    .map_err(|_| "body 不是合法 UTF-8".to_string())?;
                let updated =
                    crate::session::json_path::set_json_value(json, &spec.selector, value)
                        .ok_or_else(|| format!("JSON 路径 {} 写入失败", spec.selector))?;
                sink.message.body = updated.into_bytes();
                Ok(true)
            }
            Self::Var(name) => {
                let text = json_text(value)?;
                sink.set(name, &text);
                Ok(false)
            }
            Self::Target(_) => {
                let text = json_text(value)?;
                self.write(sink, &text)
            }
        }
    }

    /// 删除引用目标；返回是否改动了报文。
    pub fn delete(&self, sink: &mut VarSink<'_, '_>) -> Result<bool, String> {
        match self {
            Self::Var(name) => {
                sink.remove(name);
                Ok(false)
            }
            Self::Target(spec) => delete_target(sink.message, spec),
        }
    }
}

fn json_text(value: &Value) -> Result<String, String> {
    match value {
        Value::String(text) => Ok(text.clone()),
        other => serde_json::to_string(other).map_err(|error| format!("序列化值失败: {error}")),
    }
}

/// 变量写入目标：Main 写上下文，序列帧写帧变量。
pub struct VarSink<'a, 'b> {
    pub message: &'a mut HookMessage,
    pub ctx: &'b mut ExecContext,
    pub frame_vars: Option<&'a mut BTreeMap<String, String>>,
}

impl VarSink<'_, '_> {
    pub fn set(&mut self, name: &str, value: &str) {
        if name.trim().is_empty() {
            return;
        }
        match &mut self.frame_vars {
            Some(vars) => {
                vars.insert(name.to_string(), value.to_string());
            }
            None => self.ctx.set(name, value),
        }
    }

    pub fn remove(&mut self, name: &str) {
        match &mut self.frame_vars {
            Some(vars) => {
                vars.remove(name);
            }
            None => {
                self.ctx.remove(name);
            }
        }
    }
}

/// 构造帧级变量视图初值：快照上下文变量（split/trigger 注入 seq.* 前调用）。
pub fn snapshot_vars(ctx: &ExecContext) -> BTreeMap<String, String> {
    ctx.vars()
        .iter()
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect()
}

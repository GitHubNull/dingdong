use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use reqwest::{Client, Method, Url};
use serde_json::Value;

use crate::environment::EnvChannel;
use crate::plugin::{HookKind, HookScope, WireHook};
use crate::proxy::{request_hook, response_hook};
use crate::session::SessionChannel;
use crate::utils::http_decode::{decode_body, header_value};

use super::manual_binding::{self, BindingState};
use super::parse::{parse_headers, replay_body_bytes};
use super::pipeline_hooks;
use super::{ExecuteFailure, ExecutedExchange, ReplayService};

fn failure(
    message: String,
    started: Instant,
    method: &str,
    url: &str,
    headers: &HashMap<String, String>,
    body: &[u8],
) -> ExecuteFailure {
    ExecuteFailure {
        message,
        duration_ms: started.elapsed().as_millis() as i64,
        method: method.to_string(),
        url: url.to_string(),
        headers: headers.clone(),
        body: body.to_vec(),
        sensitive: false,
    }
}

#[path = "execute_send.rs"]
mod execute_send;

impl ReplayService {
    /// execute_with 的可注入 Client 变体：入侵器按攻击自建 Client 与重定向门，
    /// replay 路径使用服务内客户端（网络设置保存后重建）与网络类型门。
    pub(crate) async fn execute_with(
        &self,
        client: &Client,
        request_data: &Value,
        gate: Option<&crate::replay::redirect_gate::RedirectGate>,
    ) -> Result<ExecutedExchange, ExecuteFailure> {
        self.execute_with_channel(client, request_data, gate, SessionChannel::Repeater)
            .await
    }

    /// 带通道标识的执行内核：在构建 reqwest 请求前按判定链自动替换会话字段。
    /// 携带 `manualPipeline` 绑定时严格 fail-closed：仅 Repeater 通道、加密完成前任何失败标记敏感。
    pub(crate) async fn execute_with_channel(
        &self,
        client: &Client,
        request_data: &Value,
        gate: Option<&crate::replay::redirect_gate::RedirectGate>,
        channel: SessionChannel,
    ) -> Result<ExecutedExchange, ExecuteFailure> {
        let started = Instant::now();
        let binding_state = manual_binding::parse_binding(request_data);
        let binding_present = binding_state.is_present();
        let encrypted = AtomicBool::new(false);
        let fail = |message: String,
                    method: &str,
                    url: &str,
                    headers: &HashMap<String, String>,
                    body: &[u8]| {
            let mut result = failure(message, started, method, url, headers, body);
            result.sensitive = binding_present && !encrypted.load(Ordering::Relaxed);
            result
        };
        let method_text = request_data
            .get("method")
            .and_then(Value::as_str)
            .unwrap_or("GET");
        let url_text = request_data
            .get("url")
            .and_then(Value::as_str)
            .ok_or_else(|| {
                fail(
                    "replay request is missing url".to_string(),
                    method_text,
                    "",
                    &HashMap::new(),
                    &[],
                )
            })?;
        let binding = match binding_state {
            BindingState::Absent => None,
            BindingState::Invalid(reason) => {
                return Err(fail(
                    format!("手动流水线绑定无效: {reason}"),
                    method_text,
                    url_text,
                    &HashMap::new(),
                    &[],
                ));
            }
            BindingState::Valid(binding) => Some(binding),
        };
        if binding.is_some() && channel != SessionChannel::Repeater {
            return Err(fail(
                "手动流水线绑定加密仅支持重放通道，已阻止发送".to_string(),
                method_text,
                url_text,
                &HashMap::new(),
                &[],
            ));
        }
        let body_bytes = replay_body_bytes(request_data)
            .map_err(|error| fail(error, method_text, url_text, &HashMap::new(), &[]))?;
        let request_headers = parse_headers(request_data.get("headers"));

        let mut headers = HashMap::new();
        for (name, value) in &request_headers {
            if name.eq_ignore_ascii_case("host")
                || name.eq_ignore_ascii_case("content-length")
                || name.eq_ignore_ascii_case("transfer-encoding")
            {
                continue;
            }
            headers.insert(name.clone(), value.clone());
        }
        if !headers
            .keys()
            .any(|name| name.eq_ignore_ascii_case("user-agent"))
        {
            headers.insert(
                "User-Agent".to_string(),
                "Dingdong-Proxy-Replay/1.0".to_string(),
            );
        }

        let body_decoded = request_data
            .get("bodyDecoded")
            .or_else(|| request_data.get("body_decoded"))
            .and_then(Value::as_bool)
            .unwrap_or(false);
        if binding.is_some() && body_decoded {
            return Err(fail(
                "手动流水线绑定与 bodyDecoded 冲突：绑定加密要求明文请求体，已阻止发送".to_string(),
                method_text,
                url_text,
                &headers,
                &body_bytes,
            ));
        }
        let mut hook = request_hook(
            method_text,
            url_text,
            &headers,
            &body_bytes,
            header_value(&headers, "content-type"),
        );
        if body_decoded {
            if !self.plugins.has_hook(HookKind::Encode, None) {
                return Err(fail(
                    "重放正文是解码后的明文，但没有启用的 encode 插件可以加密回去".to_string(),
                    method_text,
                    url_text,
                    &headers,
                    &body_bytes,
                ));
            }
            let result = self
                .plugins
                .run_request_chain(HookKind::Encode, WireHook::EncodeRequest, None, hook, true)
                .await;
            if let Some(error) = result.errors.first() {
                return Err(fail(
                    format!("插件加密失败，重放已中止: {error}"),
                    method_text,
                    url_text,
                    &headers,
                    &body_bytes,
                ));
            }
            hook = result.value;
        }
        if self
            .plugins
            .has_hook(HookKind::PreSend, Some(HookScope::Replay))
        {
            hook = self
                .plugins
                .run_request_chain(
                    HookKind::PreSend,
                    WireHook::PreSend,
                    Some(HookScope::Replay),
                    hook,
                    true,
                )
                .await
                .value;
        }

        let env_channel = match channel {
            SessionChannel::Repeater => EnvChannel::Repeater,
            SessionChannel::Intruder => EnvChannel::Intruder,
            SessionChannel::Authz => EnvChannel::Authz,
            SessionChannel::Proxy => EnvChannel::History,
        };
        if let Some(mut substitution) = self.environment.prepare(env_channel) {
            let content_type = hook.content_type.clone();
            substitution.apply_url(&mut hook.url).await;
            substitution.apply_headers_btree(&mut hook.headers).await;
            substitution
                .apply_body(Some(&content_type), &mut hook.body)
                .await;
        }

        let hook_headers: HashMap<String, String> = hook
            .headers
            .iter()
            .map(|(name, value)| (name.clone(), value.clone()))
            .collect();
        let method = Method::from_bytes(hook.method.as_bytes()).map_err(|error| {
            fail(
                format!("invalid replay method: {error}"),
                &hook.method,
                &hook.url,
                &hook_headers,
                &hook.body,
            )
        })?;
        let mut url = Url::parse(&hook.url).map_err(|error| {
            fail(
                format!("invalid replay url: {error}"),
                &hook.method,
                &hook.url,
                &hook_headers,
                &hook.body,
            )
        })?;
        let mut headers: HashMap<String, String> = hook
            .headers
            .iter()
            .map(|(name, value)| (name.clone(), value.clone()))
            .collect();
        let mut body_bytes = hook.body.clone();
        let method_text = hook.method.clone();
        let mut url_text = hook.url.clone();

        let scope = self.scope.snapshot();
        let _ = self.session.apply_if_enabled(
            channel,
            &url_text,
            &scope,
            &mut headers,
            &mut body_bytes,
        );

        // 流水线「发送前」：无绑定时被动 fail-open；有绑定时严格按绑定加密图（跳过被动图）。
        let pipeline_next = if let Some(binding) = &binding {
            match manual_binding::apply_manual_binding(
                &self.pipeline,
                binding,
                &method_text,
                &url_text,
                &headers,
                &body_bytes,
            )
            .await
            {
                Ok(next) => Some(next),
                Err(error) => {
                    return Err(fail(error, &method_text, &url_text, &headers, &body_bytes));
                }
            }
        } else {
            pipeline_hooks::apply_pre_send(
                &self.pipeline,
                &method_text,
                &url_text,
                &headers,
                &body_bytes,
            )
            .await
        };
        if let Some((next_url, next_headers, next_body)) = pipeline_next {
            headers = next_headers;
            body_bytes = next_body;
            if next_url != url_text {
                match Url::parse(&next_url) {
                    Ok(parsed) => {
                        url = parsed;
                        url_text = next_url;
                    }
                    Err(error) if binding.is_some() => {
                        return Err(fail(
                            format!("绑定加密图改写后的 URL 无效，已阻止发送: {error}"),
                            &method_text,
                            &url_text,
                            &headers,
                            &body_bytes,
                        ));
                    }
                    Err(_) => {}
                }
            }
        }
        if binding.is_some() {
            encrypted.store(true, Ordering::Relaxed);
        }

        let auth_exchange = self
            .send_with_redirects(execute_send::SendParams {
                client,
                gate,
                method,
                url: url.clone(),
                headers: &headers,
                body: &body_bytes,
            })
            .await
            .map_err(|error| fail(error, &method_text, &url_text, &headers, &body_bytes))?;
        let duration_ms = started.elapsed().as_millis() as i64;

        let mut status_code = auth_exchange.status_code;
        let mut status_text = auth_exchange.status_text;
        let mut response_headers = auth_exchange.response_headers;
        let raw_body = auth_exchange.raw_body;
        let encoding = header_value(&response_headers, "content-encoding");
        let mut decoded = decode_body(&raw_body, &encoding);
        if self
            .plugins
            .has_hook(HookKind::PostReceive, Some(HookScope::Replay))
        {
            let input = response_hook(
                status_code as u16,
                &response_headers,
                &decoded,
                header_value(&response_headers, "content-type"),
            );
            let result = self
                .plugins
                .run_response_chain(
                    HookKind::PostReceive,
                    WireHook::PostReceive,
                    Some(HookScope::Replay),
                    hook,
                    input,
                    true,
                )
                .await;
            if result.changed {
                let value = result.value;
                status_code = i64::from(value.status_code);
                status_text = value.status_code.to_string();
                response_headers = value
                    .headers
                    .iter()
                    .map(|(name, value)| (name.clone(), value.clone()))
                    .collect();
                decoded = value.body;
            }
        }

        // 流水线展示链（响应方向：接收后 → 显示前）：展示体入库/展示，raw_body 保留线上原文。
        if let Some(view) = pipeline_hooks::apply_pre_display(
            &self.pipeline,
            status_code as u16,
            &response_headers,
            &decoded,
            &method_text,
            &url_text,
        )
        .await
        {
            decoded = view;
        }

        Ok(ExecutedExchange {
            method: method_text,
            url: url_text,
            host: url.host_str().unwrap_or_default().to_string(),
            path: url.path().to_string(),
            query: url.query().map(str::to_string),
            headers,
            body: body_bytes,
            status_code,
            status_text,
            response_headers,
            decoded_body: decoded,
            raw_body,
            duration_ms,
        })
    }
}

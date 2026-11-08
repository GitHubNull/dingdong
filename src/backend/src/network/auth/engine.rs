//! 认证引擎：401/407 挑战 → 按平台认证/上游代理规则计算凭据 → 重试（上限 3 轮）。
//! Digest 计数按（host|realm|nonce）递增；NTLM 走 Type1 → Type2 → Type3 两轮。
//! 401 无可用规则且开启「认证失败时提示凭据」时经 PromptHub 弹窗（会话级缓存）。

use std::collections::HashMap;
use std::future::Future;
use std::sync::{Arc, Mutex};

use tracing::warn;

use crate::network::runtime::NetworkRuntime;
use crate::network::settings::{PlatformAuthRule, PlatformAuthSettings, ProxyAuthType};
use crate::network::wildcard::HostPattern;

use super::digest::DigestCounters;
use super::model::{parse_challenges, AuthChallenge, AuthScheme};
use super::prompt::{CredentialPromptHub, CredentialReply};
use super::session::{choose_challenge, pick_matching_challenge, AuthSession, RuleCredentials};

const MAX_ROUNDS: usize = 3;

#[derive(Debug, Clone)]
pub struct AuthRequestInfo {
    pub host: String,
    pub method: String,
    pub uri: String,
    pub body: Vec<u8>,
}

#[derive(Debug, Clone, Default)]
pub struct ResponseInfo {
    pub status: u16,
    /// 原始响应头（名称大小写不敏感匹配）。
    pub headers: Vec<(String, String)>,
    /// 响应正文（认证重试场景由调用方填充）。
    pub body: Vec<u8>,
}

impl ResponseInfo {
    pub fn header_values(&self, name: &str) -> Vec<&str> {
        self.headers
            .iter()
            .filter(|(key, _)| key.eq_ignore_ascii_case(name))
            .map(|(_, value)| value.as_str())
            .collect()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AuthScope {
    Origin,
    Proxy,
}

/// 一次认证重试所需的上下文（运行时快照、目标与请求要素）。
pub struct AuthContext<'a> {
    pub runtime: &'a NetworkRuntime,
    pub port: u16,
    pub scope: AuthScope,
    pub request: &'a AuthRequestInfo,
}

pub struct AuthEngine {
    digest_counters: DigestCounters,
    prompts: Arc<CredentialPromptHub>,
    prompt_cache: Mutex<HashMap<String, CredentialReply>>,
}

impl AuthEngine {
    pub fn new(prompts: Arc<CredentialPromptHub>) -> Self {
        Self {
            digest_counters: DigestCounters::default(),
            prompts,
            prompt_cache: Mutex::new(HashMap::new()),
        }
    }

    /// 前端应答凭据弹窗（respond_network_credentials 命令落点）。
    pub fn respond_credentials(
        &self,
        challenge_id: &str,
        reply: Option<CredentialReply>,
    ) -> Result<(), String> {
        self.prompts.respond(challenge_id, reply)
    }

    fn cached_prompt(&self, host: &str) -> Option<CredentialReply> {
        self.prompt_cache
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .get(host)
            .cloned()
    }

    fn remember_prompt(&self, host: &str, reply: CredentialReply) {
        self.prompt_cache
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .insert(host.to_string(), reply);
    }

    /// 401/407 重试主循环；`send` 用给定认证头值重发请求并返回响应。
    pub async fn authorize<F, Fut>(
        &self,
        context: &AuthContext<'_>,
        initial: ResponseInfo,
        send: F,
    ) -> ResponseInfo
    where
        F: Fn(Option<String>) -> Fut,
        Fut: Future<Output = Result<ResponseInfo, String>>,
    {
        let (expected, header_name) = match context.scope {
            AuthScope::Origin => (401u16, "www-authenticate"),
            AuthScope::Proxy => (407u16, "proxy-authenticate"),
        };
        let mut response = initial;
        if response.status != expected {
            return response;
        }
        let mut rounds = 0;
        let credentials = match context.scope {
            AuthScope::Origin => self.resolve_origin_credentials(
                context.runtime,
                &context.request.host,
                context.port,
            ),
            AuthScope::Proxy => {
                resolve_proxy_credentials(context.runtime, &context.request.host, context.port)
            }
        };
        if let Some(credentials) = credentials {
            let passed = self
                .authenticate_with(credentials, &mut response, context, &send, &mut rounds)
                .await;
            if passed || response.status != expected {
                return response;
            }
        }
        if context.scope == AuthScope::Origin
            && response.status == expected
            && context.runtime.settings.connections.platform_auth.enabled
            && context
                .runtime
                .settings
                .connections
                .platform_auth
                .prompt_on_failure
        {
            let realm = response
                .header_values(header_name)
                .first()
                .map(|value| value.to_string())
                .unwrap_or_default();
            if let Some(reply) = self
                .prompts
                .prompt(
                    &context.request.host,
                    "basic",
                    &realm,
                    response.status,
                    "origin",
                )
                .await
            {
                self.remember_prompt(&context.request.host, reply.clone());
                let _ = self
                    .authenticate_with(
                        RuleCredentials::from_prompt(&reply),
                        &mut response,
                        context,
                        &send,
                        &mut rounds,
                    )
                    .await;
            }
        }
        response
    }

    /// 用一组凭据完成（可能多轮的）认证；返回是否已通过。
    async fn authenticate_with<F, Fut>(
        &self,
        credentials: RuleCredentials,
        response: &mut ResponseInfo,
        context: &AuthContext<'_>,
        send: &F,
        rounds: &mut usize,
    ) -> bool
    where
        F: Fn(Option<String>) -> Fut,
        Fut: Future<Output = Result<ResponseInfo, String>>,
    {
        let (expected, header_name) = match context.scope {
            AuthScope::Origin => (401u16, "www-authenticate"),
            AuthScope::Proxy => (407u16, "proxy-authenticate"),
        };
        let challenges = parse_challenges(response.header_values(header_name));
        let Some(challenge) = pick_matching_challenge(&credentials, &challenges) else {
            return false;
        };
        let mut session = AuthSession::new(credentials, challenge);
        loop {
            if *rounds >= MAX_ROUNDS {
                warn!("authentication retry limit reached");
                return false;
            }
            let header = match session.next_header(
                &self.digest_counters,
                &context.request.host,
                context.request,
            ) {
                Ok(Some(header)) => header,
                Ok(None) => return false,
                Err(error) => {
                    warn!(%error, "failed to compute authentication header");
                    return false;
                }
            };
            *rounds += 1;
            *response = match send(Some(header)).await {
                Ok(next) => next,
                Err(error) => {
                    warn!(%error, "authentication retry request failed");
                    return false;
                }
            };
            if response.status != expected {
                return true;
            }
            let challenges = parse_challenges(response.header_values(header_name));
            match choose_challenge(&challenges, &session.scheme_ref()) {
                Some(challenge) => {
                    if session.is_done() {
                        session = AuthSession::new(session.credentials_ref().clone(), challenge);
                    } else {
                        session.record_challenge(challenge);
                    }
                }
                None => return false,
            }
        }
    }

    fn resolve_origin_credentials(
        &self,
        runtime: &NetworkRuntime,
        host: &str,
        port: u16,
    ) -> Option<RuleCredentials> {
        let auth = &runtime.settings.connections.platform_auth;
        if !auth.enabled {
            return None;
        }
        if let Some(rule) = matching_platform_rule(auth, host, port) {
            return Some(RuleCredentials::from_platform(rule));
        }
        self.cached_prompt(host)
            .map(|reply| RuleCredentials::from_prompt(&reply))
    }
}

fn matching_platform_rule<'a>(
    auth: &'a PlatformAuthSettings,
    host: &str,
    port: u16,
) -> Option<&'a PlatformAuthRule> {
    auth.rules.iter().filter(|rule| rule.enabled).find(|rule| {
        HostPattern::parse(&rule.destination_host)
            .map(|pattern| pattern.matches(host, port))
            .unwrap_or(false)
    })
}

fn resolve_proxy_credentials(
    runtime: &NetworkRuntime,
    host: &str,
    port: u16,
) -> Option<RuleCredentials> {
    let rule = runtime.upstream_for(host, port)?;
    if rule.auth_type == ProxyAuthType::None || rule.username.is_empty() {
        return None;
    }
    Some(RuleCredentials::from_proxy(rule))
}

#[allow(dead_code)]
fn _unused(_: AuthChallenge) {}

#[allow(dead_code)]
fn _unused_scheme(_: AuthScheme) {}

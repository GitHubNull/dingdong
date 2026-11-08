//! 认证引擎：401/407 挑战 → 按平台认证/上游代理规则计算凭据 → 重试（上限 3 轮）。
//! Digest 计数按（host|realm|nonce）递增；NTLM 走 Type1 → Type2 → Type3 两轮。
//! 401 无可用规则且开启「认证失败时提示凭据」时经 PromptHub 弹窗（会话级缓存）。

use std::collections::HashMap;
use std::future::Future;
use std::sync::{Arc, Mutex};

use tracing::warn;

use crate::network::runtime::NetworkRuntime;
use crate::network::settings::{
    AuthType, NegotiateAuthScheme, PlatformAuthRule, PlatformAuthSettings, ProxyAuthType,
    SpnegoEncoding, UpstreamProxyRule,
};
use crate::network::wildcard::HostPattern;

use super::digest::{basic_authorization, digest_authorization, DigestCounters, DigestRequest};
use super::model::{parse_challenges, AuthChallenge, AuthScheme};
use super::ntlm::{self, authorization_header, NtlmCredentials, Type2Message};
use super::prompt::{CredentialPromptHub, CredentialReply};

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
    pub host: &'a str,
    pub port: u16,
    pub scope: AuthScope,
    pub request: &'a AuthRequestInfo,
}

#[derive(Clone)]
struct RuleCredentials {
    auth_type: AuthType,
    username: String,
    password: String,
    domain: String,
    workstation: String,
    encoding: SpnegoEncoding,
    scheme: NegotiateAuthScheme,
}

impl RuleCredentials {
    fn from_platform(rule: &PlatformAuthRule) -> Self {
        Self {
            auth_type: rule.auth_type,
            username: rule.username.clone(),
            password: rule.password.clone(),
            domain: rule.domain.clone(),
            workstation: rule.domain_hostname.clone(),
            encoding: SpnegoEncoding::Der,
            scheme: NegotiateAuthScheme::Negotiate,
        }
    }

    fn from_proxy(rule: &UpstreamProxyRule) -> Self {
        Self {
            auth_type: match rule.auth_type {
                ProxyAuthType::None | ProxyAuthType::Basic => AuthType::Basic,
                ProxyAuthType::NtlmV1 => AuthType::NtlmV1,
                ProxyAuthType::NtlmV2 => AuthType::NtlmV2,
            },
            username: rule.username.clone(),
            password: rule.password.clone(),
            domain: rule.domain.clone(),
            workstation: rule.domain_hostname.clone(),
            encoding: rule.spnego_encoding,
            scheme: rule.negotiate_auth_scheme,
        }
    }

    fn from_prompt(reply: &CredentialReply) -> Self {
        Self {
            auth_type: AuthType::Basic,
            username: reply.username.clone(),
            password: reply.password.clone(),
            domain: reply.domain.clone(),
            workstation: reply.domain_hostname.clone(),
            encoding: SpnegoEncoding::Der,
            scheme: NegotiateAuthScheme::Negotiate,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum SessionStage {
    Start,
    NtlmChallengeSent,
    Done,
}

struct AuthSession {
    credentials: RuleCredentials,
    scheme: AuthScheme,
    stage: SessionStage,
    last_challenge: AuthChallenge,
    last_type2: Option<Type2Message>,
}

impl AuthSession {
    fn new(credentials: RuleCredentials, challenge: AuthChallenge) -> Self {
        let scheme = challenge.scheme.clone();
        Self {
            credentials,
            scheme,
            stage: SessionStage::Start,
            last_challenge: challenge,
            last_type2: None,
        }
    }

    fn record_challenge(&mut self, challenge: AuthChallenge) {
        if matches!(challenge.scheme, AuthScheme::Ntlm | AuthScheme::Negotiate) {
            self.last_type2 = challenge
                .token
                .as_deref()
                .and_then(super::model::extract_ntlm_token)
                .and_then(|raw| ntlm::parse_type2(&raw).ok());
        }
        self.last_challenge = challenge;
    }

    fn next_header(
        &mut self,
        counters: &DigestCounters,
        host: &str,
        request: &AuthRequestInfo,
    ) -> Result<Option<String>, String> {
        if matches!(self.stage, SessionStage::Done) {
            return Ok(None);
        }
        match self.scheme {
            AuthScheme::Basic => {
                self.stage = SessionStage::Done;
                Ok(Some(basic_authorization(
                    &self.credentials.username,
                    &self.credentials.password,
                )))
            }
            AuthScheme::Digest => {
                let realm = self
                    .last_challenge
                    .params
                    .get("realm")
                    .cloned()
                    .unwrap_or_default();
                let nonce = self
                    .last_challenge
                    .params
                    .get("nonce")
                    .cloned()
                    .unwrap_or_default();
                let key = format!("{host}|{realm}|{nonce}");
                let count = counters.next(&key);
                self.stage = SessionStage::Done;
                let digest_request = DigestRequest {
                    method: &request.method,
                    uri: &request.uri,
                    body: &request.body,
                };
                Ok(Some(digest_authorization(
                    &self.last_challenge,
                    &self.credentials.username,
                    &self.credentials.password,
                    &digest_request,
                    count,
                )?))
            }
            AuthScheme::Ntlm | AuthScheme::Negotiate => match self.stage {
                SessionStage::Start => {
                    let token = ntlm::type1_message();
                    self.stage = SessionStage::NtlmChallengeSent;
                    Ok(Some(authorization_header(
                        &token,
                        self.credentials.encoding,
                        self.credentials.scheme,
                        true,
                    )))
                }
                SessionStage::NtlmChallengeSent => {
                    let type2 = self
                        .last_type2
                        .clone()
                        .ok_or_else(|| "NTLM 挑战缺少 Type2 令牌".to_string())?;
                    let credentials = NtlmCredentials {
                        username: &self.credentials.username,
                        password: &self.credentials.password,
                        domain: &self.credentials.domain,
                        workstation: &self.credentials.workstation,
                        auth_type: self.credentials.auth_type,
                    };
                    let type3 = ntlm::type3_message(
                        &credentials,
                        &type2,
                        ntlm::random_challenge(),
                        ntlm::unix_time_100ns(),
                    );
                    self.stage = SessionStage::Done;
                    Ok(Some(authorization_header(
                        &type3,
                        self.credentials.encoding,
                        self.credentials.scheme,
                        false,
                    )))
                }
                SessionStage::Done => Ok(None),
            },
            AuthScheme::Other(_) => Ok(None),
        }
    }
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
            AuthScope::Origin => {
                self.resolve_origin_credentials(context.runtime, context.host, context.port)
            }
            AuthScope::Proxy => {
                resolve_proxy_credentials(context.runtime, context.host, context.port)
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
                .prompt(context.host, "basic", &realm, response.status, "origin")
                .await
            {
                self.remember_prompt(context.host, reply.clone());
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

    /// 用一组凭据完成（可能多轮的）认证；返回是否已通过（状态码不再是挑战码）。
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
        let request = context.request;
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
            let header = match session.next_header(&self.digest_counters, &request.host, request) {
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
            match choose_challenge(&challenges, &session.scheme) {
                Some(challenge) => {
                    if matches!(session.stage, SessionStage::Done) {
                        session = AuthSession::new(session.credentials.clone(), challenge);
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

fn choose_challenge(challenges: &[AuthChallenge], scheme: &AuthScheme) -> Option<AuthChallenge> {
    challenges
        .iter()
        .find(|challenge| match scheme {
            AuthScheme::Ntlm | AuthScheme::Negotiate => {
                matches!(challenge.scheme, AuthScheme::Ntlm | AuthScheme::Negotiate)
            }
            other => &challenge.scheme == other,
        })
        .cloned()
}

fn pick_matching_challenge(
    credentials: &RuleCredentials,
    challenges: &[AuthChallenge],
) -> Option<AuthChallenge> {
    let wanted = match credentials.auth_type {
        AuthType::Basic => AuthScheme::Basic,
        AuthType::Digest => AuthScheme::Digest,
        AuthType::NtlmV1 | AuthType::NtlmV2 => AuthScheme::Ntlm,
    };
    choose_challenge(challenges, &wanted)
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

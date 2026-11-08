//! 认证会话状态机：Basic/Digest/NTLM 的逐轮凭据头计算。

use crate::network::settings::{
    AuthType, NegotiateAuthScheme, PlatformAuthRule, ProxyAuthType, SpnegoEncoding,
    UpstreamProxyRule,
};

use super::digest::{basic_authorization, digest_authorization, DigestCounters, DigestRequest};
use super::engine::AuthRequestInfo;
use super::model::AuthChallenge;
use super::model::AuthScheme;
use super::ntlm::{self, authorization_header, NtlmCredentials, Type2Message};
use super::prompt::CredentialReply;

#[derive(Clone)]
pub(crate) struct RuleCredentials {
    pub auth_type: AuthType,
    pub username: String,
    pub password: String,
    pub domain: String,
    pub workstation: String,
    pub encoding: SpnegoEncoding,
    pub scheme: NegotiateAuthScheme,
}

impl RuleCredentials {
    pub fn from_platform(rule: &PlatformAuthRule) -> Self {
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

    pub fn from_proxy(rule: &UpstreamProxyRule) -> Self {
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

    pub fn from_prompt(reply: &CredentialReply) -> Self {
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

pub(crate) fn choose_challenge(
    challenges: &[AuthChallenge],
    scheme: &AuthScheme,
) -> Option<AuthChallenge> {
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

pub(crate) fn pick_matching_challenge(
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

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum SessionStage {
    Start,
    NtlmChallengeSent,
    Done,
}

pub(crate) struct AuthSession {
    credentials: RuleCredentials,
    scheme: AuthScheme,
    stage: SessionStage,
    last_challenge: AuthChallenge,
    last_type2: Option<Type2Message>,
}

impl AuthSession {
    pub fn is_done(&self) -> bool {
        matches!(self.stage, SessionStage::Done)
    }

    pub fn credentials_ref(&self) -> &RuleCredentials {
        &self.credentials
    }

    pub fn scheme_ref(&self) -> AuthScheme {
        self.scheme.clone()
    }

    pub fn new(credentials: RuleCredentials, challenge: AuthChallenge) -> Self {
        let scheme = challenge.scheme.clone();
        Self {
            credentials,
            scheme,
            stage: SessionStage::Start,
            last_challenge: challenge,
            last_type2: None,
        }
    }

    pub fn record_challenge(&mut self, challenge: AuthChallenge) {
        if matches!(challenge.scheme, AuthScheme::Ntlm | AuthScheme::Negotiate) {
            self.last_type2 = challenge
                .token
                .as_deref()
                .and_then(super::model::extract_ntlm_token)
                .and_then(|raw| ntlm::parse_type2(&raw).ok());
        }
        self.last_challenge = challenge;
    }

    pub fn next_header(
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

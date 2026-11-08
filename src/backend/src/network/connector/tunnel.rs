//! HTTP 上游代理 CONNECT 隧道：在给定流上发送 CONNECT → 解析响应头 → 返回预读字节。
//! 支持 Basic 预置与 NTLM（Type1/Type2/Type3）多轮认证（最多 3 轮）。

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};

use crate::network::auth::model::{parse_challenges, AuthChallenge, AuthScheme};
use crate::network::auth::ntlm;
use crate::network::auth::spnego::{wrap_neg_token_init, wrap_neg_token_resp};
use crate::network::settings::{AuthType, NegotiateAuthScheme, ProxyAuthType, SpnegoEncoding};

const MAX_HEADER_BYTES: usize = 64 * 1024;
const MAX_ROUNDS: usize = 3;

pub struct TunnelAuth<'a> {
    pub auth_type: ProxyAuthType,
    pub username: &'a str,
    pub password: &'a str,
    pub domain: &'a str,
    pub workstation: &'a str,
    pub spnego: SpnegoEncoding,
    pub scheme: NegotiateAuthScheme,
}

pub struct TunnelRequest<'a> {
    pub target_host: &'a str,
    pub target_port: u16,
    pub auth: TunnelAuth<'a>,
}

enum NtlmStage {
    /// 首次请求：不发认证头（裸 CONNECT）。
    Initial,
    /// 已收到首个 407：下一轮发送 Type1。
    NeedType1,
    /// 已发送 Type1：拿到 Type2 后发送 Type3。
    AfterType1,
    /// 已发送 Type3。
    AfterType3,
}

struct NtlmTunnel {
    stage: NtlmStage,
    challenges: Vec<AuthChallenge>,
}

impl NtlmTunnel {
    fn new() -> Self {
        Self {
            stage: NtlmStage::Initial,
            challenges: Vec::new(),
        }
    }

    fn type2_challenge(&self) -> Option<&AuthChallenge> {
        self.challenges.iter().find(|challenge| {
            matches!(challenge.scheme, AuthScheme::Ntlm | AuthScheme::Negotiate)
                && challenge.token.is_some()
        })
    }

    fn header(&mut self, auth: &TunnelAuth<'_>) -> Result<Option<String>, String> {
        match self.stage {
            NtlmStage::Initial => Ok(None),
            NtlmStage::NeedType1 => {
                if self.type2_challenge().is_some() {
                    self.stage = NtlmStage::AfterType1;
                    return self.header(auth);
                }
                let token = ntlm::type1_message();
                self.stage = NtlmStage::AfterType1;
                Ok(Some(wrap_ntlm(&token, auth, true)))
            }
            NtlmStage::AfterType1 => {
                let challenge = self
                    .type2_challenge()
                    .ok_or_else(|| "上游代理未返回 NTLM 挑战令牌".to_string())?;
                let raw = challenge
                    .token
                    .as_deref()
                    .and_then(crate::network::auth::model::extract_ntlm_token)
                    .ok_or_else(|| "无法从上游代理挑战中提取 NTLM 令牌".to_string())?;
                let type2 = ntlm::parse_type2(&raw)?;
                let credentials = ntlm::NtlmCredentials {
                    username: auth.username,
                    password: auth.password,
                    domain: auth.domain,
                    workstation: auth.workstation,
                    auth_type: match auth.auth_type {
                        ProxyAuthType::NtlmV1 => AuthType::NtlmV1,
                        _ => AuthType::NtlmV2,
                    },
                };
                let type3 = ntlm::type3_message(
                    &credentials,
                    &type2,
                    ntlm::random_challenge(),
                    ntlm::unix_time_100ns(),
                );
                self.stage = NtlmStage::AfterType3;
                Ok(Some(wrap_ntlm(&type3, auth, false)))
            }
            NtlmStage::AfterType3 => Ok(None),
        }
    }
}

/// 在已连接的代理流上完成 CONNECT 握手；返回流与握手时一并读到的后续字节。
pub async fn negotiate<S>(
    mut stream: S,
    request: &TunnelRequest<'_>,
) -> Result<(S, Vec<u8>), String>
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    let authority = format_authority(request.target_host, request.target_port);
    let mut ntlm = NtlmTunnel::new();
    let mut basic_sent = false;
    let mut rounds = 0;
    loop {
        if rounds >= MAX_ROUNDS {
            return Err("上游代理认证重试次数超限".to_string());
        }
        let authorization = match request.auth.auth_type {
            ProxyAuthType::None => None,
            ProxyAuthType::Basic => {
                if basic_sent {
                    None
                } else {
                    basic_sent = true;
                    preemptive_basic(&request.auth)
                }
            }
            ProxyAuthType::NtlmV1 | ProxyAuthType::NtlmV2 => ntlm.header(&request.auth)?,
        };
        rounds += 1;
        send_connect(&mut stream, &authority, authorization.as_deref()).await?;
        let (status, headers, remainder) = read_response_head(&mut stream).await?;
        match status {
            200..=299 => return Ok((stream, remainder)),
            407 => match request.auth.auth_type {
                ProxyAuthType::None => {
                    return Err("上游代理要求认证，但规则未配置认证类型".to_string());
                }
                ProxyAuthType::Basic => {
                    if basic_sent {
                        return Err("上游代理认证失败（407），请检查用户名/密码".to_string());
                    }
                }
                ProxyAuthType::NtlmV1 | ProxyAuthType::NtlmV2 => {
                    if matches!(ntlm.stage, NtlmStage::AfterType3) {
                        return Err("上游代理 NTLM 认证失败（407），请检查凭据与域".to_string());
                    }
                    if matches!(ntlm.stage, NtlmStage::Initial) {
                        ntlm.stage = NtlmStage::NeedType1;
                    }
                    ntlm.challenges = parse_challenges(
                        headers
                            .iter()
                            .filter(|(name, _)| name.eq_ignore_ascii_case("proxy-authenticate"))
                            .map(|(_, value)| value.as_str()),
                    );
                }
            },
            status => {
                return Err(format!(
                    "上游代理拒绝 CONNECT（HTTP {status}）: {}",
                    String::from_utf8_lossy(&remainder)
                        .lines()
                        .take(1)
                        .collect::<String>()
                ));
            }
        }
    }
}

fn wrap_ntlm(token: &[u8], auth: &TunnelAuth<'_>, first_leg: bool) -> String {
    let wrapped = match (auth.spnego, first_leg) {
        (SpnegoEncoding::Der, true) => wrap_neg_token_init(token),
        (SpnegoEncoding::Der, false) => wrap_neg_token_resp(token),
        (SpnegoEncoding::RawToken, _) => token.to_vec(),
    };
    let scheme_name = match auth.scheme {
        NegotiateAuthScheme::Negotiate => "Negotiate",
        NegotiateAuthScheme::Ntlm => "NTLM",
    };
    format!("{scheme_name} {}", STANDARD.encode(wrapped))
}

fn format_authority(host: &str, port: u16) -> String {
    if host.contains(':') && !host.starts_with('[') {
        format!("[{host}]:{port}")
    } else {
        format!("{host}:{port}")
    }
}

fn preemptive_basic(auth: &TunnelAuth<'_>) -> Option<String> {
    if auth.username.is_empty() {
        return None;
    }
    let token = STANDARD.encode(format!("{}:{}", auth.username, auth.password));
    Some(format!("Basic {token}"))
}

async fn send_connect<S: AsyncWrite + Unpin>(
    stream: &mut S,
    authority: &str,
    authorization: Option<&str>,
) -> Result<(), String> {
    let mut request = format!(
        "CONNECT {authority} HTTP/1.1\r\nHost: {authority}\r\nProxy-Connection: Keep-Alive\r\n"
    );
    if let Some(value) = authorization {
        request.push_str(&format!("Proxy-Authorization: {value}\r\n"));
    }
    request.push_str("\r\n");
    stream
        .write_all(request.as_bytes())
        .await
        .map_err(|error| format!("发送 CONNECT 失败: {error}"))
}

/// 读取响应头直到 CRLFCRLF，返回状态码、头列表与可能一并读到的后续字节。
async fn read_response_head<S: AsyncRead + Unpin>(
    stream: &mut S,
) -> Result<(u16, Vec<(String, String)>, Vec<u8>), String> {
    let mut buffer = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    loop {
        let read = stream
            .read(&mut chunk)
            .await
            .map_err(|error| format!("读取上游代理响应失败: {error}"))?;
        if read == 0 {
            return Err("上游代理在返回完整响应头前关闭了连接".to_string());
        }
        buffer.extend_from_slice(&chunk[..read]);
        if let Some(position) = find_header_end(&buffer) {
            let header = &buffer[..position];
            let remainder = buffer[position..].to_vec();
            let status = parse_status_line(header)?;
            let headers = parse_header_lines(header);
            return Ok((status, headers, remainder));
        }
        if buffer.len() > MAX_HEADER_BYTES {
            return Err("上游代理响应头过大".to_string());
        }
    }
}

fn find_header_end(buffer: &[u8]) -> Option<usize> {
    buffer
        .windows(4)
        .position(|window| window == b"\r\n\r\n")
        .map(|position| position + 4)
}

fn parse_status_line(header: &[u8]) -> Result<u16, String> {
    let text = String::from_utf8_lossy(header);
    let status_line = text.lines().next().unwrap_or_default();
    let mut parts = status_line.split_whitespace();
    let version = parts.next().unwrap_or_default();
    if !version.starts_with("HTTP/") {
        return Err(format!("上游代理响应不是 HTTP: {status_line}"));
    }
    let status = parts
        .next()
        .and_then(|value| value.parse::<u16>().ok())
        .ok_or_else(|| format!("无法解析上游代理状态行: {status_line}"))?;
    Ok(status)
}

fn parse_header_lines(header: &[u8]) -> Vec<(String, String)> {
    let text = String::from_utf8_lossy(header);
    text.lines()
        .skip(1)
        .filter_map(|line| {
            let (name, value) = line.split_once(':')?;
            Some((name.trim().to_string(), value.trim().to_string()))
        })
        .collect()
}

#[cfg(test)]
#[path = "tunnel_tests.rs"]
mod tests;

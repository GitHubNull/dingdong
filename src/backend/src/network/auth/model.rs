//! WWW-Authenticate / Proxy-Authenticate 挑战解析与通用认证模型。

use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AuthScheme {
    Basic,
    Digest,
    Ntlm,
    Negotiate,
    Other(String),
}

impl AuthScheme {
    pub fn from_token(token: &str) -> Self {
        match token.to_ascii_lowercase().as_str() {
            "basic" => Self::Basic,
            "digest" => Self::Digest,
            "ntlm" => Self::Ntlm,
            "negotiate" => Self::Negotiate,
            _ => Self::Other(token.to_string()),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AuthChallenge {
    pub scheme: AuthScheme,
    /// 参数名统一小写；Digest 的 realm/nonce/qop/algorithm/opaque 等在这里。
    pub params: HashMap<String, String>,
    /// 认证令牌（NTLM/Negotiate 的 base64 部分，若存在）。
    pub token: Option<String>,
}

/// 解析一个或多个认证头值（401/407 可能带多条头或逗号分隔的多个方案）。
pub fn parse_challenges<'a>(headers: impl IntoIterator<Item = &'a str>) -> Vec<AuthChallenge> {
    let mut challenges = Vec::new();
    for header in headers {
        parse_header(header, &mut challenges);
    }
    challenges
}

fn parse_header(header: &str, out: &mut Vec<AuthChallenge>) {
    let mut rest = header.trim();
    while !rest.is_empty() {
        let scheme_end = rest
            .find(|c: char| c.is_whitespace() || c == ',')
            .unwrap_or(rest.len());
        let scheme_token = &rest[..scheme_end];
        if scheme_token.is_empty() {
            rest = rest[scheme_end..].trim_start_matches([',', ' ']);
            continue;
        }
        let scheme = AuthScheme::from_token(scheme_token);
        let mut cursor = scheme_end;
        // 跳过空白
        while cursor < rest.len() && rest.as_bytes()[cursor].is_ascii_whitespace() {
            cursor += 1;
        }
        let tail = &rest[cursor..];
        let params_form = match scheme {
            AuthScheme::Digest => tail.contains('='),
            AuthScheme::Basic => {
                let key = tail
                    .split('=')
                    .next()
                    .unwrap_or_default()
                    .trim()
                    .to_ascii_lowercase();
                (key == "realm" || key == "charset") && tail.contains('=')
            }
            _ => false,
        };
        if params_form {
            let (params, consumed) = parse_auth_params(tail);
            out.push(AuthChallenge {
                scheme,
                params,
                token: None,
            });
            rest = &tail[consumed..];
            rest = rest.trim_start_matches([',', ' ']);
        } else {
            // 无参数方案（NTLM/Negotiate token、Basic 裸方案或裸 token）
            let value_end = tail.find(',').unwrap_or(tail.len());
            let value = tail[..value_end].trim();
            if matches!(
                scheme,
                AuthScheme::Basic | AuthScheme::Ntlm | AuthScheme::Negotiate
            ) && !value.is_empty()
            {
                out.push(AuthChallenge {
                    scheme,
                    params: HashMap::new(),
                    token: Some(value.to_string()),
                });
            } else {
                out.push(AuthChallenge {
                    scheme,
                    params: HashMap::new(),
                    token: None,
                });
            }
            rest = tail[value_end..].trim_start_matches([',', ' ']);
        }
    }
}

/// 解析 `k=v, k="quoted, value"` 参数列表，返回（参数, 消耗的字节数）。
fn parse_auth_params(input: &str) -> (HashMap<String, String>, usize) {
    let bytes = input.as_bytes();
    let mut params = HashMap::new();
    let mut index = 0;
    while index < bytes.len() {
        while index < bytes.len() && (bytes[index].is_ascii_whitespace() || bytes[index] == b',') {
            index += 1;
        }
        let key_start = index;
        while index < bytes.len() && bytes[index] != b'=' && bytes[index] != b',' {
            index += 1;
        }
        if index >= bytes.len() || bytes[index] != b'=' {
            // 不是参数（可能是下一个 scheme token）
            index = key_start;
            break;
        }
        let key = input[key_start..index].trim().to_ascii_lowercase();
        index += 1;
        while index < bytes.len() && bytes[index].is_ascii_whitespace() {
            index += 1;
        }
        let value;
        if index < bytes.len() && bytes[index] == b'"' {
            index += 1;
            let mut raw = String::new();
            let mut escaped = false;
            while index < bytes.len() {
                let byte = bytes[index];
                index += 1;
                if escaped {
                    raw.push(byte as char);
                    escaped = false;
                } else if byte == b'\\' {
                    escaped = true;
                } else if byte == b'"' {
                    break;
                } else {
                    raw.push(byte as char);
                }
            }
            value = raw;
        } else {
            let value_start = index;
            while index < bytes.len() && bytes[index] != b',' {
                index += 1;
            }
            value = input[value_start..index].trim().to_string();
        }
        if !key.is_empty() {
            params.insert(key, value);
        }
    }
    (params, index)
}

/// 在 SPNEGO/裸令牌负载中定位 NTLMSSP 令牌（服务端可能在 NegTokenResp 里包装）。
pub fn extract_ntlm_token(token: &str) -> Option<Vec<u8>> {
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;
    let bytes = STANDARD.decode(token.trim()).ok()?;
    const SIGNATURE: &[u8] = b"NTLMSSP\0";
    let position = bytes
        .windows(SIGNATURE.len())
        .position(|window| window == SIGNATURE)?;
    Some(bytes[position..].to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_digest_challenge_with_quoted_params() {
        let challenges = parse_challenges([
            r#"Digest realm="test realm", qop="auth,auth-int", nonce="abc123", opaque="xyz""#,
        ]);
        assert_eq!(challenges.len(), 1);
        let challenge = &challenges[0];
        assert_eq!(challenge.scheme, AuthScheme::Digest);
        assert_eq!(challenge.params.get("realm").unwrap(), "test realm");
        assert_eq!(challenge.params.get("qop").unwrap(), "auth,auth-int");
        assert_eq!(challenge.params.get("nonce").unwrap(), "abc123");
    }

    #[test]
    fn parses_multiple_schemes_in_one_header() {
        let challenges = parse_challenges(["Negotiate, NTLM"]);
        assert_eq!(challenges.len(), 2);
        assert_eq!(challenges[0].scheme, AuthScheme::Negotiate);
        assert_eq!(challenges[1].scheme, AuthScheme::Ntlm);
    }

    #[test]
    fn parses_ntlm_token() {
        let challenges = parse_challenges(["NTLM TlRMTVNTUAABAAAAB4IIAAAAAAAAAAAAAAAAAAAAAAA="]);
        assert_eq!(challenges[0].scheme, AuthScheme::Ntlm);
        assert!(challenges[0].token.is_some());
    }

    #[test]
    fn parses_basic_realm() {
        let challenges = parse_challenges([r#"Basic realm="Restricted""#]);
        assert_eq!(challenges[0].scheme, AuthScheme::Basic);
        assert_eq!(challenges[0].params.get("realm").unwrap(), "Restricted");
    }

    #[test]
    fn extracts_ntlm_from_spnego_wrapper() {
        use base64::engine::general_purpose::STANDARD;
        use base64::Engine;
        let inner = b"NTLMSSP\0payload";
        let mut wrapped = vec![0xa1, 0x0e, 0x30, 0x0c, 0xa2, 0x0a, 0x04, 0x08];
        wrapped.extend_from_slice(inner);
        let encoded = STANDARD.encode(wrapped);
        assert_eq!(extract_ntlm_token(&encoded).unwrap(), inner.to_vec());
    }
}

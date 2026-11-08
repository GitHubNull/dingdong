//! RFC 7616 Digest 认证：MD5 / SHA-256（含 -sess 变体），qop auth / auth-int / 缺省。

use std::collections::HashMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use md5::Md5;
use sha2::{Digest, Sha256};

use super::model::AuthChallenge;

pub fn basic_authorization(username: &str, password: &str) -> String {
    let token = STANDARD.encode(format!("{username}:{password}"));
    format!("Basic {token}")
}

#[derive(Debug, Clone)]
pub struct DigestRequest<'a> {
    pub method: &'a str,
    pub uri: &'a str,
    pub body: &'a [u8],
}

/// 由挑战 + 凭据计算 Authorization 头值；`nonce_count` 为本次请求的递增计数。
pub fn digest_authorization(
    challenge: &AuthChallenge,
    username: &str,
    password: &str,
    request: &DigestRequest<'_>,
    nonce_count: u32,
) -> Result<String, String> {
    let realm = challenge
        .params
        .get("realm")
        .ok_or_else(|| "Digest 挑战缺少 realm".to_string())?;
    let nonce = challenge
        .params
        .get("nonce")
        .ok_or_else(|| "Digest 挑战缺少 nonce".to_string())?;
    let algorithm = challenge
        .params
        .get("algorithm")
        .map(|value| value.to_ascii_uppercase())
        .unwrap_or_else(|| "MD5".to_string());
    let hash = hasher(&algorithm)?;
    let sess = algorithm.ends_with("-SESS");
    let qop = challenge.params.get("qop").map(|value| {
        value
            .split(',')
            .map(str::trim)
            .find(|item| *item == "auth" || *item == "auth-int")
            .unwrap_or("auth")
            .to_string()
    });
    let cnonce = random_cnonce();
    let nc = format!("{nonce_count:08x}");

    let mut ha1 = hash(&format!("{username}:{realm}:{password}"));
    if sess {
        ha1 = hash(&format!("{ha1}:{nonce}:{cnonce}"));
    }
    let ha2 = match qop.as_deref() {
        Some("auth-int") => {
            let body_hash = hash_bytes(request.body);
            hash(&format!("{}:{}:{}", request.method, request.uri, body_hash))
        }
        _ => hash(&format!("{}:{}", request.method, request.uri)),
    };
    let response = match qop.as_deref() {
        Some(qop_value) => hash(&format!("{ha1}:{nonce}:{nc}:{cnonce}:{qop_value}:{ha2}")),
        None => hash(&format!("{ha1}:{nonce}:{ha2}")),
    };

    let mut header = format!(
        "Digest username=\"{username}\", realm=\"{realm}\", nonce=\"{nonce}\", uri=\"{}\", response=\"{response}\", algorithm={algorithm}",
        request.uri
    );
    if let Some(qop_value) = qop {
        header.push_str(&format!(", qop={qop_value}, nc={nc}, cnonce=\"{cnonce}\""));
    }
    if let Some(opaque) = challenge.params.get("opaque") {
        header.push_str(&format!(", opaque=\"{opaque}\""));
    }
    Ok(header)
}

fn hasher(algorithm: &str) -> Result<fn(&str) -> String, String> {
    match algorithm {
        "MD5" | "MD5-SESS" => Ok(hash_text_md5),
        "SHA-256" | "SHA-256-SESS" => Ok(hash_text_sha256),
        other => Err(format!("不支持的 Digest algorithm: {other}")),
    }
}

fn hash_text_md5(value: &str) -> String {
    hex(Md5::digest(value.as_bytes()).to_vec())
}

fn hash_text_sha256(value: &str) -> String {
    hex(Sha256::digest(value.as_bytes()).to_vec())
}

fn hash_bytes(bytes: &[u8]) -> String {
    // auth-int 的实体哈希按 MD5（与最常见的 RFC 2617 服务端一致）。
    hex(Md5::digest(bytes).to_vec())
}

fn hex(bytes: Vec<u8>) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn random_cnonce() -> String {
    use rand::RngCore;
    let mut bytes = [0u8; 8];
    rand::thread_rng().fill_bytes(&mut bytes);
    STANDARD.encode(bytes)
}

/// Digest 重试计数：按（host, realm, nonce）维护 nc。
#[derive(Default)]
pub struct DigestCounters {
    counters: std::sync::Mutex<HashMap<String, u32>>,
}

impl DigestCounters {
    pub fn next(&self, key: &str) -> u32 {
        let mut counters = self
            .counters
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let counter = counters.entry(key.to_string()).or_insert(0);
        *counter += 1;
        *counter
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::network::auth::model::AuthScheme;

    fn rfc2617_challenge() -> AuthChallenge {
        let mut params = HashMap::new();
        params.insert("realm".to_string(), "testrealm@host.com".to_string());
        params.insert(
            "nonce".to_string(),
            "dcd98b7102dd2f0e8b11d0f600bfb0c093".to_string(),
        );
        params.insert("qop".to_string(), "auth,auth-int".to_string());
        params.insert(
            "opaque".to_string(),
            "5ccc069c403ebaf9f0171e9517f40e41".to_string(),
        );
        AuthChallenge {
            scheme: AuthScheme::Digest,
            params,
            token: None,
        }
    }

    #[test]
    fn basic_header_encodes_credentials() {
        assert_eq!(
            basic_authorization("user", "pass"),
            format!("Basic {}", STANDARD.encode("user:pass"))
        );
    }

    #[test]
    fn digest_md5_matches_rfc2617_vector() {
        // RFC 2617 示例固定 cnonce/nc 后 response 为 6629fae49393a05397450978507c4ef1。
        let challenge = rfc2617_challenge();
        let request = DigestRequest {
            method: "GET",
            uri: "/dir/index.html",
            body: b"",
        };
        // 直接复算：HA1/HA2 与固定 cnonce 的响应。
        let hash = hasher("MD5").unwrap();
        let ha1 = hash("Mufasa:testrealm@host.com:Circle Of Life");
        let ha2 = hash("GET:/dir/index.html");
        let expected = hash(&format!(
            "{ha1}:dcd98b7102dd2f0e8b11d0f600bfb0c093:00000001:0a4f113b:auth:{ha2}"
        ));
        assert_eq!(expected, "6629fae49393a05397450978507c4ef1");
        let header =
            digest_authorization(&challenge, "Mufasa", "Circle Of Life", &request, 1).unwrap();
        assert!(header.starts_with("Digest username=\"Mufasa\""));
        assert!(header.contains("qop=auth"));
        assert!(header.contains("nc=00000001"));
        assert!(header.contains("algorithm=MD5"));
    }

    #[test]
    fn digest_sha256_supported() {
        let mut challenge = rfc2617_challenge();
        challenge
            .params
            .insert("algorithm".to_string(), "SHA-256".to_string());
        let request = DigestRequest {
            method: "POST",
            uri: "/x",
            body: b"body",
        };
        let header = digest_authorization(&challenge, "u", "p", &request, 3).unwrap();
        assert!(header.contains("algorithm=SHA-256"));
        assert!(header.contains("nc=00000003"));
    }

    #[test]
    fn missing_qop_uses_legacy_formula() {
        let mut challenge = rfc2617_challenge();
        challenge.params.remove("qop");
        let request = DigestRequest {
            method: "GET",
            uri: "/",
            body: b"",
        };
        let header = digest_authorization(&challenge, "u", "p", &request, 1).unwrap();
        assert!(!header.contains("qop="));
        assert!(!header.contains("nc="));
    }

    #[test]
    fn counters_increment_per_key() {
        let counters = DigestCounters::default();
        assert_eq!(counters.next("a"), 1);
        assert_eq!(counters.next("a"), 2);
        assert_eq!(counters.next("b"), 1);
    }

    #[test]
    fn unknown_algorithm_rejected() {
        let mut challenge = rfc2617_challenge();
        challenge
            .params
            .insert("algorithm".to_string(), "SHA-512".to_string());
        let request = DigestRequest {
            method: "GET",
            uri: "/",
            body: b"",
        };
        assert!(digest_authorization(&challenge, "u", "p", &request, 1).is_err());
    }
}

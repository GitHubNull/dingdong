//! NTLM（MS-NLMP）消息构造：Type1/Type2/Type3，NTLMv1（DES）与 NTLMv2（HMAC-MD5）。

use hmac::{Hmac, Mac};
use md4::{Digest as Md4Digest, Md4};
use md5::Md5;

use crate::network::settings::{NegotiateAuthScheme, SpnegoEncoding};

use super::spnego::{wrap_neg_token_init, wrap_neg_token_resp};

type HmacMd5 = Hmac<Md5>;

const SIGNATURE: &[u8] = b"NTLMSSP\0";
const FLAG_UNICODE: u32 = 0x0000_0001;
const FLAG_REQUEST_TARGET: u32 = 0x0000_0004;
const FLAG_NTLM: u32 = 0x0000_0200;
const FLAG_ALWAYS_SIGN: u32 = 0x0000_8000;
const FLAG_EXTENDED_SESSION_SECURITY: u32 = 0x0008_0000;
const FLAG_TARGET_INFO: u32 = 0x0080_0000;
const FLAG_VERSION: u32 = 0x0200_0000;
const FLAG_128: u32 = 0x2000_0000;
const FLAG_56: u32 = 0x8000_0000;

#[derive(Debug, Clone)]
pub struct NtlmCredentials<'a> {
    pub username: &'a str,
    pub password: &'a str,
    pub domain: &'a str,
    pub workstation: &'a str,
    pub auth_type: crate::network::settings::AuthType,
}

#[derive(Debug, Clone)]
pub struct Type2Message {
    pub flags: u32,
    pub server_challenge: [u8; 8],
    pub target_info: Vec<u8>,
}

fn utf16le(value: &str) -> Vec<u8> {
    value
        .encode_utf16()
        .flat_map(|unit| unit.to_le_bytes())
        .collect()
}

fn nt_password_hash(password: &str) -> [u8; 16] {
    let mut hasher = Md4::new();
    hasher.update(utf16le(password));
    hasher.finalize().into()
}

/// Type1（Negotiate）消息。
pub fn type1_message() -> Vec<u8> {
    let flags = FLAG_UNICODE
        | FLAG_REQUEST_TARGET
        | FLAG_NTLM
        | FLAG_ALWAYS_SIGN
        | FLAG_EXTENDED_SESSION_SECURITY
        | FLAG_128
        | FLAG_56
        | FLAG_VERSION;
    let mut message = Vec::with_capacity(40);
    message.extend_from_slice(SIGNATURE);
    message.extend_from_slice(&1u32.to_le_bytes());
    message.extend_from_slice(&flags.to_le_bytes());
    // Domain / Workstation security buffers（空载荷，指向消息末尾）。
    let offset = 40u32;
    for _ in 0..2 {
        message.extend_from_slice(&0u16.to_le_bytes());
        message.extend_from_slice(&0u16.to_le_bytes());
        message.extend_from_slice(&offset.to_le_bytes());
    }
    // Version（Windows 8.1, build 0）
    message.extend_from_slice(&[0x0a, 0x00, 0x63, 0x45, 0x00, 0x00, 0x00, 0x0f]);
    message
}

/// 解析 Type2（Challenge）消息；输入为原始 NTLMSSP 令牌。
pub fn parse_type2(token: &[u8]) -> Result<Type2Message, String> {
    if token.len() < 32 || &token[..8] != SIGNATURE {
        return Err("无效的 NTLM Type2 消息".to_string());
    }
    let message_type = read_u32(token, 8);
    if message_type != 2 {
        return Err(format!("期望 NTLM Type2，实际类型 {message_type}"));
    }
    let flags = read_u32(token, 20);
    let mut challenge = [0u8; 8];
    challenge.copy_from_slice(&token[24..32]);
    let mut target_info = Vec::new();
    if token.len() >= 48 {
        let info_len = read_u16(token, 40) as usize;
        let info_offset = read_u32(token, 44) as usize;
        if info_offset <= token.len() && info_offset + info_len <= token.len() {
            target_info = token[info_offset..info_offset + info_len].to_vec();
        }
    }
    Ok(Type2Message {
        flags,
        server_challenge: challenge,
        target_info,
    })
}

/// 解析 Type2 后构造 Type3（Authenticate）消息。
pub fn type3_message(
    credentials: &NtlmCredentials<'_>,
    type2: &Type2Message,
    client_challenge: [u8; 8],
    timestamp_100ns: u64,
) -> Vec<u8> {
    let nt_hash = nt_password_hash(credentials.password);
    let (lm_response, nt_response) = match credentials.auth_type {
        crate::network::settings::AuthType::NtlmV2 => v2_responses(
            &nt_hash,
            credentials,
            type2,
            client_challenge,
            timestamp_100ns,
        ),
        _ => v1_responses(&nt_hash, type2, client_challenge, credentials),
    };
    let domain = utf16le(credentials.domain);
    let user = utf16le(credentials.username);
    let workstation = utf16le(credentials.workstation);
    let flags = negotiated_flags(type2.flags);

    let mut header = Vec::with_capacity(64);
    header.extend_from_slice(SIGNATURE);
    header.extend_from_slice(&3u32.to_le_bytes());
    let mut payload = Vec::new();
    let mut payload_offset = 72u32;
    for field in [
        lm_response.as_slice(),
        nt_response.as_slice(),
        domain.as_slice(),
        user.as_slice(),
        workstation.as_slice(),
        &[] as &[u8],
    ] {
        header.extend_from_slice(&(field.len() as u16).to_le_bytes());
        header.extend_from_slice(&(field.len() as u16).to_le_bytes());
        header.extend_from_slice(&payload_offset.to_le_bytes());
        payload_offset += field.len() as u32;
        payload.extend_from_slice(field);
    }
    header.extend_from_slice(&flags.to_le_bytes());
    header.extend_from_slice(&[0x0a, 0x00, 0x63, 0x45, 0x00, 0x00, 0x00, 0x0f]);
    header.extend_from_slice(&payload);
    header
}

fn negotiated_flags(server_flags: u32) -> u32 {
    (server_flags
        & (FLAG_UNICODE
            | FLAG_NTLM
            | FLAG_ALWAYS_SIGN
            | FLAG_EXTENDED_SESSION_SECURITY
            | FLAG_128
            | FLAG_56
            | FLAG_TARGET_INFO))
        | FLAG_UNICODE
        | FLAG_NTLM
        | FLAG_ALWAYS_SIGN
        | FLAG_VERSION
}

fn v1_responses(
    nt_hash: &[u8; 16],
    type2: &Type2Message,
    client_challenge: [u8; 8],
    credentials: &NtlmCredentials<'_>,
) -> (Vec<u8>, Vec<u8>) {
    let mut key = [0u8; 21];
    key[..16].copy_from_slice(nt_hash);
    let lm_hash = nt_password_hash(credentials.password);
    let mut lm_key = [0u8; 21];
    lm_key[..16].copy_from_slice(&lm_hash);
    let lm_response = des_response(&lm_key, &type2.server_challenge);
    let nt_response = if type2.flags & FLAG_EXTENDED_SESSION_SECURITY != 0 {
        // NTLM2 Session：用 client+server challenge 的 MD5 前 8 字节作为 DES 挑战。
        let mut hasher = Md5::new();
        hasher.update(type2.server_challenge);
        hasher.update(client_challenge);
        let digest = hasher.finalize();
        let mut challenge = [0u8; 8];
        challenge.copy_from_slice(&digest[..8]);
        des_response(&key, &challenge)
    } else {
        des_response(&key, &type2.server_challenge)
    };
    (lm_response, nt_response)
}

fn des_response(key21: &[u8; 21], challenge: &[u8; 8]) -> Vec<u8> {
    use cipher::{BlockEncrypt, KeyInit};
    let mut output = Vec::with_capacity(24);
    for part in [&key21[..7], &key21[7..14], &key21[14..21]] {
        let key = expand_des_key(part);
        let cipher = des::Des::new_from_slice(&key).expect("des key length");
        let mut block = *challenge;
        cipher.encrypt_block((&mut block).into());
        output.extend_from_slice(&block);
    }
    output
}

fn expand_des_key(part: &[u8]) -> [u8; 8] {
    let mut key = [0u8; 8];
    key[0] = part[0];
    key[1] = (part[0] << 7) | (part[1] >> 1);
    key[2] = (part[1] << 6) | (part[2] >> 2);
    key[3] = (part[2] << 5) | (part[3] >> 3);
    key[4] = (part[3] << 4) | (part[4] >> 4);
    key[5] = (part[4] << 3) | (part[5] >> 5);
    key[6] = (part[5] << 2) | (part[6] >> 6);
    key[7] = part[6] << 1;
    key
}

fn ntowf_v2(nt_hash: &[u8; 16], credentials: &NtlmCredentials<'_>) -> Vec<u8> {
    let mut mac = <HmacMd5 as Mac>::new_from_slice(nt_hash).expect("hmac key");
    mac.update(&utf16le(&credentials.username.to_uppercase()));
    mac.update(&utf16le(credentials.domain));
    mac.finalize().into_bytes().to_vec()
}

fn v2_responses(
    nt_hash: &[u8; 16],
    credentials: &NtlmCredentials<'_>,
    type2: &Type2Message,
    client_challenge: [u8; 8],
    timestamp_100ns: u64,
) -> (Vec<u8>, Vec<u8>) {
    let ntowf = ntowf_v2(nt_hash, credentials);
    // temp blob：0x0101 + reserved + timestamp + client challenge + reserved + target info + 结尾
    let mut blob = Vec::with_capacity(32 + type2.target_info.len() + 4);
    blob.extend_from_slice(&[0x01, 0x01, 0x00, 0x00]);
    blob.extend_from_slice(&[0u8; 4]);
    blob.extend_from_slice(&timestamp_100ns.to_le_bytes());
    blob.extend_from_slice(&client_challenge);
    blob.extend_from_slice(&[0u8; 4]);
    blob.extend_from_slice(&type2.target_info);
    blob.extend_from_slice(&[0u8; 4]);

    let mut mac = <HmacMd5 as Mac>::new_from_slice(&ntowf).expect("hmac key");
    mac.update(&type2.server_challenge);
    mac.update(&blob);
    let proof = mac.finalize().into_bytes();
    let mut nt_response = proof.to_vec();
    nt_response.extend_from_slice(&blob);

    let mut lm_mac = <HmacMd5 as Mac>::new_from_slice(&ntowf).expect("hmac key");
    lm_mac.update(&type2.server_challenge);
    lm_mac.update(&client_challenge);
    let lm_proof = lm_mac.finalize().into_bytes();
    let mut lm_response = lm_proof.to_vec();
    lm_response.extend_from_slice(&client_challenge);
    (lm_response, nt_response)
}

fn read_u16(bytes: &[u8], offset: usize) -> u16 {
    u16::from_le_bytes([bytes[offset], bytes[offset + 1]])
}

fn read_u32(bytes: &[u8], offset: usize) -> u32 {
    u32::from_le_bytes([
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3],
    ])
}

/// 依据 SPNEGO 设置包装 Authorization 头值与 scheme。
pub fn authorization_header(
    ntlm_token: &[u8],
    encoding: SpnegoEncoding,
    scheme: NegotiateAuthScheme,
    first_leg: bool,
) -> String {
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;
    let wrapped = match (encoding, first_leg) {
        (SpnegoEncoding::Der, true) => wrap_neg_token_init(ntlm_token),
        (SpnegoEncoding::Der, false) => wrap_neg_token_resp(ntlm_token),
        (SpnegoEncoding::RawToken, _) => ntlm_token.to_vec(),
    };
    let scheme_name = match scheme {
        NegotiateAuthScheme::Negotiate => "Negotiate",
        NegotiateAuthScheme::Ntlm => "NTLM",
    };
    format!("{scheme_name} {}", STANDARD.encode(wrapped))
}

pub fn random_challenge() -> [u8; 8] {
    use rand::RngCore;
    let mut bytes = [0u8; 8];
    rand::thread_rng().fill_bytes(&mut bytes);
    bytes
}

pub fn unix_time_100ns() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    let duration = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    duration.as_secs() * 10_000_000 + u64::from(duration.subsec_nanos()) / 100
}

#[cfg(test)]
#[path = "ntlm_tests.rs"]
mod tests;

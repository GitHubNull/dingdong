//! NTLM 单元测试：MD4/HMAC 公开向量 + Type1/2/3 结构断言 + SPNEGO 往返。

use super::*;
use crate::network::settings::{AuthType, NegotiateAuthScheme, SpnegoEncoding};

const FLAGS_V2: u32 = FLAG_UNICODE
    | FLAG_NTLM
    | FLAG_EXTENDED_SESSION_SECURITY
    | FLAG_TARGET_INFO
    | FLAG_128
    | FLAG_56;

fn type2_bytes() -> Vec<u8> {
    let target_info = b"\x02\x00\x04\x00Domain\x00\x00";
    let mut message = Vec::new();
    message.extend_from_slice(SIGNATURE);
    message.extend_from_slice(&2u32.to_le_bytes());
    // TargetName security buffer（空）
    message.extend_from_slice(&0u16.to_le_bytes());
    message.extend_from_slice(&0u16.to_le_bytes());
    message.extend_from_slice(&48u32.to_le_bytes());
    message.extend_from_slice(&FLAGS_V2.to_le_bytes());
    message.extend_from_slice(&[0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef]);
    message.extend_from_slice(&[0u8; 8]); // context
                                          // TargetInfo security buffer
    message.extend_from_slice(&(target_info.len() as u16).to_le_bytes());
    message.extend_from_slice(&(target_info.len() as u16).to_le_bytes());
    message.extend_from_slice(&48u32.to_le_bytes());
    message.extend_from_slice(target_info);
    message
}

fn credentials(auth_type: AuthType) -> NtlmCredentials<'static> {
    NtlmCredentials {
        username: "User",
        password: "Password",
        domain: "Domain",
        workstation: "WORKSTATION",
        auth_type,
    }
}

#[test]
fn nt_hash_matches_public_vector() {
    // MD4(UTF-16LE("Password")) 的公开已知向量。
    assert_eq!(
        hex(nt_password_hash("Password")),
        "a4f49c406510bdcab6824ee7c30fd852"
    );
}

fn hex(bytes: [u8; 16]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

#[test]
fn ntowf_v2_matches_ms_nlmp_vector() {
    // MS-NLMP 4.2.4.1.1：User/Domain/Password → NTOWFv2
    let nt_hash = nt_password_hash("Password");
    let value = ntowf_v2(&nt_hash, &credentials(AuthType::NtlmV2));
    assert_eq!(value.len(), 16);
    let hex: String = value.iter().map(|byte| format!("{byte:02x}")).collect();
    assert_eq!(hex, "0c868a403bfd7a93a3001ef22ef02e3f");
}

#[test]
fn type1_message_shape() {
    let message = type1_message();
    assert_eq!(&message[..8], SIGNATURE);
    assert_eq!(read_u32(&message, 8), 1);
    let flags = read_u32(&message, 12);
    assert_ne!(flags & FLAG_NTLM, 0);
    assert_ne!(flags & FLAG_UNICODE, 0);
    assert_eq!(message.len(), 40);
}

#[test]
fn parses_type2_challenge_and_target_info() {
    let parsed = parse_type2(&type2_bytes()).unwrap();
    assert_eq!(
        parsed.server_challenge,
        [0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef]
    );
    assert_eq!(parsed.flags, FLAGS_V2);
    assert!(parsed
        .target_info
        .windows(6)
        .any(|window| window == b"Domain"));
}

#[test]
fn type3_v1_has_consistent_security_buffers() {
    let type2 = parse_type2(&type2_bytes()).unwrap();
    let message = type3_message(&credentials(AuthType::NtlmV1), &type2, [0xff; 8], 0);
    assert_eq!(&message[..8], SIGNATURE);
    assert_eq!(read_u32(&message, 8), 3);
    // LM/NT response 长度固定 24
    assert_eq!(read_u16(&message, 12), 24);
    assert_eq!(read_u16(&message, 20), 24);
    // 每个安全缓冲的 offset+len 不越界
    for index in 0..6 {
        let base = 12 + index * 8;
        let length = read_u16(&message, base) as usize;
        let offset = read_u32(&message, base + 4) as usize;
        assert!(offset + length <= message.len());
    }
}

#[test]
fn type3_v2_response_structure() {
    let type2 = parse_type2(&type2_bytes()).unwrap();
    let message = type3_message(&credentials(AuthType::NtlmV2), &type2, [0xaa; 8], 12345);
    let nt_length = read_u16(&message, 20) as usize;
    let nt_offset = read_u32(&message, 24) as usize;
    let nt_response = &message[nt_offset..nt_offset + nt_length];
    // NTProofStr(16) + blob(至少 28 + target info + 4)
    assert_eq!(nt_response.len(), 16 + 32 + type2.target_info.len());
    assert_eq!(&nt_response[16..20], &[0x01, 0x01, 0x00, 0x00]);
    let timestamp = u64::from_le_bytes(nt_response[24..32].try_into().unwrap());
    assert_eq!(timestamp, 12345);
    assert_eq!(&nt_response[32..40], &[0xaa; 8]);
}

#[test]
fn spnego_encoding_and_scheme_selection() {
    let token = type1_message();
    let raw = authorization_header(
        &token,
        SpnegoEncoding::RawToken,
        NegotiateAuthScheme::Ntlm,
        true,
    );
    assert!(raw.starts_with("NTLM "));
    let der = authorization_header(
        &token,
        SpnegoEncoding::Der,
        NegotiateAuthScheme::Negotiate,
        true,
    );
    assert!(der.starts_with("Negotiate "));
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;
    let encoded = der.trim_start_matches("Negotiate ");
    let bytes = STANDARD.decode(encoded).unwrap();
    assert_eq!(bytes[0], 0x60);
}

//! SPNEGO（RFC 4178）最小实现：NegTokenInit/Resp 包装与 NTLMSSP 提取。

const SPNEGO_OID: &[u8] = &[0x06, 0x06, 0x2b, 0x06, 0x01, 0x05, 0x05, 0x02];
const NTLM_OID: &[u8] = &[
    0x06, 0x0a, 0x2b, 0x06, 0x01, 0x04, 0x01, 0x82, 0x37, 0x02, 0x02, 0x0a,
];

fn der_length(length: usize) -> Vec<u8> {
    if length < 0x80 {
        vec![length as u8]
    } else if length <= 0xff {
        vec![0x81, length as u8]
    } else {
        vec![0x82, (length >> 8) as u8, (length & 0xff) as u8]
    }
}

fn tlv(tag: u8, content: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(content.len() + 4);
    out.push(tag);
    out.extend_from_slice(&der_length(content.len()));
    out.extend_from_slice(content);
    out
}

/// NegTokenInit：包住第一个 NTLMSSP 令牌（Base64 前）。
pub fn wrap_neg_token_init(ntlm_token: &[u8]) -> Vec<u8> {
    let inner_oid = tlv(0xa0, NTLM_OID);
    let inner_token = tlv(0xa2, &tlv(0x04, ntlm_token));
    let mut mech_types = Vec::new();
    mech_types.extend_from_slice(&inner_oid);
    mech_types.extend_from_slice(&inner_token);
    let mech_list = tlv(0x30, &mech_types);
    let mut init = Vec::new();
    init.extend_from_slice(SPNEGO_OID);
    init.extend_from_slice(&tlv(0xa0, &mech_list));
    tlv(0x60, &init)
}

/// NegTokenResp：包住后续 NTLMSSP 令牌（Type3）。
pub fn wrap_neg_token_resp(ntlm_token: &[u8]) -> Vec<u8> {
    let response = tlv(0xa2, &tlv(0x04, ntlm_token));
    tlv(0xa1, &tlv(0x30, &response))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::network::auth::model::extract_ntlm_token;
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;

    #[test]
    fn init_wrapper_roundtrips_ntlm_token() {
        let token = b"NTLMSSP\0\x01\x00\x00\x00test";
        let wrapped = wrap_neg_token_init(token);
        assert_eq!(wrapped[0], 0x60);
        let encoded = STANDARD.encode(&wrapped);
        assert_eq!(extract_ntlm_token(&encoded).unwrap(), token.to_vec());
    }

    #[test]
    fn resp_wrapper_roundtrips_ntlm_token() {
        let token = b"NTLMSSP\0\x03\x00\x00\x00payload";
        let wrapped = wrap_neg_token_resp(token);
        assert_eq!(wrapped[0], 0xa1);
        let encoded = STANDARD.encode(&wrapped);
        assert_eq!(extract_ntlm_token(&encoded).unwrap(), token.to_vec());
    }

    #[test]
    fn long_tokens_use_long_form_length() {
        let token = vec![0u8; 300];
        let mut ntlm = b"NTLMSSP\0".to_vec();
        ntlm.extend_from_slice(&token);
        let wrapped = wrap_neg_token_init(&ntlm);
        let encoded = STANDARD.encode(&wrapped);
        assert_eq!(extract_ntlm_token(&encoded).unwrap(), ntlm);
    }
}

//! 编译期内置固定根 CA：证书与私钥随程序分发，所有安装共用同一张根证书。
//! 私钥对任何拿到二进制的人可见，只能用于授权测试设备。

use rcgen::KeyPair;

pub const CA_CERT_PEM: &str = include_str!("../../assets/ca/ca.crt.pem");
pub const CA_KEY_PEM: &str = include_str!("../../assets/ca/ca.key.pem");
/// 与 `openssl x509 -fingerprint -sha256` 输出一致（冒号分隔大写）。
pub const CERT_SHA256: &str =
    "8A:89:35:37:61:21:2D:90:B3:D6:7C:B7:F8:FE:C7:F1:A1:CD:3C:BE:43:5E:10:36:F6:9C:69:64:AF:F4:41:9A";
#[cfg(test)]
pub const SUBJECT_HASH_OLD: &str = "cdb97b66";

pub fn cert_der() -> Result<Vec<u8>, String> {
    let (_, pem) = x509_parser::pem::parse_x509_pem(CA_CERT_PEM.as_bytes())
        .map_err(|error| format!("failed to parse built-in CA PEM: {error}"))?;
    Ok(pem.contents)
}

pub fn is_builtin_cert(raw: &[u8]) -> bool {
    let Ok((_, pem)) = x509_parser::pem::parse_x509_pem(raw) else {
        return false;
    };
    let Ok(expected) = cert_der() else {
        return false;
    };
    pem.contents == expected
}

pub fn key_matches_builtin(key_pem: &str) -> bool {
    let Ok(pair) = KeyPair::from_pem(key_pem) else {
        return false;
    };
    let Ok(der) = cert_der() else {
        return false;
    };
    let Ok((_, cert)) = x509_parser::parse_x509_certificate(&der) else {
        return false;
    };
    pair.public_key_raw() == cert.public_key().subject_public_key.data.as_ref()
}

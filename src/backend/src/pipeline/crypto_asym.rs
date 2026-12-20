//! 公钥加解密：RSA（PKCS#1 v1.5 / OAEP）与 SM2（libsm，C1C2C3/C1C3C2 两种密文顺序）。

use rsa::pkcs1::{DecodeRsaPrivateKey, DecodeRsaPublicKey};
use rsa::pkcs8::{DecodePrivateKey, DecodePublicKey};
use rsa::{Oaep, Pkcs1v15Encrypt, RsaPrivateKey, RsaPublicKey};

use super::crypto_sym::KeyEncoding;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RsaPadding {
    Pkcs1v15,
    OaepSha1,
    OaepSha256,
}

impl RsaPadding {
    pub fn parse(name: &str) -> Option<Self> {
        match name {
            "rsa" | "rsa-pkcs1" => Some(Self::Pkcs1v15),
            "rsa-oaep-sha1" => Some(Self::OaepSha1),
            "rsa-oaep-sha256" => Some(Self::OaepSha256),
            _ => None,
        }
    }
}

/// SM2 密文分段顺序：libsm 原生输出 C1C2C3，新标准（GM/T 0009）常用 C1C3C2。
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Sm2CipherOrder {
    C1C2C3,
    #[default]
    C1C3C2,
}

impl Sm2CipherOrder {
    pub fn parse(name: &str) -> Self {
        match name {
            "c1c2c3" => Self::C1C2C3,
            _ => Self::C1C3C2,
        }
    }
}

/// 加载 RSA 公钥：PEM（PKCS#8/PKCS#1）或 Base64-DER / Hex-DER。
pub fn rsa_public_key(text: &str, encoding: KeyEncoding) -> Result<RsaPublicKey, String> {
    let trimmed = text.trim();
    if trimmed.starts_with("-----BEGIN") {
        return RsaPublicKey::from_public_key_pem(trimmed)
            .or_else(|_| RsaPublicKey::from_pkcs1_pem(trimmed))
            .map_err(|error| format!("RSA 公钥 PEM 解析失败: {error}"));
    }
    let der = encoding
        .decode(trimmed)
        .map_err(|error| format!("RSA 公钥解码失败: {error}"))?;
    RsaPublicKey::from_public_key_der(&der)
        .or_else(|_| RsaPublicKey::from_pkcs1_der(&der))
        .map_err(|error| format!("RSA 公钥 DER 解析失败: {error}"))
}

pub fn rsa_private_key(text: &str, encoding: KeyEncoding) -> Result<RsaPrivateKey, String> {
    let trimmed = text.trim();
    if trimmed.starts_with("-----BEGIN") {
        return RsaPrivateKey::from_pkcs8_pem(trimmed)
            .or_else(|_| RsaPrivateKey::from_pkcs1_pem(trimmed))
            .map_err(|error| format!("RSA 私钥 PEM 解析失败: {error}"));
    }
    let der = encoding
        .decode(trimmed)
        .map_err(|error| format!("RSA 私钥解码失败: {error}"))?;
    RsaPrivateKey::from_pkcs8_der(&der)
        .or_else(|_| RsaPrivateKey::from_pkcs1_der(&der))
        .map_err(|error| format!("RSA 私钥 DER 解析失败: {error}"))
}

pub fn rsa_encrypt(
    padding: RsaPadding,
    key: &RsaPublicKey,
    plaintext: &[u8],
) -> Result<Vec<u8>, String> {
    let mut rng = rand::thread_rng();
    let result = match padding {
        RsaPadding::Pkcs1v15 => key.encrypt(&mut rng, Pkcs1v15Encrypt, plaintext),
        RsaPadding::OaepSha1 => key.encrypt(&mut rng, Oaep::new::<sha1::Sha1>(), plaintext),
        RsaPadding::OaepSha256 => key.encrypt(&mut rng, Oaep::new::<sha2::Sha256>(), plaintext),
    };
    result.map_err(|error| format!("RSA 加密失败: {error}"))
}

pub fn rsa_decrypt(
    padding: RsaPadding,
    key: &RsaPrivateKey,
    ciphertext: &[u8],
) -> Result<Vec<u8>, String> {
    let result = match padding {
        RsaPadding::Pkcs1v15 => key.decrypt(Pkcs1v15Encrypt, ciphertext),
        RsaPadding::OaepSha1 => key.decrypt(Oaep::new::<sha1::Sha1>(), ciphertext),
        RsaPadding::OaepSha256 => key.decrypt(Oaep::new::<sha2::Sha256>(), ciphertext),
    };
    result.map_err(|error| format!("RSA 解密失败: {error}"))
}

/// SM2 公钥：hex/base64 的未压缩点字节（04 前缀，65 字节）。
pub fn sm2_encrypt(
    public_key_text: &str,
    encoding: KeyEncoding,
    order: Sm2CipherOrder,
    plaintext: &[u8],
) -> Result<Vec<u8>, String> {
    use libsm::sm2::encrypt::EncryptCtx;
    use libsm::sm2::signature::SigCtx;
    if plaintext.is_empty() {
        return Err("SM2 加密不支持空明文".to_string());
    }
    let raw = encoding
        .decode(public_key_text.trim())
        .map_err(|error| format!("SM2 公钥解码失败: {error}"))?;
    let ctx = SigCtx::new();
    let point = ctx
        .load_pubkey(&raw)
        .map_err(|error| format!("SM2 公钥解析失败（需要 04 前缀未压缩点）: {error:?}"))?;
    let encryptor = EncryptCtx::new(plaintext.len(), point);
    let cipher = encryptor
        .encrypt(plaintext)
        .map_err(|error| format!("SM2 加密失败: {error:?}"))?;
    Ok(match order {
        Sm2CipherOrder::C1C2C3 => cipher,
        Sm2CipherOrder::C1C3C2 => c1c2c3_to_c1c3c2(&cipher)?,
    })
}

/// SM2 私钥：hex/base64 的 32 字节标量。
pub fn sm2_decrypt(
    private_key_text: &str,
    encoding: KeyEncoding,
    order: Sm2CipherOrder,
    ciphertext: &[u8],
) -> Result<Vec<u8>, String> {
    use libsm::sm2::encrypt::DecryptCtx;
    use libsm::sm2::signature::SigCtx;
    let raw = encoding
        .decode(private_key_text.trim())
        .map_err(|error| format!("SM2 私钥解码失败: {error}"))?;
    let ctx = SigCtx::new();
    let secret = ctx
        .load_seckey(&raw)
        .map_err(|error| format!("SM2 私钥解析失败（需要 32 字节标量）: {error:?}"))?;
    let cipher = match order {
        Sm2CipherOrder::C1C2C3 => ciphertext.to_vec(),
        Sm2CipherOrder::C1C3C2 => c1c3c2_to_c1c2c3(ciphertext)?,
    };
    let klen = cipher
        .len()
        .checked_sub(65 + 32)
        .ok_or_else(|| "SM2 密文长度不足（至少 97 字节）".to_string())?;
    let decryptor = DecryptCtx::new(klen, secret);
    decryptor
        .decrypt(&cipher)
        .map_err(|error| format!("SM2 解密失败: {error:?}"))
}

fn c1c2c3_to_c1c3c2(cipher: &[u8]) -> Result<Vec<u8>, String> {
    if cipher.len() < 97 {
        return Err("SM2 密文长度不足（至少 97 字节）".to_string());
    }
    let (c1, rest) = cipher.split_at(65);
    let (c2, c3) = rest.split_at(rest.len() - 32);
    let mut output = Vec::with_capacity(cipher.len());
    output.extend_from_slice(c1);
    output.extend_from_slice(c3);
    output.extend_from_slice(c2);
    Ok(output)
}

fn c1c3c2_to_c1c2c3(cipher: &[u8]) -> Result<Vec<u8>, String> {
    if cipher.len() < 97 {
        return Err("SM2 密文长度不足（至少 97 字节）".to_string());
    }
    let (c1, rest) = cipher.split_at(65);
    let (c3, c2) = rest.split_at(32);
    let mut output = Vec::with_capacity(cipher.len());
    output.extend_from_slice(c1);
    output.extend_from_slice(c2);
    output.extend_from_slice(c3);
    Ok(output)
}

#[cfg(test)]
#[path = "crypto_asym_tests.rs"]
mod tests;

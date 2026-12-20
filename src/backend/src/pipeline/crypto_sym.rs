//! 对称加解密：AES-CBC/GCM 与 SM4-ECB/CBC，PKCS7 填充。

use aes_gcm::aead::Aead;
use aes_gcm::{Aes128Gcm, Aes256Gcm, KeyInit, Nonce};
use cipher::{BlockDecryptMut, BlockEncryptMut, KeyIvInit};

use super::builtin::{hex_decode, hex_encode};
use base64::engine::general_purpose::STANDARD;
use base64::Engine;

type Aes128CbcEnc = cbc::Encryptor<aes::Aes128>;
type Aes128CbcDec = cbc::Decryptor<aes::Aes128>;
type Aes192CbcEnc = cbc::Encryptor<aes::Aes192>;
type Aes192CbcDec = cbc::Decryptor<aes::Aes192>;
type Aes256CbcEnc = cbc::Encryptor<aes::Aes256>;
type Aes256CbcDec = cbc::Decryptor<aes::Aes256>;
type Sm4CbcEnc = cbc::Encryptor<sm4::Sm4>;
type Sm4CbcDec = cbc::Decryptor<sm4::Sm4>;
type Sm4EcbEnc = ecb::Encryptor<sm4::Sm4>;
type Sm4EcbDec = ecb::Decryptor<sm4::Sm4>;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SymAlgorithm {
    Aes128Cbc,
    Aes192Cbc,
    Aes256Cbc,
    Aes128Gcm,
    Aes256Gcm,
    Sm4Ecb,
    Sm4Cbc,
}

impl SymAlgorithm {
    pub fn parse(name: &str) -> Option<Self> {
        match name {
            "aes-128-cbc" => Some(Self::Aes128Cbc),
            "aes-192-cbc" => Some(Self::Aes192Cbc),
            "aes-256-cbc" => Some(Self::Aes256Cbc),
            "aes-128-gcm" => Some(Self::Aes128Gcm),
            "aes-256-gcm" => Some(Self::Aes256Gcm),
            "sm4-ecb" => Some(Self::Sm4Ecb),
            "sm4-cbc" => Some(Self::Sm4Cbc),
            _ => None,
        }
    }

    pub fn key_len(self) -> usize {
        match self {
            Self::Aes128Cbc | Self::Aes128Gcm | Self::Sm4Ecb | Self::Sm4Cbc => 16,
            Self::Aes192Cbc => 24,
            Self::Aes256Cbc | Self::Aes256Gcm => 32,
        }
    }

    /// 所需 IV/nonce 长度；ECB 不需要。
    pub fn iv_len(self) -> Option<usize> {
        match self {
            Self::Aes128Gcm | Self::Aes256Gcm => Some(12),
            Self::Sm4Ecb => None,
            _ => Some(16),
        }
    }

    pub fn is_gcm(self) -> bool {
        matches!(self, Self::Aes128Gcm | Self::Aes256Gcm)
    }
}

/// 密钥/IV 材料的文本编码。
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum KeyEncoding {
    /// 直接取字符串 UTF-8 字节（长度必须恰好匹配）。
    #[default]
    Utf8,
    Hex,
    Base64,
}

impl KeyEncoding {
    pub fn parse(name: &str) -> Self {
        match name {
            "hex" => Self::Hex,
            "base64" => Self::Base64,
            _ => Self::Utf8,
        }
    }

    pub fn decode(self, text: &str) -> Result<Vec<u8>, String> {
        match self {
            Self::Utf8 => Ok(text.as_bytes().to_vec()),
            Self::Hex => hex_decode(text.as_bytes()),
            Self::Base64 => STANDARD
                .decode(text.trim())
                .map_err(|error| format!("base64 解码失败: {error}")),
        }
    }
}

/// 节点输入输出字节的文本编码（raw = 原样字节）。
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum DataEncoding {
    #[default]
    Raw,
    Hex,
    Base64,
}

impl DataEncoding {
    pub fn parse(name: &str) -> Self {
        match name {
            "hex" => Self::Hex,
            "base64" => Self::Base64,
            _ => Self::Raw,
        }
    }

    pub fn decode(self, text: &str) -> Result<Vec<u8>, String> {
        match self {
            Self::Raw => Ok(text.as_bytes().to_vec()),
            Self::Hex => hex_decode(text.as_bytes()),
            Self::Base64 => STANDARD
                .decode(text.trim())
                .map_err(|error| format!("base64 解码失败: {error}")),
        }
    }

    pub fn encode(self, bytes: &[u8]) -> Result<String, String> {
        match self {
            Self::Raw => String::from_utf8(bytes.to_vec())
                .map_err(|_| "结果不是合法 UTF-8，请改用 hex/base64 输出编码".to_string()),
            Self::Hex => Ok(hex_encode(bytes)),
            Self::Base64 => Ok(STANDARD.encode(bytes)),
        }
    }
}

pub fn sym_encrypt(
    algorithm: SymAlgorithm,
    key: &[u8],
    iv: &[u8],
    plaintext: &[u8],
) -> Result<Vec<u8>, String> {
    check_key_iv(algorithm, key, iv)?;
    if algorithm.is_gcm() {
        return match algorithm {
            SymAlgorithm::Aes128Gcm => gcm_encrypt::<Aes128Gcm>(key, iv, plaintext),
            SymAlgorithm::Aes256Gcm => gcm_encrypt::<Aes256Gcm>(key, iv, plaintext),
            _ => unreachable!(),
        };
    }
    match algorithm {
        SymAlgorithm::Aes128Cbc => {
            Ok(Aes128CbcEnc::new(key.into(), iv.into())
                .encrypt_padded_vec_mut::<cipher::block_padding::Pkcs7>(plaintext))
        }
        SymAlgorithm::Aes192Cbc => {
            Ok(Aes192CbcEnc::new(key.into(), iv.into())
                .encrypt_padded_vec_mut::<cipher::block_padding::Pkcs7>(plaintext))
        }
        SymAlgorithm::Aes256Cbc => {
            Ok(Aes256CbcEnc::new(key.into(), iv.into())
                .encrypt_padded_vec_mut::<cipher::block_padding::Pkcs7>(plaintext))
        }
        SymAlgorithm::Sm4Cbc => {
            Ok(Sm4CbcEnc::new(key.into(), iv.into())
                .encrypt_padded_vec_mut::<cipher::block_padding::Pkcs7>(plaintext))
        }
        SymAlgorithm::Sm4Ecb => Ok(Sm4EcbEnc::new(key.into())
            .encrypt_padded_vec_mut::<cipher::block_padding::Pkcs7>(plaintext)),
        _ => unreachable!(),
    }
}

pub fn sym_decrypt(
    algorithm: SymAlgorithm,
    key: &[u8],
    iv: &[u8],
    ciphertext: &[u8],
) -> Result<Vec<u8>, String> {
    check_key_iv(algorithm, key, iv)?;
    if algorithm.is_gcm() {
        return match algorithm {
            SymAlgorithm::Aes128Gcm => gcm_decrypt::<Aes128Gcm>(key, iv, ciphertext),
            SymAlgorithm::Aes256Gcm => gcm_decrypt::<Aes256Gcm>(key, iv, ciphertext),
            _ => unreachable!(),
        };
    }
    let result = match algorithm {
        SymAlgorithm::Aes128Cbc => {
            Aes128CbcDec::new(key.into(), iv.into())
                .decrypt_padded_vec_mut::<cipher::block_padding::Pkcs7>(ciphertext)
        }
        SymAlgorithm::Aes192Cbc => {
            Aes192CbcDec::new(key.into(), iv.into())
                .decrypt_padded_vec_mut::<cipher::block_padding::Pkcs7>(ciphertext)
        }
        SymAlgorithm::Aes256Cbc => {
            Aes256CbcDec::new(key.into(), iv.into())
                .decrypt_padded_vec_mut::<cipher::block_padding::Pkcs7>(ciphertext)
        }
        SymAlgorithm::Sm4Cbc => Sm4CbcDec::new(key.into(), iv.into())
            .decrypt_padded_vec_mut::<cipher::block_padding::Pkcs7>(ciphertext),
        SymAlgorithm::Sm4Ecb => Sm4EcbDec::new(key.into())
            .decrypt_padded_vec_mut::<cipher::block_padding::Pkcs7>(ciphertext),
        _ => unreachable!(),
    };
    result.map_err(|error| format!("解密失败（密文或密钥不匹配）: {error}"))
}

fn gcm_encrypt<A>(key: &[u8], nonce: &[u8], plaintext: &[u8]) -> Result<Vec<u8>, String>
where
    A: KeyInit + Aead,
{
    let cipher = A::new_from_slice(key).map_err(|error| format!("GCM 密钥无效: {error}"))?;
    cipher
        .encrypt(Nonce::from_slice(nonce), plaintext)
        .map_err(|_| "GCM 加密失败".to_string())
}

fn gcm_decrypt<A>(key: &[u8], nonce: &[u8], ciphertext: &[u8]) -> Result<Vec<u8>, String>
where
    A: KeyInit + Aead,
{
    let cipher = A::new_from_slice(key).map_err(|error| format!("GCM 密钥无效: {error}"))?;
    cipher
        .decrypt(Nonce::from_slice(nonce), ciphertext)
        .map_err(|_| "GCM 解密失败（密文或密钥不匹配）".to_string())
}

fn check_key_iv(algorithm: SymAlgorithm, key: &[u8], iv: &[u8]) -> Result<(), String> {
    let expected_key = algorithm.key_len();
    if key.len() != expected_key {
        return Err(format!(
            "密钥长度 {} 字节，要求 {expected_key} 字节",
            key.len()
        ));
    }
    if let Some(expected_iv) = algorithm.iv_len() {
        if iv.len() != expected_iv {
            return Err(format!(
                "IV 长度 {} 字节，要求 {expected_iv} 字节",
                iv.len()
            ));
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "crypto_sym_tests.rs"]
mod tests;

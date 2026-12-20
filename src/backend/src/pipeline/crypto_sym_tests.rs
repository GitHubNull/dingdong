use super::*;

#[test]
fn aes_128_cbc_roundtrip() {
    let key = b"0123456789abcdef";
    let iv = b"fedcba9876543210";
    let plaintext = "叮咚 pipeline 应用层加密测试";
    let cipher = sym_encrypt(SymAlgorithm::Aes128Cbc, key, iv, plaintext.as_bytes()).unwrap();
    let back = sym_decrypt(SymAlgorithm::Aes128Cbc, key, iv, &cipher).unwrap();
    assert_eq!(back, plaintext.as_bytes());
}

#[test]
fn aes_256_cbc_matches_nist_style_vector() {
    // NIST CBC-AES256 已知向量（单块，无填充场景用 PKCS7 需满块——此处验证加解密一致性
    // 与密文前缀等于官方向量块）。
    let key =
        hex_decode(b"603deb1015ca71be2b73aef0857d77811f352c073b6108d72d9810a30914dff4").unwrap();
    let iv = hex_decode(b"000102030405060708090a0b0c0d0e0f").unwrap();
    let plaintext = hex_decode(b"6bc1bee22e409f96e93d7e117393172a").unwrap();
    let cipher = sym_encrypt(SymAlgorithm::Aes256Cbc, &key, &iv, &plaintext).unwrap();
    assert!(cipher.starts_with(&hex_decode(b"f58c4c04d6e5f1ba779eabfb5f7bfbd6").unwrap()));
}

#[test]
fn aes_gcm_roundtrip_and_tag_tamper_fails() {
    let key = [7u8; 16];
    let nonce = [9u8; 12];
    let cipher = sym_encrypt(SymAlgorithm::Aes128Gcm, &key, &nonce, b"payload").unwrap();
    assert_eq!(
        sym_decrypt(SymAlgorithm::Aes128Gcm, &key, &nonce, &cipher).unwrap(),
        b"payload"
    );
    let mut tampered = cipher.clone();
    let last = tampered.len() - 1;
    tampered[last] ^= 1;
    assert!(sym_decrypt(SymAlgorithm::Aes128Gcm, &key, &nonce, &tampered).is_err());
}

#[test]
fn sm4_ecb_matches_gbt32907_vector() {
    // GB/T 32907-2016 附录 A 官方测试向量。
    let key = hex_decode(b"0123456789abcdeffedcba9876543210").unwrap();
    let plaintext = hex_decode(b"0123456789abcdeffedcba9876543210").unwrap();
    let cipher = sym_encrypt(SymAlgorithm::Sm4Ecb, &key, &[], &plaintext).unwrap();
    // 官方向量无填充：密文首块须等于 681edf34d206965e86b3e94f536e4246。
    assert!(cipher.starts_with(&hex_decode(b"681edf34d206965e86b3e94f536e4246").unwrap()));
    let back = sym_decrypt(SymAlgorithm::Sm4Ecb, &key, &[], &cipher).unwrap();
    assert_eq!(back, plaintext);
}

#[test]
fn sm4_cbc_roundtrip() {
    let key = [0x31u8; 16];
    let iv = [0x32u8; 16];
    let cipher = sym_encrypt(SymAlgorithm::Sm4Cbc, &key, &iv, b"guomi sm4 cbc").unwrap();
    assert_eq!(
        sym_decrypt(SymAlgorithm::Sm4Cbc, &key, &iv, &cipher).unwrap(),
        b"guomi sm4 cbc"
    );
}

#[test]
fn key_length_validation() {
    assert!(sym_encrypt(SymAlgorithm::Aes256Cbc, b"short", &[0u8; 16], b"x").is_err());
    assert!(sym_encrypt(SymAlgorithm::Aes128Cbc, &[0u8; 16], &[0u8; 8], b"x").is_err());
}

use super::super::builtin::hex_decode;

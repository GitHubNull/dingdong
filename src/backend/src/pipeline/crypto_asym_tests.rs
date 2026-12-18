use super::super::crypto_sym::KeyEncoding;
use super::*;

#[test]
fn rsa_pkcs1_roundtrip() {
    let mut rng = rand::thread_rng();
    let private = rsa::RsaPrivateKey::new(&mut rng, 2048).unwrap();
    let public = rsa::RsaPublicKey::from(&private);
    use rsa::pkcs8::{EncodePrivateKey, EncodePublicKey, LineEnding};
    let private_pem = private.to_pkcs8_pem(LineEnding::LF).unwrap();
    let public_pem = public.to_public_key_pem(LineEnding::LF).unwrap();

    let parsed_public = rsa_public_key(&public_pem, KeyEncoding::Utf8).unwrap();
    let cipher = rsa_encrypt(RsaPadding::Pkcs1v15, &parsed_public, b"hello dingdong").unwrap();
    let parsed_private = rsa_private_key(&private_pem, KeyEncoding::Utf8).unwrap();
    let back = rsa_decrypt(RsaPadding::Pkcs1v15, &parsed_private, &cipher).unwrap();
    assert_eq!(back, b"hello dingdong");
}

#[test]
fn rsa_oaep_sha256_roundtrip() {
    let mut rng = rand::thread_rng();
    let private = rsa::RsaPrivateKey::new(&mut rng, 2048).unwrap();
    let public = rsa::RsaPublicKey::from(&private);
    use rsa::pkcs1::{EncodeRsaPrivateKey, EncodeRsaPublicKey};
    use rsa::pkcs8::LineEnding;
    let private_pem = private.to_pkcs1_pem(LineEnding::LF).unwrap();
    let public_der = public.to_pkcs1_der().unwrap();

    let parsed_public = rsa_public_key(
        &super::super::builtin::hex_encode(public_der.as_bytes()),
        KeyEncoding::Hex,
    )
    .unwrap();
    let cipher = rsa_encrypt(RsaPadding::OaepSha256, &parsed_public, b"oaep").unwrap();
    let parsed_private = rsa_private_key(&private_pem, KeyEncoding::Utf8).unwrap();
    assert_eq!(
        rsa_decrypt(RsaPadding::OaepSha256, &parsed_private, &cipher).unwrap(),
        b"oaep"
    );
}

#[test]
fn sm2_roundtrip_both_orders() {
    use libsm::sm2::signature::SigCtx;
    let ctx = SigCtx::new();
    let (point, secret) = ctx.new_keypair().unwrap();
    let public_hex =
        super::super::builtin::hex_encode(&ctx.serialize_pubkey(&point, false).unwrap());
    let secret_hex = super::super::builtin::hex_encode(&ctx.serialize_seckey(&secret).unwrap());

    for order in [Sm2CipherOrder::C1C2C3, Sm2CipherOrder::C1C3C2] {
        let cipher = sm2_encrypt(&public_hex, KeyEncoding::Hex, order, b"sm2 guomi").unwrap();
        let back = sm2_decrypt(&secret_hex, KeyEncoding::Hex, order, &cipher).unwrap();
        assert_eq!(back, b"sm2 guomi");
    }
}

#[test]
fn sm2_c1c3c2_layout() {
    use libsm::sm2::signature::SigCtx;
    let ctx = SigCtx::new();
    let (point, _) = ctx.new_keypair().unwrap();
    let public_hex =
        super::super::builtin::hex_encode(&ctx.serialize_pubkey(&point, false).unwrap());
    let cipher = sm2_encrypt(
        &public_hex,
        KeyEncoding::Hex,
        Sm2CipherOrder::C1C3C2,
        b"abc",
    )
    .unwrap();
    // C1(65) + C3(32) + C2(3) = 100 字节，C1 以 0x04 开头。
    assert_eq!(cipher.len(), 100);
    assert_eq!(cipher[0], 0x04);
}

#[test]
fn sm2_encrypt_rejects_empty_plaintext() {
    // libsm 对空明文会在 XOR 阶段越界 panic：入口拒绝，引擎 fail-open 而非崩溃。
    use libsm::sm2::signature::SigCtx;
    let ctx = SigCtx::new();
    let (point, _) = ctx.new_keypair().unwrap();
    let public_hex =
        super::super::builtin::hex_encode(&ctx.serialize_pubkey(&point, false).unwrap());
    let error =
        sm2_encrypt(&public_hex, KeyEncoding::Hex, Sm2CipherOrder::C1C3C2, b"").unwrap_err();
    assert!(error.contains("空明文"));
}

#[test]
fn sm2_rejects_bad_key() {
    assert!(sm2_encrypt("zzzz", KeyEncoding::Hex, Sm2CipherOrder::C1C3C2, b"x").is_err());
    assert!(sm2_decrypt(
        "0011",
        KeyEncoding::Hex,
        Sm2CipherOrder::C1C3C2,
        &[0u8; 100]
    )
    .is_err());
}

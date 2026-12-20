use super::*;

#[test]
fn base64_roundtrip() {
    let encoded = encode(CodecKind::Base64, "hello 叮咚".as_bytes()).unwrap();
    assert_eq!(
        decode(CodecKind::Base64, &encoded).unwrap(),
        "hello 叮咚".as_bytes()
    );
}

#[test]
fn hex_roundtrip_and_case() {
    assert_eq!(encode(CodecKind::Hex, &[0xde, 0xad]).unwrap(), b"dead");
    assert_eq!(decode(CodecKind::Hex, b"DEAD").unwrap(), vec![0xde, 0xad]);
    assert!(decode(CodecKind::Hex, b"abc").is_err());
}

#[test]
fn url_roundtrip() {
    let encoded = encode(CodecKind::Url, "a=b&c=中".as_bytes()).unwrap();
    assert_eq!(
        decode(CodecKind::Url, &encoded).unwrap(),
        "a=b&c=中".as_bytes()
    );
}

#[test]
fn gzip_zlib_deflate_brotli_zstd_roundtrips() {
    let payload = b"compress me please, compress me please";
    for kind in [
        CodecKind::Gzip,
        CodecKind::Zlib,
        CodecKind::Deflate,
        CodecKind::Brotli,
        CodecKind::Zstd,
    ] {
        let compressed = encode(kind, payload).unwrap();
        assert_ne!(compressed, payload);
        assert_eq!(decode(kind, &compressed).unwrap(), payload);
    }
}

#[test]
fn html_and_unicode_roundtrip() {
    let text = "<b>&'中'</b>";
    assert_eq!(
        decode(
            CodecKind::Html,
            &encode(CodecKind::Html, text.as_bytes()).unwrap()
        )
        .unwrap(),
        text.as_bytes()
    );
    assert_eq!(
        decode(
            CodecKind::Unicode,
            &encode(CodecKind::Unicode, text.as_bytes()).unwrap()
        )
        .unwrap(),
        text.as_bytes()
    );
    assert_eq!(
        encode(CodecKind::Unicode, "中".as_bytes()).unwrap(),
        b"\\u4e2d"
    );
}

#[test]
fn html_unescape_supports_numeric_entities_and_single_pass() {
    let decoded = decode(
        CodecKind::Html,
        b"{&#34;ok&#34;:&#34;&lt;a&gt;&#x22;&#39;&amp;lt;&#x1F600;",
    )
    .unwrap();
    assert_eq!(
        String::from_utf8(decoded).unwrap(),
        "{\"ok\":\"<a>\"'&lt;\u{1F600}"
    );
    let untouched = decode(CodecKind::Html, b"&#xZZ; &#99999999; &#0; &unknown; &amp").unwrap();
    assert_eq!(
        String::from_utf8(untouched).unwrap(),
        "&#xZZ; &#99999999; &#0; &unknown; &amp"
    );
}

#[test]
fn unicode_non_bmp_roundtrip_with_surrogate_pairs() {
    // 非 BMP 字符（emoji）编码为 UTF-16 代理对，解码时合并，往返无损。
    let text = "a中😀🎉b";
    let encoded = encode(CodecKind::Unicode, text.as_bytes()).unwrap();
    assert_eq!(encoded, b"a\\u4e2d\\ud83d\\ude00\\ud83c\\udf89b");
    assert_eq!(
        decode(CodecKind::Unicode, &encoded).unwrap(),
        text.as_bytes()
    );
    // 解码端遇到成对代理序列也按非 BMP 合并。
    assert_eq!(
        decode(CodecKind::Unicode, b"\\ud83d\\ude00").unwrap(),
        "😀".as_bytes()
    );
}

#[test]
fn base64url_decode_tolerates_padding() {
    // 部分产出方会给 base64url 补 = 填充：剥尾部填充后按 NO_PAD 解码。
    let encoded = encode(CodecKind::Base64Url, b"hello").unwrap();
    let mut padded = encoded.clone();
    padded.extend_from_slice(b"=");
    assert_eq!(decode(CodecKind::Base64Url, &padded).unwrap(), b"hello");
    assert_eq!(decode(CodecKind::Base64Url, &encoded).unwrap(), b"hello");
}

#[test]
fn hash_vectors() {
    assert_eq!(
        hex_encode(&hash(HashKind::Md5, b"abc")),
        "900150983cd24fb0d6963f7d28e17f72"
    );
    assert_eq!(
        hex_encode(&hash(HashKind::Sha1, b"abc")),
        "a9993e364706816aba3e25717850c26c9cd0d89d"
    );
    assert_eq!(
        hex_encode(&hash(HashKind::Sha256, b"abc")),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    // GB/T 32905-2016 官方 SM3 向量："abc"
    assert_eq!(
        hex_encode(&hash(HashKind::Sm3, b"abc")),
        "66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0"
    );
}

#[test]
fn codec_parse_rejects_unknown() {
    assert!(CodecKind::parse("rot13").is_err());
    assert!(HashKind::parse("crc32").is_err());
}

#[test]
fn compressed_decode_rejects_decompression_bomb() {
    let bomb = vec![0u8; MAX_DECOMPRESS_BYTES + 1024];
    for kind in [CodecKind::Gzip, CodecKind::Brotli, CodecKind::Zstd] {
        let compressed = encode(kind, &bomb).unwrap();
        let error = decode(kind, &compressed).unwrap_err();
        assert!(error.contains("上限"), "{kind:?}: {error}");
    }
}

//! 相似度引擎测试：四类路由、降级、二进制长度比、噪声归一化。

use super::noise_filter;
use super::similarity::{similarity, ContentKind};

#[test]
fn identical_bodies_one() {
    assert_eq!(similarity(b"abc", b"abc", None), 1.0);
}

#[test]
fn empty_vs_nonempty_zero() {
    assert_eq!(similarity(b"", b"abc", None), 0.0);
    assert_eq!(similarity(b"abc", b"", None), 0.0);
}

#[test]
fn json_order_insensitive() {
    let a = br#"{"a":1,"b":{"c":2}}"#;
    let b = br#"{"b":{"c":2},"a":1}"#;
    let score = similarity(a, b, Some("application/json"));
    assert!(score > 0.99, "字段顺序无关应高度相似，实际 {score}");
}

#[test]
fn json_different_values_lower_score() {
    let a = br#"{"a":1,"b":2}"#;
    let b = br#"{"a":1,"b":3}"#;
    let score = similarity(a, b, Some("application/json"));
    assert!(score < 1.0 && score > 0.5, "值部分不同，实际 {score}");
}

#[test]
fn json_timestamp_noise_normalized() {
    let a = br#"{"data":"ok","ts":"2024-01-15T10:30:00Z"}"#;
    let b = br#"{"data":"ok","ts":"2025-06-20T08:00:00Z"}"#;
    let score = similarity(a, b, Some("application/json"));
    assert!(score > 0.95, "时间戳噪声应被归一化，实际 {score}");
}

#[test]
fn invalid_json_falls_back_to_jaccard() {
    let a = b"{broken json !!!";
    let b = b"{broken json !!! different tail here now";
    let score = similarity(a, b, Some("application/json"));
    assert!((0.0..1.0).contains(&score), "降级 Jaccard，实际 {score}");
}

#[test]
fn xml_similarity() {
    let a = b"<root><user><id>1</id></user></root>";
    let b = b"<root><user><id>1</id></user></root>";
    let score = similarity(a, b, Some("application/xml"));
    assert_eq!(score, 1.0);
    let c = b"<root><user><id>2</id></user></root>";
    let lower = similarity(a, c, Some("application/xml"));
    // 结构完全相同（1.0）+ 值完全不同（0.0）→ 0.5
    assert!((0.5..1.0).contains(&lower), "值差异，实际 {lower}");
}

#[test]
fn text_jaccard_partial() {
    let a = b"the quick brown fox jumps over the lazy dog";
    let b = b"the quick brown fox jumps over the lazy cat";
    let score = similarity(a, b, Some("text/plain"));
    assert!(score > 0.8, "大部分相同的文本应高相似，实际 {score}");
}

#[test]
fn binary_length_ratio() {
    let a = vec![0u8; 80];
    let b = vec![1u8; 100];
    let score = similarity(&a, &b, Some("application/octet-stream"));
    assert!((score - 0.8).abs() < 0.01, "长度比 0.8，实际 {score}");
}

#[test]
fn sniff_detects_kinds() {
    // JSON 嗅探（无 header 与显式 header 结果一致）
    let sniffed = super::similarity::similarity(br#"{"a":1}"#, br#"{"a":2}"#, None);
    let explicit = similarity(br#"{"a":1}"#, br#"{"a":2}"#, Some("application/json"));
    assert!((sniffed - explicit).abs() < f64::EPSILON);
    // XML 嗅探（无 header）
    let score = similarity(b"<a>1</a>", b"<a>1</a>", None);
    assert_eq!(score, 1.0);
    let kind = super::similarity::detect(None, "<html><body>x</body></html>");
    assert_eq!(kind, ContentKind::Html);
}

#[test]
fn noise_filter_patterns() {
    let text = r#"{"id":"550e8400-e29b-41d4-a716-446655440000","ts":1699000000000,"hash":"d41d8cd98f00b204e9800998ecf8427e"}"#;
    let normalized = noise_filter::normalize(text);
    assert!(normalized.contains("__NOISE__"));
    assert!(!normalized.contains("550e8400"));
    assert!(!normalized.contains("1699000000000"));
    assert!(!normalized.contains("d41d8cd98f00"));
}

#[test]
fn noise_filter_jwt_and_dates() {
    let normalized = noise_filter::normalize(
        "token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0wS_NFgz_DDMOK9DlHGd2qxfY date=2024-01-15",
    );
    assert!(normalized.contains("__NOISE__"));
    assert!(!normalized.contains("eyJhbGci"));
    assert!(!normalized.contains("2024-01-15"));
}

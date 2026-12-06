//! 动态值噪声归一化：把时间戳/UUID/JWT 等易变内容统一替换为占位符，
//! 降低相似度判决误报。对标 repeaterManger NoiseFilter。

use std::sync::OnceLock;

use regex::Regex;

/// 归一化占位符。
pub const NOISE_PLACEHOLDER: &str = "__NOISE__";

struct NoisePattern {
    regex: Regex,
    replacement: &'static str,
}

static PATTERNS: OnceLock<Vec<NoisePattern>> = OnceLock::new();

fn patterns() -> &'static [NoisePattern] {
    PATTERNS.get_or_init(|| {
        vec![
            // ISO 8601 时间：2024-01-15T10:30:00.123Z / +08:00
            pattern(r"\d{4}-\d{2}-\d{2}[Tt ]\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:?\d{2})?"),
            // 日期：2024-01-15、2024/01/15、15-01-2024
            pattern(r"\d{4}[-/]\d{1,2}[-/]\d{1,2}"),
            pattern(r"\d{1,2}[-/]\d{1,2}[-/]\d{4}"),
            // 时刻：10:30:00 / 10:30:00.123
            pattern(r"\b\d{1,2}:\d{2}:\d{2}(\.\d+)?\b"),
            // 13 位毫秒时间戳
            pattern(r"\b1\d{12}\b"),
            // 10 位秒级时间戳（2015-2033 epoch 范围）
            pattern(r"\b1[5-9]\d{8}\b"),
            // UUID
            pattern(r"(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b"),
            // JWT（三段 Base64URL）
            pattern(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b"),
            // hex32（MD5 类）
            pattern(r"(?i)\b[0-9a-f]{32}\b"),
            // hex40（SHA1 类）
            pattern(r"(?i)\b[0-9a-f]{40}\b"),
            // hex64（SHA256 类）
            pattern(r"(?i)\b[0-9a-f]{64}\b"),
            // 长 Base64 串（≥40 字符）
            pattern(r"\b[A-Za-z0-9+/]{40,}={0,2}\b"),
        ]
    })
}

fn pattern(source: &str) -> NoisePattern {
    NoisePattern {
        regex: Regex::new(source).expect("内置噪声正则必须合法"),
        replacement: NOISE_PLACEHOLDER,
    }
}

/// 把文本中的动态值归一化为占位符。
pub fn normalize(text: &str) -> String {
    let mut output = text.to_string();
    for item in patterns() {
        output = item
            .regex
            .replace_all(&output, item.replacement)
            .into_owned();
    }
    output
}

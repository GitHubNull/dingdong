//! 环境变量自动更新取值：UUID、时间戳、随机数/文本与十进制自增。
//! 自增支持任意精度十进制字符串（对应参考实现的 BigDecimal + 1）。

use rand::Rng;

use super::sha1::sha1_hex;

pub fn timestamp_ms() -> String {
    chrono::Utc::now().timestamp_millis().to_string()
}

pub fn sha1_of_timestamp() -> String {
    sha1_hex(timestamp_ms().as_bytes())
}

pub fn random_number(length: usize) -> String {
    let mut rng = rand::thread_rng();
    (0..length)
        .map(|_| char::from(b'0' + rng.gen_range(0..10u8)))
        .collect()
}

pub fn random_text(length: usize) -> String {
    let mut rng = rand::thread_rng();
    (0..length)
        .map(|_| char::from(b'a' + rng.gen_range(0..26u8)))
        .collect()
}

/// 严格十进制数字（可选正负号、可选小数部分），不接受指数与空白中间字符。
pub fn is_decimal(text: &str) -> bool {
    parse_decimal(text).is_some()
}

/// 十进制字符串加 1，保留输入的小数位宽（与 BigDecimal 语义一致）。
pub fn decimal_add_one(text: &str) -> Option<String> {
    let parsed = parse_decimal(text)?;
    let negative = parsed.negative && !parsed.is_zero();
    let frac = parsed.frac;
    let has_dot = parsed.has_dot;
    let integer = parsed.integer;
    if !negative {
        let next = add_one_digits(&integer);
        return Some(assemble(&next, &frac, has_dot));
    }
    if frac.is_empty() || frac.bytes().all(|b| b == b'0') {
        // 负整数（或负的 x.0）：-(n - 1)
        let magnitude = if integer == "0" {
            "0".to_string()
        } else {
            sub_one_digits(integer.as_str())
        };
        return Some(assemble_signed(
            &magnitude,
            &frac,
            has_dot,
            magnitude != "0",
        ));
    }
    if integer == "0" {
        // -0.frac + 1 = 0.(10^scale - frac)
        let result = complement_frac(&frac);
        return Some(format!("0.{result}"));
    }
    let next_int = sub_one_digits(integer.as_str());
    Some(assemble_signed(&next_int, &frac, has_dot, true))
}

struct ParsedDecimal {
    negative: bool,
    integer: String,
    frac: String,
    has_dot: bool,
}

impl ParsedDecimal {
    fn is_zero(&self) -> bool {
        self.integer == "0" && self.frac.bytes().all(|b| b == b'0')
    }
}

fn parse_decimal(text: &str) -> Option<ParsedDecimal> {
    let trimmed = text.trim();
    let (negative, rest) = match trimmed.strip_prefix('-') {
        Some(rest) => (true, rest),
        None => (false, trimmed.strip_prefix('+').unwrap_or(trimmed)),
    };
    if rest.is_empty() {
        return None;
    }
    let (whole, frac, has_dot) = match rest.split_once('.') {
        Some((whole, frac)) => (whole, frac, true),
        None => (rest, "", false),
    };
    if has_dot && (frac.is_empty() || frac.contains('.')) {
        return None;
    }
    if whole.is_empty() && frac.is_empty() {
        return None;
    }
    if !whole.bytes().all(|b| b.is_ascii_digit()) || !frac.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let integer = whole.trim_start_matches('0');
    let integer = if integer.is_empty() {
        "0".to_string()
    } else {
        integer.to_string()
    };
    Some(ParsedDecimal {
        negative,
        integer,
        frac: frac.to_string(),
        has_dot,
    })
}

fn add_one_digits(digits: &str) -> String {
    let mut bytes = digits.as_bytes().to_vec();
    let mut index = bytes.len();
    loop {
        if index == 0 {
            bytes.insert(0, b'1');
            break;
        }
        index -= 1;
        if bytes[index] == b'9' {
            bytes[index] = b'0';
        } else {
            bytes[index] += 1;
            break;
        }
    }
    String::from_utf8(bytes).unwrap_or_default()
}

fn sub_one_digits(digits: &str) -> String {
    let mut bytes = digits.as_bytes().to_vec();
    let mut index = bytes.len();
    while index > 0 {
        index -= 1;
        if bytes[index] == b'0' {
            bytes[index] = b'9';
        } else {
            bytes[index] -= 1;
            break;
        }
    }
    let text = String::from_utf8(bytes).unwrap_or_default();
    let trimmed = text.trim_start_matches('0');
    if trimmed.is_empty() {
        "0".to_string()
    } else {
        trimmed.to_string()
    }
}

fn complement_frac(frac: &str) -> String {
    let mut digits: Vec<u8> = frac.bytes().map(|b| b'9' - (b - b'0')).collect();
    let mut index = digits.len();
    loop {
        if index == 0 {
            digits.insert(0, b'1');
            break;
        }
        index -= 1;
        if digits[index] == b'9' {
            digits[index] = b'0';
        } else {
            digits[index] += 1;
            break;
        }
    }
    String::from_utf8(digits).unwrap_or_default()
}

fn assemble(integer: &str, frac: &str, has_dot: bool) -> String {
    if has_dot && !frac.is_empty() {
        format!("{integer}.{frac}")
    } else {
        integer.to_string()
    }
}

fn assemble_signed(integer: &str, frac: &str, has_dot: bool, negative: bool) -> String {
    let sign = if negative { "-" } else { "" };
    format!("{sign}{}", assemble(integer, frac, has_dot))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decimal_add_one_handles_integers_and_carry() {
        assert_eq!(decimal_add_one("0").as_deref(), Some("1"));
        assert_eq!(decimal_add_one("1").as_deref(), Some("2"));
        assert_eq!(decimal_add_one("99").as_deref(), Some("100"));
        assert_eq!(decimal_add_one("007").as_deref(), Some("8"));
        assert_eq!(
            decimal_add_one("999999999999999999999999").as_deref(),
            Some("1000000000000000000000000")
        );
        assert_eq!(decimal_add_one("+10").as_deref(), Some("11"));
    }

    #[test]
    fn decimal_add_one_handles_decimals_and_negatives() {
        assert_eq!(decimal_add_one("1.5").as_deref(), Some("2.5"));
        assert_eq!(decimal_add_one("1.50").as_deref(), Some("2.50"));
        assert_eq!(decimal_add_one("-1").as_deref(), Some("0"));
        assert_eq!(decimal_add_one("-5").as_deref(), Some("-4"));
        assert_eq!(decimal_add_one("-2.0").as_deref(), Some("-1.0"));
        assert_eq!(decimal_add_one("-0.5").as_deref(), Some("0.5"));
        assert_eq!(decimal_add_one("-0.25").as_deref(), Some("0.75"));
        assert_eq!(decimal_add_one("-0.05").as_deref(), Some("0.95"));
        assert_eq!(decimal_add_one("-0.99").as_deref(), Some("0.01"));
        assert_eq!(decimal_add_one("-1.25").as_deref(), Some("-0.25"));
        assert_eq!(decimal_add_one("-0").as_deref(), Some("1"));
    }

    #[test]
    fn decimal_rejects_invalid_input() {
        for bad in ["", " ", "abc", "1.2.3", "1.", ".", "-", "1e3", "1,5"] {
            assert_eq!(decimal_add_one(bad), None, "{bad}");
            assert!(!is_decimal(bad), "{bad}");
        }
        assert!(is_decimal(".5"));
        assert!(is_decimal("-12.34"));
    }

    #[test]
    fn random_generators_respect_length_and_charset() {
        let digits = random_number(64);
        assert_eq!(digits.len(), 64);
        assert!(digits.bytes().all(|b| b.is_ascii_digit()));
        let letters = random_text(64);
        assert_eq!(letters.len(), 64);
        assert!(letters.bytes().all(|b| b.is_ascii_lowercase()));
    }

    #[test]
    fn timestamp_and_sha1_have_expected_shape() {
        let stamp = timestamp_ms();
        assert!(stamp.parse::<i64>().is_ok());
        let digest = sha1_of_timestamp();
        assert_eq!(digest.len(), 40);
        assert!(digest.bytes().all(|b| b.is_ascii_hexdigit()));
    }
}

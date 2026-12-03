//! 设备昵称：四种风格，随机挑选并避开最近用过的名字。

use rand::Rng;
use serde::{Deserialize, Serialize};

use super::nickname_words;

/// 昵称风格；未知字符串由 [`NickStyle::parse`] 拒绝。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum NickStyle {
    #[default]
    Elegant,
    Playful,
    Geek,
    Minimal,
}

impl NickStyle {
    pub fn parse(raw: &str) -> Result<Self, String> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "elegant" => Ok(Self::Elegant),
            "playful" => Ok(Self::Playful),
            "geek" => Ok(Self::Geek),
            "minimal" => Ok(Self::Minimal),
            other => Err(format!("未知昵称风格: {other}")),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Elegant => "elegant",
            Self::Playful => "playful",
            Self::Geek => "geek",
            Self::Minimal => "minimal",
        }
    }

    fn pool(self) -> &'static [&'static str] {
        match self {
            Self::Elegant => nickname_words::ELEGANT,
            Self::Playful => nickname_words::PLAYFUL,
            Self::Geek => nickname_words::GEEK,
            Self::Minimal => &[],
        }
    }
}

/// 清洗昵称：去控制字符、首尾空白，最多 24 个字符。
pub fn sanitize(raw: &str) -> String {
    let cleaned: String = raw.chars().filter(|c| !c.is_control()).collect();
    cleaned.trim().chars().take(24).collect()
}

/// 生成一个不在 `current`/`recent` 中的新昵称。
/// 候选池耗尽或极小概率撞名时追加 `·xx` 后缀兜底。
pub fn generate(style: NickStyle, current: &str, recent: &[String], rng: &mut impl Rng) -> String {
    let mut banned: Vec<&str> = Vec::with_capacity(recent.len() + 1);
    banned.push(current);
    banned.extend(recent.iter().map(String::as_str));

    if style == NickStyle::Minimal {
        for _ in 0..32 {
            let candidate = format!("dingdong-{:04x}", rng.gen_range(0..=0xffffu32));
            if !banned.contains(&candidate.as_str()) {
                return candidate;
            }
        }
        return format!("dingdong-{:06x}", rng.gen_range(0..=0xffffffu32));
    }

    let pool = style.pool();
    let fresh: Vec<&str> = pool
        .iter()
        .copied()
        .filter(|name| !banned.contains(name))
        .collect();
    let base = if fresh.is_empty() {
        pool[rng.gen_range(0..pool.len())]
    } else {
        fresh[rng.gen_range(0..fresh.len())]
    };
    if fresh.is_empty() {
        format!("{base}·{}", suffix(rng))
    } else {
        base.to_string()
    }
}

fn suffix(rng: &mut impl Rng) -> String {
    const ALPHABET: &[u8; 36] = b"0123456789abcdefghijklmnopqrstuvwxyz";
    let first = ALPHABET[rng.gen_range(0..ALPHABET.len())] as char;
    let second = ALPHABET[rng.gen_range(0..ALPHABET.len())] as char;
    format!("{first}{second}")
}

#[cfg(test)]
mod tests {
    use super::*;
    use rand::rngs::StdRng;
    use rand::SeedableRng;

    fn rng() -> StdRng {
        StdRng::seed_from_u64(42)
    }

    #[test]
    fn parses_known_styles_and_rejects_others() {
        assert_eq!(NickStyle::parse("ELEGANT"), Ok(NickStyle::Elegant));
        assert_eq!(NickStyle::parse(" playful "), Ok(NickStyle::Playful));
        assert_eq!(NickStyle::parse("geek"), Ok(NickStyle::Geek));
        assert_eq!(NickStyle::parse("minimal"), Ok(NickStyle::Minimal));
        assert!(NickStyle::parse("fancy").is_err());
    }

    #[test]
    fn each_style_generates_non_empty_name() {
        for style in [
            NickStyle::Elegant,
            NickStyle::Playful,
            NickStyle::Geek,
            NickStyle::Minimal,
        ] {
            let name = generate(style, "", &[], &mut rng());
            assert!(!name.trim().is_empty(), "{style:?} 生成了空昵称");
            assert!(name.chars().count() <= 24);
        }
    }

    #[test]
    fn avoids_current_and_recent_names() {
        let mut r = rng();
        for style in [NickStyle::Elegant, NickStyle::Playful, NickStyle::Geek] {
            let banned: Vec<String> = style
                .pool()
                .iter()
                .take(style.pool().len() - 1)
                .map(|name| name.to_string())
                .collect();
            let name = generate(style, &banned[0], &banned[1..], &mut r);
            assert!(!banned.contains(&name), "{style:?} 撞上了最近用过的名字");
        }
    }

    #[test]
    fn exhausted_pool_appends_suffix() {
        let banned: Vec<String> = NickStyle::Elegant
            .pool()
            .iter()
            .map(|name| name.to_string())
            .collect();
        let name = generate(NickStyle::Elegant, &banned[0], &banned[1..], &mut rng());
        assert!(name.contains('·'), "池耗尽时应追加后缀: {name}");
        assert!(name.chars().count() <= 24);
    }

    #[test]
    fn minimal_matches_expected_shape() {
        let name = generate(NickStyle::Minimal, "", &[], &mut rng());
        let hex = name.strip_prefix("dingdong-").unwrap();
        assert_eq!(hex.len(), 4);
        assert!(hex.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn sanitize_strips_control_chars_and_truncates() {
        assert_eq!(sanitize("  月见\u{0007}  "), "月见");
        let long = "昵".repeat(40);
        assert_eq!(sanitize(&long).chars().count(), 24);
    }
}

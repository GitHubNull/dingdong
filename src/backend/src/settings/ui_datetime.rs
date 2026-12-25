//! 日期时间显示与导出文件名格式设置（ui.yaml `datetime` 字段）。
//! mode=auto：前端按系统地区自动选择格式；mode=manual：固定使用 pattern。

use serde::{Deserialize, Serialize};

pub const SUPPORTED_DATETIME_MODES: [&str; 2] = ["auto", "manual"];
pub const DEFAULT_DATETIME_PATTERN: &str = "YYYY-MM-DD HH:mm:ss";
pub const DATETIME_PATTERN_MAX_LEN: usize = 64;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct DatetimeSettings {
    /// 格式模式；白名单见 [`SUPPORTED_DATETIME_MODES`]。容器级 `default` 保证旧文件缺字段时为 auto。
    pub mode: String,
    /// manual 模式使用的格式模板（YYYY MM DD HH hh mm ss SSS SSSS A a 占位符）。
    pub pattern: String,
}

impl Default for DatetimeSettings {
    fn default() -> Self {
        Self {
            mode: "auto".to_string(),
            pattern: DEFAULT_DATETIME_PATTERN.to_string(),
        }
    }
}

/// 扫描占位符（最长匹配优先）；ASCII 字母必须属于已知占位符，
/// 其余字符（分隔符、中文「年月日时分秒」等）一律视为字面量。
pub fn validate_datetime_pattern(pattern: &str) -> Result<(), String> {
    const TOKENS: [&str; 12] = [
        "SSSS", "YYYY", "SSS", "YY", "MM", "DD", "HH", "hh", "mm", "ss", "A", "a",
    ];
    let trimmed = pattern.trim();
    if trimmed.is_empty() {
        return Err("日期时间格式不能为空".to_string());
    }
    if trimmed.len() > DATETIME_PATTERN_MAX_LEN {
        return Err(format!(
            "日期时间格式不能超过 {DATETIME_PATTERN_MAX_LEN} 字节"
        ));
    }
    let mut rest = trimmed;
    let (mut year, mut month, mut day, mut hour, mut minute, mut second) =
        (false, false, false, false, false, false);
    while !rest.is_empty() {
        if let Some(token) = TOKENS.iter().find(|token| rest.starts_with(**token)) {
            match *token {
                "YYYY" | "YY" => year = true,
                "MM" => month = true,
                "DD" => day = true,
                "HH" | "hh" => hour = true,
                "mm" => minute = true,
                "ss" => second = true,
                _ => {}
            }
            rest = &rest[token.len()..];
            continue;
        }
        let ch = rest.chars().next().unwrap();
        if ch.is_ascii_alphabetic() {
            return Err(format!("日期时间格式包含无法识别的字母: {ch}"));
        }
        if ch.is_control() {
            return Err("日期时间格式不能包含控制字符".to_string());
        }
        rest = &rest[ch.len_utf8()..];
    }
    if !(year && month && day && hour && minute && second) {
        return Err("日期时间格式必须包含 YYYY、MM、DD、HH、mm、ss 占位符".to_string());
    }
    Ok(())
}

impl DatetimeSettings {
    pub fn validate(&self) -> Result<(), String> {
        if !SUPPORTED_DATETIME_MODES.contains(&self.mode.as_str()) {
            return Err(format!("不支持的日期时间格式模式: {}", self.mode));
        }
        validate_datetime_pattern(&self.pattern)
    }
}

#[cfg(test)]
#[path = "ui_datetime_tests.rs"]
mod tests;

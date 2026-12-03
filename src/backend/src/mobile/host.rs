//! 本机主机名：供二维码导出卡区分不同电脑，取不到时回退「Dingdong」。

pub fn hostname() -> String {
    gethostname::gethostname()
        .into_string()
        .ok()
        .map(|raw| super::nickname::sanitize(&raw))
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| "Dingdong".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hostname_is_never_empty() {
        assert!(!hostname().is_empty());
    }
}

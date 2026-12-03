//! 扫码连接串拼装：昵称走 URL 查询编码，其余字段保持 v1 协议原样。

use url::form_urlencoded;

use super::QR_SCHEME;

pub fn ca_url(ip: &str, ca_port: u16) -> String {
    format!("http://{ip}:{ca_port}/ca.crt")
}

/// `dingdong-proxy://v1/connect?h=&p=&[ca=]fp=&[n=]`，`n` 仅在昵称非空时追加。
pub fn build_link(
    ip: &str,
    port: u16,
    ca_port: Option<u16>,
    fingerprint: &str,
    nickname: &str,
) -> String {
    let mut link = format!("{QR_SCHEME}://v1/connect?h={ip}&p={port}");
    if let Some(ca_port) = ca_port {
        link.push_str("&ca=");
        link.push_str(&ca_url(ip, ca_port));
    }
    link.push_str("&fp=");
    link.push_str(fingerprint);
    let nickname = nickname.trim();
    if !nickname.is_empty() {
        let encoded = form_urlencoded::Serializer::new(String::new())
            .append_pair("n", nickname)
            .finish();
        link.push('&');
        link.push_str(&encoded);
    }
    link
}

#[cfg(test)]
mod tests {
    use super::*;
    use url::Url;

    const FP: &str = "80:00:EC:07:67:91:E5:8F:66:6C:F5:FA:55:18:D1:2F";

    #[test]
    fn link_round_trips_nickname_and_fields() {
        let link = build_link("192.168.1.5", 8888, Some(17890), FP, "月见·A1");
        let parsed = Url::parse(&link).unwrap();
        assert_eq!(parsed.scheme(), QR_SCHEME);
        let params: Vec<(String, String)> = parsed
            .query_pairs()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect();
        assert!(params.contains(&("h".into(), "192.168.1.5".into())));
        assert!(params.contains(&("p".into(), "8888".into())));
        assert!(params.contains(&("ca".into(), "http://192.168.1.5:17890/ca.crt".into())));
        assert!(params.contains(&("fp".into(), FP.into())));
        assert!(params.contains(&("n".into(), "月见·A1".into())));
    }

    #[test]
    fn link_omits_ca_and_nickname_when_absent() {
        let link = build_link("10.0.0.8", 8888, None, FP, "   ");
        let parsed = Url::parse(&link).unwrap();
        let keys: Vec<String> = parsed.query_pairs().map(|(k, _)| k.to_string()).collect();
        assert!(!keys.contains(&"ca".to_string()));
        assert!(!keys.contains(&"n".to_string()));
        assert!(keys.contains(&"fp".to_string()));
    }

    #[test]
    fn nickname_with_spaces_and_symbols_is_encoded() {
        let link = build_link("192.168.1.5", 8888, None, FP, "Kernel Fox & Co");
        assert!(link.contains("n=Kernel+Fox+%26+Co"));
        let parsed = Url::parse(&link).unwrap();
        let nickname = parsed
            .query_pairs()
            .find(|(k, _)| k == "n")
            .map(|(_, v)| v.to_string());
        assert_eq!(nickname.as_deref(), Some("Kernel Fox & Co"));
    }

    #[test]
    fn ipv6_display_is_bracketed_before_building() {
        let link = build_link("[fd00::1]", 8888, Some(17890), FP, "月见");
        assert!(link.contains("ca=http://[fd00::1]:17890/ca.crt"));
    }
}

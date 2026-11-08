//! ring provider 支持的 TLS 套件目录（IANA 名称），供 TLS 页自定义协商选择。
//! TLS1.0/1.1 与弱套件不在 rustls 支持范围内（登记为已知限制）。

pub const TLS13_SUITE_NAMES: &[&str] = &[
    "TLS_AES_128_GCM_SHA256",
    "TLS_AES_256_GCM_SHA384",
    "TLS_CHACHA20_POLY1305_SHA256",
];

pub const TLS12_SUITE_NAMES: &[&str] = &[
    "TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256",
    "TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384",
    "TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256",
    "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256",
    "TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384",
    "TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256",
];

pub const ALL_SUITE_NAMES: &[&str] = &[
    "TLS_AES_128_GCM_SHA256",
    "TLS_AES_256_GCM_SHA384",
    "TLS_CHACHA20_POLY1305_SHA256",
    "TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256",
    "TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384",
    "TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256",
    "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256",
    "TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384",
    "TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256",
];

pub fn is_valid_suite_name(name: &str) -> bool {
    ALL_SUITE_NAMES.contains(&name)
}

pub fn suite_belongs_to_version(name: &str, tls13: bool) -> bool {
    let list = if tls13 {
        TLS13_SUITE_NAMES
    } else {
        TLS12_SUITE_NAMES
    };
    list.contains(&name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_has_no_duplicates() {
        let mut names = ALL_SUITE_NAMES.to_vec();
        names.sort();
        let count = names.len();
        names.dedup();
        assert_eq!(names.len(), count);
    }

    #[test]
    fn validates_known_and_unknown_names() {
        assert!(is_valid_suite_name("TLS_AES_128_GCM_SHA256"));
        assert!(is_valid_suite_name("TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384"));
        assert!(!is_valid_suite_name("TLS_RSA_WITH_AES_128_CBC_SHA"));
        assert!(!is_valid_suite_name(""));
    }

    #[test]
    fn version_membership() {
        assert!(suite_belongs_to_version("TLS_AES_256_GCM_SHA384", true));
        assert!(!suite_belongs_to_version("TLS_AES_256_GCM_SHA384", false));
        assert!(suite_belongs_to_version(
            "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256",
            false
        ));
        assert!(!suite_belongs_to_version(
            "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256",
            true
        ));
    }
}

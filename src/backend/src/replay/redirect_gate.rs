//! 重定向跟随门：网络设置的类型判定在重放内核完成，此处叠加攻击级策略
//! （Never / OnSite / InScope）决定是否允许本次跳转。

use url::Url;

use crate::dto::RedirectPolicyKind;
use crate::scope::{is_in_scope, ScopeConfig};

#[derive(Clone)]
pub(crate) enum RedirectGate {
    /// 重放路径：仅按网络设置的类型判定。
    Network,
    /// 不跟随（入侵器 Never）。
    Never,
    /// 仅跟随同主机（入侵器 OnSite）。
    OnSite { original_host: String },
    /// 仅跟随目标域（入侵器 InScope）。
    InScope { scope: ScopeConfig },
}

impl RedirectGate {
    pub(crate) fn for_intruder(
        policy: RedirectPolicyKind,
        original_url: &str,
        scope: Option<ScopeConfig>,
    ) -> Self {
        match policy {
            RedirectPolicyKind::Always => Self::Network,
            RedirectPolicyKind::Never => Self::Never,
            RedirectPolicyKind::OnSite => Self::OnSite {
                original_host: Url::parse(original_url)
                    .ok()
                    .and_then(|url| url.host_str().map(str::to_string))
                    .unwrap_or_default(),
            },
            RedirectPolicyKind::InScope => scope
                .map(|scope| Self::InScope { scope })
                .unwrap_or(Self::Never),
        }
    }

    /// 类型判定已通过后的攻击策略复核。
    pub(crate) fn allows(&self, next_url: &Url) -> bool {
        match self {
            Self::Network => true,
            Self::Never => false,
            Self::OnSite { original_host } => next_url
                .host_str()
                .map(|host| host.eq_ignore_ascii_case(original_host))
                .unwrap_or(false),
            Self::InScope { scope } => is_in_scope(scope, next_url.as_str())
                .inspect_err(|error| tracing::debug!(%error, "in-scope redirect 判定失败"))
                .unwrap_or(false),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn on_site_only_allows_same_host() {
        let gate = RedirectGate::for_intruder(
            RedirectPolicyKind::OnSite,
            "https://example.com/start",
            None,
        );
        assert!(gate.allows(&Url::parse("https://example.com/next").unwrap()));
        assert!(!gate.allows(&Url::parse("https://other.com/next").unwrap()));
    }

    #[test]
    fn never_blocks_and_network_allows() {
        assert!(
            !RedirectGate::for_intruder(RedirectPolicyKind::Never, "https://a/", None)
                .allows(&Url::parse("https://a/x").unwrap())
        );
        assert!(
            RedirectGate::for_intruder(RedirectPolicyKind::Always, "https://a/", None)
                .allows(&Url::parse("https://b/x").unwrap())
        );
    }

    #[test]
    fn in_scope_respects_scope_rules() {
        let mut scope = ScopeConfig::default();
        scope.includes = vec![crate::scope::ScopeRule {
            id: "a".into(),
            enabled: true,
            prefix: "https://in.test/".into(),
            ..Default::default()
        }];
        let gate = RedirectGate::for_intruder(
            RedirectPolicyKind::InScope,
            "https://in.test/start",
            Some(scope),
        );
        assert!(gate.allows(&Url::parse("https://in.test/next").unwrap()));
        assert!(!gate.allows(&Url::parse("https://out.test/next").unwrap()));
    }
}

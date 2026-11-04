//! 攻击级 HTTP Client 与重定向策略。
//! 共享 `ReplayService.client` 的构建期参数不可变，入侵器按攻击自建 Client；
//! 重定向策略走 `ExecuteOptions` 逐请求下发。

use std::time::Duration;

use reqwest::redirect::{Attempt, Policy};
use reqwest::{Client, Url};

use crate::dto::{HttpConfig, RedirectPolicyKind, RedirectsConfig};
use crate::scope::{is_in_scope, ScopeConfig};

const MAX_REDIRECTS: usize = 10;
const MAX_DELAY_MS: u64 = 60_000;

/// 攻击级 Client：连接池按 http 设置调整；重定向策略在 Client 级挂载
/// （Policy::custom 可经 attempt.previous()[0] 取到原始请求 URL）。
/// prefer_http2 用默认 ALPN（本就优先 h2）。
pub(crate) fn build_attack_client(
    cfg: &HttpConfig,
    redirects: &RedirectsConfig,
    original_url: &str,
    scope: Option<&ScopeConfig>,
) -> Client {
    let mut builder = Client::builder().timeout(Duration::from_secs(30));
    if cfg.override_ && !cfg.reuse_http1_connections {
        builder = builder.pool_max_idle_per_host(0);
    }
    if cfg.prefer_http2 {
        // reqwest 默认 ALPN 已优先 h2，无需额外配置。
        tracing::debug!("intruder prefer_http2: 使用默认 ALPN（已优先 HTTP/2）");
    }
    if redirects.process_cookies {
        // 占位实现：重定向 Cookie 依赖请求头中的显式 Cookie，不自动处理 Set-Cookie。
        tracing::debug!("intruder process_cookies: 占位实现，依赖显式 Cookie 头");
    }
    if let Some(policy) = redirect_policy(redirects, original_url, scope) {
        builder = builder.redirect(policy);
    }
    builder
        .build()
        .expect("failed to build intruder HTTP client")
}

/// 重定向策略 → Client 级 Policy（None=reqwest 默认：跟随最多 10 次）。
/// inScope 用攻击开始时的 Scope 快照判定。
pub(crate) fn redirect_policy(
    cfg: &RedirectsConfig,
    original_url: &str,
    scope: Option<&ScopeConfig>,
) -> Option<Policy> {
    match cfg.policy {
        RedirectPolicyKind::Always => None,
        RedirectPolicyKind::Never => Some(Policy::none()),
        RedirectPolicyKind::OnSite => {
            let original_host = Url::parse(original_url)
                .ok()
                .and_then(|url| url.host_str().map(str::to_string))
                .unwrap_or_default();
            Some(Policy::custom(move |attempt| {
                let same_host = attempt_same_host(&attempt, &original_host);
                limit_or_follow(attempt, same_host)
            }))
        }
        RedirectPolicyKind::InScope => {
            let scope = scope?.clone();
            Some(Policy::custom(move |attempt| {
                let allowed = is_in_scope(&scope, attempt.url().as_str())
                    .inspect_err(|error| tracing::debug!(%error, "in-scope redirect 判定失败"))
                    .unwrap_or(false);
                limit_or_follow(attempt, allowed)
            }))
        }
    }
}

fn attempt_same_host(attempt: &Attempt, original_host: &str) -> bool {
    attempt
        .url()
        .host_str()
        .map(|host| host.eq_ignore_ascii_case(original_host))
        .unwrap_or(false)
}

fn limit_or_follow(attempt: Attempt, allowed: bool) -> reqwest::redirect::Action {
    if attempt.previous().len() >= MAX_REDIRECTS {
        return attempt.error("too many redirects");
    }
    if allowed {
        attempt.follow()
    } else {
        attempt.stop()
    }
}

pub(crate) fn clamp_delay(ms: u64) -> u64 {
    ms.min(MAX_DELAY_MS)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn client_builds_with_pool_disabled() {
        let cfg = HttpConfig {
            override_: true,
            reuse_http1_connections: false,
            prefer_http2: false,
        };
        let redirects = RedirectsConfig {
            policy: RedirectPolicyKind::Never,
            process_cookies: false,
        };
        let _client = build_attack_client(&cfg, &redirects, "http://example.com/", None);
    }

    #[test]
    fn never_policy_blocks_redirect() {
        let policy = redirect_policy(
            &RedirectsConfig {
                policy: RedirectPolicyKind::Never,
                process_cookies: false,
            },
            "http://example.com/",
            None,
        );
        assert!(policy.is_some());
    }

    #[test]
    fn always_policy_uses_default() {
        let policy = redirect_policy(
            &RedirectsConfig {
                policy: RedirectPolicyKind::Always,
                process_cookies: false,
            },
            "http://example.com/",
            None,
        );
        assert!(policy.is_none());
    }

    #[test]
    fn clamp_delay_caps_at_max() {
        assert_eq!(clamp_delay(1), 1);
        assert_eq!(clamp_delay(120_000), MAX_DELAY_MS);
    }
}

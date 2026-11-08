//! 攻击级 HTTP Client 与重定向策略。
//! 共享 `ReplayService.client` 的构建期参数不可变，入侵器按攻击自建 Client；
//! 重定向策略走 `ExecuteOptions` 逐请求下发。

use std::time::Duration;

use reqwest::Client;

use crate::dto::{HttpConfig, RedirectsConfig};

const MAX_DELAY_MS: u64 = 60_000;

/// 攻击级 Client：连接池按 http 设置调整；重定向跟随统一由 replay 内核的
/// 重定向门处理（网络设置类型 + 攻击级策略），client 恒为 Policy::none。
pub(crate) fn build_attack_client(cfg: &HttpConfig, redirects: &RedirectsConfig) -> Client {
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
    builder = builder.redirect(reqwest::redirect::Policy::none());
    builder
        .build()
        .expect("failed to build intruder HTTP client")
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
            policy: crate::dto::RedirectPolicyKind::Never,
            process_cookies: false,
        };
        let _client = build_attack_client(&cfg, &redirects);
    }

    #[test]
    fn clamp_delay_caps_at_max() {
        assert_eq!(clamp_delay(1), 1);
        assert_eq!(clamp_delay(120_000), MAX_DELAY_MS);
    }
}

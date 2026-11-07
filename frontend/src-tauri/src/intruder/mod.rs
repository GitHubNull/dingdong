//! 入侵器（Intruder）：对标 Burp Suite Intruder 的多 payload 变体自动攻击。
//! 变体惰性展开 + replay 执行内核复用，结果仅经事件推送，不写库。

mod payload;
mod raw_template;
mod runner;
mod variant_apply;
mod variants;

#[cfg(test)]
mod payload_tests;
#[cfg(test)]
mod raw_runner_tests;
#[cfg(test)]
mod raw_template_tests;
#[cfg(test)]
mod runner_feature_tests;
#[cfg(test)]
pub(crate) mod runner_tests;
#[cfg(test)]
mod variant_apply_tests;

pub use runner::IntruderRunner;

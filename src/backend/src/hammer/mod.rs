//! 高并发测试（Hammer）：对标 TurboHammer 的并发触发式安全测试。
//! Rust 引擎（worker/pipeline/blast）+ Go 脚本宿主子进程（三件套编译 + JSONL 双工），
//! 结果仅经事件推送，全部状态内存态不写库。

pub mod config;
pub mod engine;
mod http1;
mod pool;
pub mod request;
mod script_host;

pub(crate) mod build;
mod service;
mod stats;
pub(crate) mod templates;
mod worker;

pub use service::{HammerService, HammerStartParams};

#[cfg(test)]
mod engine_tests;
#[cfg(test)]
mod request_tests;
#[cfg(test)]
mod service_tests;

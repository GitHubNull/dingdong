//! 报文变换流水线：Node-RED 式节点图在发送前/接收后/显示前等钩子上对报文做
//! 编解码、加解密（AES/SM4/RSA/SM2/SM3 等）、字段提取与自定义 Go 脚本变换。
//! 引擎与挂点解耦：挂点只构造 [`HookMessage`] 并调用 [`PipelineService::run`]。

mod builtin;
mod context;
mod crypto_asym;
pub(crate) mod crypto_sym;
mod engine;
mod engine_nodes;
mod go_node;
mod locate;
pub mod model;
mod ports;
pub(crate) mod service;
mod store;
pub mod transfer;

pub(crate) use context::ExecContext;
pub use engine::GraphRunResult;
pub use model::{
    Direction, GoScriptDef, Graph, HookPoint, NodeKind, PipelineConfig, PIPELINE_CONFIG_VERSION,
};
pub use ports::HookMessage;
pub use service::PipelineService;
pub use store::PipelineStore;

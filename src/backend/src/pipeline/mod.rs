//! 报文变换流水线：Node-RED 式节点图在发送前/接收后/显示前等钩子上对报文做
//! 编解码、加解密（AES/SM4/RSA/SM2/SM3 等）、字段提取与自定义 Go 脚本变换。
//! 引擎与挂点解耦：挂点只构造 [`HookMessage`] 并调用 [`PipelineService::run`]。
//! 每个钩子全局至多一张启用图（互斥），图级原子 fail-open。

mod builtin;
mod condition;
mod context;
mod crypto_asym;
pub(crate) mod crypto_sym;
mod engine;
mod engine_nodes;
mod engine_nodes_core;
mod engine_router;
mod engine_types;
mod fn_node;
mod go_node;
mod go_wrappers;
mod http_client;
mod locate;
pub mod model;
pub mod node_kind;
mod nodes_exec;
mod nodes_flow;
mod nodes_function;
mod nodes_http_req;
mod nodes_net;
mod nodes_parse;
mod nodes_range;
mod nodes_seq;
mod nodes_seq_order;
mod nodes_storage;
mod nodes_switch;
mod nodes_timing;
mod parse_csv;
mod parse_html;
mod parse_json;
mod parse_xml;
mod parse_yaml;
mod ports;
pub(crate) mod service;
mod store;
mod trace;
pub mod transfer;
mod validate;
mod values;

pub(crate) use context::ExecContext;
pub use engine::{GraphRunResult, NodeOutcome};
pub use model::{
    Direction, GoScriptDef, Graph, HookPoint, NodeKind, PipelineConfig, PIPELINE_CONFIG_VERSION,
};
pub use ports::HookMessage;
pub use service::PipelineService;
pub use store::PipelineStore;

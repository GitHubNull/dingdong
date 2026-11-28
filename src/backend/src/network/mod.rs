//! 网络设置模块：配置模型、校验、持久化、主机通配匹配，
//! 以及连接器/解析器/运行时快照（认证引擎、TLS 工厂、流式通道在后续里程碑接入）。

pub mod apply;
pub mod auth;
pub mod connector;
pub mod http_behavior;
pub mod runtime;
pub mod settings;
pub mod state;
pub mod store;
pub mod tls;
pub mod tls_suites;
pub mod validate;
pub mod wildcard;

pub use settings::NetworkSettings;
pub use state::NetworkState;
pub use store::NetworkConfigStore;

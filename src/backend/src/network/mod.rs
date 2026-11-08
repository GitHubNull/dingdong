//! 网络设置模块：配置模型、校验、持久化与主机通配匹配。
//! 运行时（连接器/认证引擎/TLS 工厂/流式通道）在后续里程碑接入。

pub mod settings;
pub mod store;
pub mod tls_suites;
pub mod validate;
pub mod wildcard;

pub use settings::NetworkSettings;
pub use store::NetworkConfigStore;

//! TLS 构建与运行时（版本/套件/证书校验/客户端证书/已见证书）。

pub mod client_cert;
pub mod factory;
pub mod runtime;
pub mod verifier;

pub use client_cert::ClientCertStatus;
pub use factory::client_cert_status;
pub use runtime::{connect_tls, TlsRuntime};
pub use verifier::{SeenCertDetail, SeenCertSummary};

#[cfg(test)]
#[path = "tests.rs"]
mod tests;

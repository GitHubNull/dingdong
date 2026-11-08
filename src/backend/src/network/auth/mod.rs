//! HTTP 认证：挑战解析、Basic/Digest/NTLM 凭据计算与 SPNEGO 包装。

pub mod digest;
pub mod engine;
pub mod model;
pub mod ntlm;
pub mod prompt;
pub mod session;
pub mod spnego;

pub use engine::{AuthEngine, AuthRequestInfo, AuthScope, ResponseInfo};
pub use prompt::{CredentialPromptHub, CredentialReply};

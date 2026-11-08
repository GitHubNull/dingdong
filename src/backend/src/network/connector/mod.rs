//! 上游拨号、超时与隧道组件。

pub mod resolver;
pub mod socks;
pub mod streams;
pub mod tunnel;

mod network_connector;

#[cfg(test)]
pub use network_connector::dial;
pub use network_connector::NetworkConnector;

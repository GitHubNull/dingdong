//! 上游连接器装配：HTTP(S) 由 NetworkConnector 全权拨号并在 https 时完成 TLS；
//! WebSocket 复用同一 TLS 基础配置（hudsucker Connector 仅配置 TLS）。

use std::sync::Arc;

use hudsucker::tokio_tungstenite::Connector;

use crate::network::connector::NetworkConnector;
use crate::network::runtime::NetworkRuntime;

pub struct UpstreamConnectors {
    pub http: NetworkConnector,
    pub websocket: Connector,
}

pub fn connectors(runtime: Arc<NetworkRuntime>) -> UpstreamConnectors {
    let http = NetworkConnector::new(Arc::clone(&runtime));
    let websocket = Connector::Rustls(runtime.tls.base_config());
    UpstreamConnectors { http, websocket }
}

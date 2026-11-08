//! 网络设置 IPC 返回结构。

use crate::network::NetworkSettings;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkSaveResultDto {
    pub config: NetworkSettings,
    pub restarted: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkConfigDto {
    pub config: NetworkSettings,
    /// 客户端证书懒加载探测错误（按规则顺序，None=可加载或未探测）。
    pub client_cert_load_errors: Vec<Option<String>>,
}

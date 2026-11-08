//! 网络设置 IPC 返回结构。

use crate::network::tls::{ClientCertStatus, SeenCertDetail, SeenCertSummary};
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
    /// 客户端证书懒加载探测结果（与规则一一对应）。
    pub client_cert_statuses: Vec<ClientCertStatus>,
}

pub type SeenCertSummaryDto = SeenCertSummary;
pub type SeenCertDetailDto = SeenCertDetail;

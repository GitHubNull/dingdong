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

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CredentialReplyInput {
    pub username: String,
    pub password: String,
    #[serde(default)]
    pub domain: String,
    #[serde(default)]
    pub domain_hostname: String,
}

impl From<CredentialReplyInput> for crate::network::auth::CredentialReply {
    fn from(input: CredentialReplyInput) -> Self {
        Self {
            username: input.username,
            password: input.password,
            domain: input.domain,
            domain_hostname: input.domain_hostname,
        }
    }
}

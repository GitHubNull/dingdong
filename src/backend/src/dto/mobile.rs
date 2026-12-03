use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QrLink {
    /// 该链接对应的局域网 IP（IPv6 带方括号）。
    pub ip: String,
    /// 完整连接 URL（含 URL 编码的昵称）。
    pub url: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxyQrPayload {
    /// 完整的 dingdong-proxy:// 连接 URL（首选 IP）；不可用时为 None。
    pub url: Option<String>,
    /// 可用的局域网 IP（展示与切换用）。
    pub ips: Vec<String>,
    /// 每个候选 IP 对应的连接 URL。
    pub links: Vec<QrLink>,
    /// 代理监听端口。
    pub port: u16,
    /// 代理是否正在运行。
    pub running: bool,
    /// CA 证书下载地址；CA 端点不可用或监听不可对外时为 None。
    pub ca_url: Option<String>,
    /// CA 证书下发端口（已绑定的实际端口）。
    pub ca_port: Option<u16>,
    /// 根 CA 证书指纹（SHA-256 of DER，冒号分隔大写十六进制），与 CertInfo.sha256 一致。
    pub fp: String,
    /// 设备昵称（二维码内 `n` 参数与导出卡展示）。
    pub nickname: String,
    /// 本机主机名（导出卡区分不同电脑）。
    pub hostname: String,
    /// 昵称风格：elegant / playful / geek / minimal。
    pub style: String,
}

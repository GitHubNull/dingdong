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

/// 局域网配对会话启动结果。
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MobilePairingInfo {
    /// 随机 6 位数字配对码（保留前导零）。
    pub code: String,
    /// 配对 HTTP 端口（广播通告与手机 POST /pair 使用）。
    pub port: u16,
    /// 配对码过期时间（Unix 毫秒）。
    pub expires_at: i64,
    /// 有效期秒数。
    pub ttl_sec: u64,
    /// 桌面端主机名。
    pub hostname: String,
    /// 桌面端设备昵称。
    pub nickname: String,
}

/// 局域网配对状态（桌面端弹窗按秒轮询）。
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MobilePairingStatus {
    /// idle / advertising / paired / expired / locked。
    pub state: String,
    /// 是否正在广播等待配对。
    pub active: bool,
    pub code: String,
    pub port: u16,
    pub expires_at: i64,
    pub remaining_sec: u64,
    pub remaining_attempts: u32,
    pub failures: u32,
    pub paired_device: Option<String>,
    pub paired_at: Option<i64>,
    pub hostname: String,
    pub nickname: String,
    /// 代理监听端口。
    pub proxy_port: u16,
}

impl MobilePairingStatus {
    pub fn idle() -> Self {
        Self {
            state: "idle".to_string(),
            active: false,
            code: String::new(),
            port: 0,
            expires_at: 0,
            remaining_sec: 0,
            remaining_attempts: 0,
            failures: 0,
            paired_device: None,
            paired_at: None,
            hostname: String::new(),
            nickname: String::new(),
            proxy_port: 0,
        }
    }
}

//! 网络设置（参照 Burp Suite Settings→Network 四页）的配置数据模型。
//!
//! 默认值对齐 Burp 截图：超时 120/120/10/300/60、重定向前三类勾选、
//! Verify upstream TLS 关、HTTP/1 keep-alive 关、HTTP/2 开。

use serde::{Deserialize, Serialize};

pub const CONFIG_VERSION: u32 = 1;

fn config_version() -> u32 {
    CONFIG_VERSION
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum AuthType {
    #[default]
    Basic,
    Digest,
    NtlmV1,
    NtlmV2,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum ProxyAuthType {
    #[default]
    None,
    Basic,
    NtlmV1,
    NtlmV2,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum SpnegoEncoding {
    #[default]
    Der,
    RawToken,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum NegotiateAuthScheme {
    #[default]
    Negotiate,
    Ntlm,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum IpVersionPreference {
    #[default]
    System,
    PreferIpv4,
    PreferIpv6,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum TlsNegotiationMode {
    #[default]
    AllSupported,
    Defaults,
    Custom,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum ClientCertType {
    #[default]
    Pkcs12,
    Pem,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PlatformAuthRule {
    pub enabled: bool,
    pub destination_host: String,
    pub auth_type: AuthType,
    pub username: String,
    pub password: String,
    pub domain: String,
    pub domain_hostname: String,
}

impl Default for PlatformAuthRule {
    fn default() -> Self {
        Self {
            enabled: true,
            destination_host: String::new(),
            auth_type: AuthType::default(),
            username: String::new(),
            password: String::new(),
            domain: String::new(),
            domain_hostname: String::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PlatformAuthSettings {
    pub enabled: bool,
    pub rules: Vec<PlatformAuthRule>,
    pub prompt_on_failure: bool,
}

impl Default for PlatformAuthSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            rules: Vec::new(),
            prompt_on_failure: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct TimeoutSettings {
    pub connect: u32,
    pub normal: u32,
    pub open_ended: u32,
    pub dns_resolution: u32,
    pub failed_dns: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct UpstreamProxyRule {
    pub enabled: bool,
    pub destination_host: String,
    pub proxy_host: String,
    pub proxy_port: u16,
    pub auth_type: ProxyAuthType,
    pub username: String,
    pub password: String,
    pub domain: String,
    pub domain_hostname: String,
    pub spnego_encoding: SpnegoEncoding,
    pub negotiate_auth_scheme: NegotiateAuthScheme,
    pub description: String,
}

impl Default for UpstreamProxyRule {
    fn default() -> Self {
        Self {
            enabled: true,
            destination_host: String::new(),
            proxy_host: String::new(),
            proxy_port: 0,
            auth_type: ProxyAuthType::default(),
            username: String::new(),
            password: String::new(),
            domain: String::new(),
            domain_hostname: String::new(),
            spnego_encoding: SpnegoEncoding::default(),
            negotiate_auth_scheme: NegotiateAuthScheme::default(),
            description: String::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SocksProxySettings {
    pub enabled: bool,
    pub host: String,
    pub port: u16,
    pub username: String,
    pub password: String,
    pub dns_over_socks: bool,
    pub bypass_hosts: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ConnectionsSection {
    pub platform_auth: PlatformAuthSettings,
    pub timeouts: TimeoutSettings,
    pub upstream_proxies: Vec<UpstreamProxyRule>,
    pub socks: SocksProxySettings,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct RedirectTypes {
    pub status_3xx_location: bool,
    pub refresh_header: bool,
    pub meta_refresh: bool,
    pub javascript_driven: bool,
    pub any_status_location: bool,
}

impl Default for RedirectTypes {
    fn default() -> Self {
        Self {
            status_3xx_location: true,
            refresh_header: true,
            meta_refresh: true,
            javascript_driven: false,
            any_status_location: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StreamingRule {
    pub enabled: bool,
    pub prefix: String,
    pub include_subdomains: bool,
}

impl Default for StreamingRule {
    fn default() -> Self {
        Self {
            enabled: true,
            prefix: String::new(),
            include_subdomains: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StreamingSettings {
    pub use_advanced_scope_control: bool,
    pub rules: Vec<StreamingRule>,
    pub store_responses: bool,
    pub strip_chunked_metadata: bool,
}

impl Default for StreamingSettings {
    fn default() -> Self {
        Self {
            use_advanced_scope_control: false,
            rules: Vec::new(),
            store_responses: true,
            strip_chunked_metadata: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Status100Settings {
    pub understand: bool,
    pub remove_expect_header: bool,
}

impl Default for Status100Settings {
    fn default() -> Self {
        Self {
            understand: true,
            remove_expect_header: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Http1Settings {
    pub use_keep_alive: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Http2Settings {
    pub prefer: bool,
}

impl Default for Http2Settings {
    fn default() -> Self {
        Self { prefer: true }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct HttpSection {
    pub redirects: RedirectTypes,
    pub streaming: StreamingSettings,
    pub status_100: Status100Settings,
    pub http1: Http1Settings,
    pub http2: Http2Settings,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct TlsCustomSettings {
    pub enable_tls12: bool,
    pub enable_tls13: bool,
    pub cipher_suites: Vec<String>,
}

impl Default for TlsCustomSettings {
    fn default() -> Self {
        Self {
            enable_tls12: true,
            enable_tls13: true,
            cipher_suites: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ClientCertRule {
    pub enabled: bool,
    pub destination_host: String,
    pub cert_type: ClientCertType,
    pub cert_path: String,
    pub password: String,
}

impl Default for ClientCertRule {
    fn default() -> Self {
        Self {
            enabled: true,
            destination_host: String::new(),
            cert_type: ClientCertType::default(),
            cert_path: String::new(),
            password: String::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct TlsSection {
    pub verify_upstream_tls: bool,
    pub negotiation: TlsNegotiationMode,
    pub custom: TlsCustomSettings,
    pub allow_unsafe_renegotiation: bool,
    pub disable_session_resume: bool,
    pub disable_sni: bool,
    pub client_certificates: Vec<ClientCertRule>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct DnsOverrideRule {
    pub enabled: bool,
    pub hostname: String,
    pub ip_address: String,
}

impl Default for DnsOverrideRule {
    fn default() -> Self {
        Self {
            enabled: true,
            hostname: String::new(),
            ip_address: String::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct DnsSection {
    pub preferred_ip_version: IpVersionPreference,
    pub overrides: Vec<DnsOverrideRule>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct NetworkSettings {
    #[serde(default = "config_version")]
    pub version: u32,
    pub connections: ConnectionsSection,
    pub http: HttpSection,
    pub tls: TlsSection,
    pub dns: DnsSection,
}

#[path = "settings_defaults.rs"]
mod defaults;

#[cfg(test)]
#[path = "settings_tests.rs"]
mod tests;

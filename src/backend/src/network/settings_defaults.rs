//! NetworkSettings 与 TimeoutSettings 的 Default 实现（与结构体分开以控制文件规模）。

use super::{
    ConnectionsSection, DnsSection, HttpSection, NetworkSettings, TimeoutSettings, TlsSection,
    CONFIG_VERSION,
};

impl Default for TimeoutSettings {
    fn default() -> Self {
        Self {
            connect: 120,
            normal: 120,
            open_ended: 10,
            dns_resolution: 300,
            failed_dns: 60,
        }
    }
}

impl Default for NetworkSettings {
    fn default() -> Self {
        Self {
            version: CONFIG_VERSION,
            connections: ConnectionsSection::default(),
            http: HttpSection::default(),
            tls: TlsSection::default(),
            dns: DnsSection::default(),
        }
    }
}

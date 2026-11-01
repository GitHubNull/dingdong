use serde::{Deserialize, Serialize};

use super::error::ScopeError;
use super::matcher::validate_rule;

pub const SCOPE_CONFIG_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScopeConfig {
    #[serde(default = "config_version")]
    pub version: u32,
    #[serde(default)]
    pub advanced_control: bool,
    #[serde(default)]
    pub includes: Vec<ScopeRule>,
    #[serde(default)]
    pub excludes: Vec<ScopeRule>,
}

impl Default for ScopeConfig {
    fn default() -> Self {
        Self {
            version: SCOPE_CONFIG_VERSION,
            advanced_control: false,
            includes: Vec::new(),
            excludes: Vec::new(),
        }
    }
}

impl ScopeConfig {
    pub fn validate(&self) -> Result<(), ScopeError> {
        if self.version != SCOPE_CONFIG_VERSION {
            return Err(ScopeError::InvalidConfig(format!(
                "unsupported version {}; expected {SCOPE_CONFIG_VERSION}",
                self.version
            )));
        }
        for rule in self.includes.iter().chain(&self.excludes) {
            validate_rule(rule, self.advanced_control)?;
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScopeRule {
    #[serde(default)]
    pub id: String,
    #[serde(default = "default_enabled")]
    pub enabled: bool,
    #[serde(default)]
    pub prefix: String,
    #[serde(default)]
    pub include_subdomains: bool,
    #[serde(default)]
    pub protocol: String,
    #[serde(default)]
    pub host_or_ip_range: String,
    #[serde(default)]
    pub port: String,
    #[serde(default)]
    pub file: String,
}

impl Default for ScopeRule {
    fn default() -> Self {
        Self {
            id: String::new(),
            enabled: true,
            prefix: String::new(),
            include_subdomains: false,
            protocol: String::new(),
            host_or_ip_range: String::new(),
            port: String::new(),
            file: String::new(),
        }
    }
}

const fn config_version() -> u32 {
    SCOPE_CONFIG_VERSION
}

const fn default_enabled() -> bool {
    true
}

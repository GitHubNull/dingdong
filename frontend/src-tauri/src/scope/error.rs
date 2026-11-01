use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ScopeError {
    InvalidConfig(String),
    InvalidUrl(String),
    Regex {
        field: String,
        pattern: String,
        message: String,
    },
    DnsRequired {
        host: String,
        rule: String,
    },
    Dns {
        host: String,
        message: String,
    },
    DnsTimeout {
        host: String,
    },
    Io(String),
    Serialization(String),
}

impl fmt::Display for ScopeError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidConfig(message) => write!(formatter, "invalid scope config: {message}"),
            Self::InvalidUrl(message) => write!(formatter, "invalid scope URL: {message}"),
            Self::Regex {
                field,
                pattern,
                message,
            } => write!(
                formatter,
                "invalid scope regex for {field} ({pattern:?}): {message}"
            ),
            Self::DnsRequired { host, rule } => write!(
                formatter,
                "DNS resolution is required to match {host} against IP rule {rule:?}"
            ),
            Self::Dns { host, message } => {
                write!(formatter, "DNS resolution failed for {host}: {message}")
            }
            Self::DnsTimeout { host } => write!(formatter, "DNS resolution timed out for {host}"),
            Self::Io(message) => write!(formatter, "scope config I/O error: {message}"),
            Self::Serialization(message) => {
                write!(formatter, "scope config serialization error: {message}")
            }
        }
    }
}

impl std::error::Error for ScopeError {}

//! Error types and exit-code mapping for dingdong-cli.

use std::fmt;

/// Error categories mapped to the CLI's documented exit codes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrorKind {
    /// Local usage / malformed arguments (exit 2).
    Usage,
    /// Unknown command, locally or HTTP 404 from the bridge (exit 2).
    NotFound,
    /// Server-side command failure such as HTTP 400/422/500 (exit 1).
    Server,
    /// Authentication / authorization failure such as HTTP 401/403 (exit 3).
    Auth,
    /// Connection failure, timeout or discovery failure (exit 4).
    Connection,
}

impl ErrorKind {
    pub fn exit_code(self) -> i32 {
        match self {
            ErrorKind::Usage => 2,
            ErrorKind::NotFound => 2,
            ErrorKind::Server => 1,
            ErrorKind::Auth => 3,
            ErrorKind::Connection => 4,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CliError {
    pub kind: ErrorKind,
    pub code: String,
    pub message: String,
}

impl CliError {
    pub fn new(kind: ErrorKind, code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            kind,
            code: code.into(),
            message: message.into(),
        }
    }

    pub fn usage(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Usage, "usage_error", message)
    }

    pub fn not_found(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self::new(ErrorKind::NotFound, code, message)
    }

    pub fn server(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Server, code, message)
    }

    pub fn auth(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Auth, code, message)
    }

    pub fn connection(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Connection, code, message)
    }

    pub fn connection_failed(message: impl Into<String>) -> Self {
        Self::connection("connection_failed", message)
    }

    pub fn timeout(message: impl Into<String>) -> Self {
        Self::connection("timeout", message)
    }

    pub fn exit_code(&self) -> i32 {
        self.kind.exit_code()
    }
}

impl fmt::Display for CliError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}: {}", self.code, self.message)
    }
}

impl std::error::Error for CliError {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exit_codes_match_protocol() {
        assert_eq!(ErrorKind::Server.exit_code(), 1);
        assert_eq!(ErrorKind::Usage.exit_code(), 2);
        assert_eq!(ErrorKind::NotFound.exit_code(), 2);
        assert_eq!(ErrorKind::Auth.exit_code(), 3);
        assert_eq!(ErrorKind::Connection.exit_code(), 4);
    }

    #[test]
    fn constructors_set_kind_and_code() {
        assert_eq!(CliError::usage("bad").exit_code(), 2);
        assert_eq!(CliError::usage("bad").kind, ErrorKind::Usage);
        assert_eq!(CliError::not_found("not_found", "x").exit_code(), 2);
        assert_eq!(CliError::server("server_error", "x").exit_code(), 1);
        let auth = CliError::auth("unauthorized", "no");
        assert_eq!(auth.exit_code(), 3);
        assert_eq!(auth.code, "unauthorized");
        let conn = CliError::timeout("slow");
        assert_eq!(conn.exit_code(), 4);
        assert_eq!(conn.code, "timeout");
        assert_eq!(
            CliError::connection_failed("down").code,
            "connection_failed"
        );
    }
}

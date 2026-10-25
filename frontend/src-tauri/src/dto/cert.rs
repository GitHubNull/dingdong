use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct CertInfo {
    pub exists: bool,
    pub path: String,
    pub subject: String,
    pub sha256: String,
    pub not_after: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct InstallResult {
    pub success: bool,
    pub message: String,
    pub details: String,
}

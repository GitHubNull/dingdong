//! Endpoint, token and runtime bootstrap discovery.
//!
//! Resolution order (see CLI help / protocol):
//! - endpoint: `--endpoint` > `DINGDONG_CLI_ENDPOINT` > runtime file > default
//! - token: `--token` > `--token-file` > `DINGDONG_CLI_TOKEN` > `DINGDONG_CLI_TOKEN_FILE`
//!   > runtime token when the endpoint is not explicitly non-loopback
//! - runtime files: `--bootstrap` > `DINGDONG_CLI_BOOTSTRAP` >
//!   `<data_root>/config/cli.runtime.json` > `DINGDONG_WEB_DEBUG_CONFIG` >
//!   `src/backend/target/dingdong-web-debug.json` > `../backend/target/dingdong-web-debug.json`

use std::collections::HashMap;
use std::fmt;
use std::fs;
use std::path::{Path, PathBuf};

use crate::error::CliError;
use crate::runtime_bootstrap::{
    build_runtime_candidates, lookup_runtime, report_runtime_path, resolve_path,
};

pub use crate::runtime_bootstrap::RuntimeFile;

pub const DEFAULT_ENDPOINT: &str = "http://127.0.0.1:1421";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EndpointSource {
    Flag,
    Env,
    Runtime,
    Default,
}

impl EndpointSource {
    pub fn as_str(self) -> &'static str {
        match self {
            EndpointSource::Flag => "flag",
            EndpointSource::Env => "env",
            EndpointSource::Runtime => "runtime",
            EndpointSource::Default => "default",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TokenSource {
    Flag,
    Env,
    TokenFile,
    Runtime,
    None,
}

impl TokenSource {
    pub fn as_str(self) -> &'static str {
        match self {
            TokenSource::Flag => "flag",
            TokenSource::Env => "env",
            TokenSource::TokenFile => "token-file",
            TokenSource::Runtime => "runtime",
            TokenSource::None => "none",
        }
    }
}

/// Environment abstraction so discovery can be unit-tested without process env races.
#[derive(Debug, Clone, Default)]
pub struct Env {
    vars: HashMap<String, String>,
}

impl Env {
    pub fn from_process() -> Self {
        Self {
            vars: std::env::vars().collect(),
        }
    }

    pub fn from_pairs<I, K, V>(pairs: I) -> Self
    where
        I: IntoIterator<Item = (K, V)>,
        K: Into<String>,
        V: Into<String>,
    {
        Self {
            vars: pairs
                .into_iter()
                .map(|(key, value)| (key.into(), value.into()))
                .collect(),
        }
    }

    pub fn with(mut self, key: impl Into<String>, value: impl Into<String>) -> Self {
        self.vars.insert(key.into(), value.into());
        self
    }

    /// Returns a non-empty variable value.
    pub fn get(&self, key: &str) -> Option<&str> {
        self.vars
            .get(key)
            .map(String::as_str)
            .filter(|value| !value.is_empty())
    }
}

/// Values supplied by global CLI flags.
#[derive(Debug, Clone, Default)]
pub struct Overrides {
    pub endpoint: Option<String>,
    pub token: Option<String>,
    pub token_file: Option<PathBuf>,
    pub bootstrap: Option<PathBuf>,
}

#[derive(Clone, PartialEq, Eq)]
pub struct Discovery {
    pub endpoint: String,
    pub endpoint_source: EndpointSource,
    pub token: Option<String>,
    pub token_source: TokenSource,
    pub runtime_file: PathBuf,
    pub runtime_file_exists: bool,
}

impl fmt::Debug for Discovery {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Discovery")
            .field("endpoint", &self.endpoint)
            .field("endpoint_source", &self.endpoint_source)
            .field("token", &self.token.as_ref().map(|_| "<redacted>"))
            .field("token_source", &self.token_source)
            .field("runtime_file", &self.runtime_file)
            .field("runtime_file_exists", &self.runtime_file_exists)
            .finish()
    }
}

/// Resolve the Dingdong data root (`DINGDONG_DATA_DIR` or platform data dir).
pub fn resolve_data_root(env: &Env) -> PathBuf {
    if let Some(dir) = env
        .get("DINGDONG_DATA_DIR")
        .map(str::trim)
        .filter(|dir| !dir.is_empty())
    {
        return PathBuf::from(dir);
    }
    dirs::data_dir()
        .map(|dir| dir.join("com.dingdong.desktop"))
        .unwrap_or_else(|| PathBuf::from(".dingdong-data"))
}

pub fn normalize_endpoint(raw: &str) -> String {
    raw.trim().trim_end_matches('/').to_string()
}

/// Extract the host portion from an http(s) endpoint URL.
pub fn endpoint_host(endpoint: &str) -> Option<&str> {
    let trimmed = endpoint.trim();
    let (scheme, rest) = trimmed.split_once("://")?;
    if !scheme.eq_ignore_ascii_case("http") && !scheme.eq_ignore_ascii_case("https") {
        return None;
    }
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    let authority = authority.rsplit('@').next().unwrap_or(authority);
    if let Some(rest) = authority.strip_prefix('[') {
        return Some(rest.split(']').next().unwrap_or(""));
    }
    Some(authority.split(':').next().unwrap_or(""))
}

/// Loopback hosts that may reuse the local runtime bootstrap token.
pub fn is_loopback_endpoint(endpoint: &str) -> bool {
    matches!(
        endpoint_host(endpoint)
            .map(str::to_ascii_lowercase)
            .as_deref(),
        Some("127.0.0.1") | Some("localhost") | Some("::1")
    )
}

fn resolve_explicit_token(
    overrides: &Overrides,
    env: &Env,
    cwd: &Path,
) -> Result<Option<(String, TokenSource)>, CliError> {
    if let Some(token) = overrides
        .token
        .as_deref()
        .map(str::trim)
        .filter(|token| !token.is_empty())
    {
        return Ok(Some((token.to_string(), TokenSource::Flag)));
    }
    if let Some(path) = &overrides.token_file {
        let token = read_token_file(path, cwd)?;
        return Ok(Some((token, TokenSource::TokenFile)));
    }
    if let Some(token) = env
        .get("DINGDONG_CLI_TOKEN")
        .map(str::trim)
        .filter(|token| !token.is_empty())
    {
        return Ok(Some((token.to_string(), TokenSource::Env)));
    }
    if let Some(path) = env.get("DINGDONG_CLI_TOKEN_FILE").map(str::trim) {
        let token = read_token_file(Path::new(path), cwd)?;
        return Ok(Some((token, TokenSource::TokenFile)));
    }
    Ok(None)
}

fn read_token_file(path: &Path, cwd: &Path) -> Result<String, CliError> {
    let full = resolve_path(cwd, path);
    let text = fs::read_to_string(&full).map_err(|error| {
        CliError::usage(format!(
            "failed to read token file {}: {error}",
            full.display()
        ))
    })?;
    let token = text.trim();
    if token.is_empty() {
        return Err(CliError::usage(format!(
            "token file is empty: {}",
            full.display()
        )));
    }
    Ok(token.to_string())
}

fn validate_token(token: Option<String>) -> Result<Option<String>, CliError> {
    if let Some(token) = &token {
        if token
            .chars()
            .any(|ch| ch == '\r' || ch == '\n' || ch == '\0')
        {
            return Err(CliError::usage("token contains invalid control characters"));
        }
    }
    Ok(token)
}

pub fn discover(overrides: &Overrides, env: &Env, cwd: &Path) -> Result<Discovery, CliError> {
    let raw_data_root = resolve_data_root(env);
    let data_root = resolve_path(cwd, &raw_data_root);
    let candidates = build_runtime_candidates(overrides, env, &data_root, cwd);

    let flag_endpoint = overrides
        .endpoint
        .as_deref()
        .map(str::trim)
        .filter(|endpoint| !endpoint.is_empty())
        .map(|endpoint| (endpoint, EndpointSource::Flag));
    let env_endpoint = env
        .get("DINGDONG_CLI_ENDPOINT")
        .map(str::trim)
        .filter(|endpoint| !endpoint.is_empty())
        .map(|endpoint| (endpoint, EndpointSource::Env));
    let explicit_endpoint = flag_endpoint.or(env_endpoint);
    let explicit_token = resolve_explicit_token(overrides, env, cwd)?;

    // Never read local bootstrap contents/token for an explicitly configured non-loopback endpoint.
    if let Some((raw_endpoint, source)) = explicit_endpoint {
        if !is_loopback_endpoint(raw_endpoint) {
            let endpoint = normalize_endpoint(raw_endpoint);
            let (runtime_file, runtime_file_exists) = report_runtime_path(&candidates, &data_root);
            let (token, token_source) = match explicit_token {
                Some((token, source)) => (Some(token), source),
                None => (None, TokenSource::None),
            };
            return Ok(Discovery {
                endpoint,
                endpoint_source: source,
                token: validate_token(token)?,
                token_source,
                runtime_file,
                runtime_file_exists,
            });
        }
    }

    let lookup = lookup_runtime(&candidates, &data_root)?;
    let (runtime_file, runtime_file_exists) = match &lookup.loaded {
        Some((path, _)) => (path.clone(), true),
        None => match &lookup.first_existing {
            Some(path) => (path.clone(), true),
            None => (lookup.default_path.clone(), lookup.default_path.exists()),
        },
    };

    let (endpoint, endpoint_source) = match explicit_endpoint {
        Some((raw_endpoint, source)) => (normalize_endpoint(raw_endpoint), source),
        None => match &lookup.loaded {
            Some((_, runtime)) => (
                normalize_endpoint(&runtime.endpoint()),
                EndpointSource::Runtime,
            ),
            None => (DEFAULT_ENDPOINT.to_string(), EndpointSource::Default),
        },
    };

    let (token, token_source) = match explicit_token {
        Some((token, source)) => (Some(token), source),
        None => {
            let runtime_allowed =
                endpoint_source == EndpointSource::Runtime || is_loopback_endpoint(&endpoint);
            match (&lookup.loaded, runtime_allowed) {
                (Some((_, runtime)), true) => match runtime.token() {
                    Some(token) => (Some(token), TokenSource::Runtime),
                    None => (None, TokenSource::None),
                },
                _ => (None, TokenSource::None),
            }
        }
    };

    Ok(Discovery {
        endpoint,
        endpoint_source,
        token: validate_token(token)?,
        token_source,
        runtime_file,
        runtime_file_exists,
    })
}

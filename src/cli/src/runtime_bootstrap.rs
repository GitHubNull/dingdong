//! Runtime bootstrap file parsing and candidate lookup.

use std::fs;
use std::path::{Path, PathBuf};

use serde::Deserialize;

use crate::discovery::{Env, Overrides};
use crate::error::CliError;

/// Runtime bootstrap file shared with the desktop app.
/// New format: `{version,host,port,token,pid,startedAt}`; legacy format: `{token,port}`.
#[derive(Debug, Clone, Deserialize)]
pub struct RuntimeFile {
    #[serde(default)]
    pub host: Option<String>,
    pub port: u16,
    #[serde(default)]
    pub token: Option<String>,
}

impl RuntimeFile {
    pub fn host_or_default(&self) -> &str {
        self.host
            .as_deref()
            .map(str::trim)
            .filter(|host| !host.is_empty())
            .unwrap_or("127.0.0.1")
    }

    pub fn endpoint(&self) -> String {
        format_http_endpoint(self.host_or_default(), self.port)
    }

    pub fn token(&self) -> Option<String> {
        self.token
            .as_deref()
            .map(str::trim)
            .filter(|token| !token.is_empty())
            .map(str::to_string)
    }
}

fn format_http_endpoint(host: &str, port: u16) -> String {
    let host = host.trim();
    if host.starts_with('[') && host.ends_with(']') {
        format!("http://{host}:{port}")
    } else if host.contains(':') {
        format!("http://[{host}]:{port}")
    } else {
        format!("http://{host}:{port}")
    }
}

#[derive(Debug, Clone)]
pub(crate) struct RuntimeCandidate {
    pub(crate) path: PathBuf,
    pub(crate) explicit: bool,
}

pub(crate) struct RuntimeLookup {
    pub(crate) loaded: Option<(PathBuf, RuntimeFile)>,
    pub(crate) first_existing: Option<PathBuf>,
    pub(crate) default_path: PathBuf,
}

pub(crate) fn resolve_path(cwd: &Path, path: &Path) -> PathBuf {
    if path.is_absolute() {
        path.to_path_buf()
    } else {
        cwd.join(path)
    }
}

pub(crate) fn build_runtime_candidates(
    overrides: &Overrides,
    env: &Env,
    data_root: &Path,
    cwd: &Path,
) -> Vec<RuntimeCandidate> {
    let mut candidates = Vec::new();
    if let Some(path) = &overrides.bootstrap {
        candidates.push(RuntimeCandidate {
            path: resolve_path(cwd, path),
            explicit: true,
        });
    }
    if let Some(path) = env.get("DINGDONG_CLI_BOOTSTRAP").map(str::trim) {
        candidates.push(RuntimeCandidate {
            path: resolve_path(cwd, Path::new(path)),
            explicit: true,
        });
    }
    candidates.push(RuntimeCandidate {
        path: data_root.join("config").join("cli.runtime.json"),
        explicit: false,
    });
    if let Some(path) = env.get("DINGDONG_WEB_DEBUG_CONFIG").map(str::trim) {
        candidates.push(RuntimeCandidate {
            path: resolve_path(cwd, Path::new(path)),
            explicit: false,
        });
    }
    candidates.push(RuntimeCandidate {
        path: cwd
            .join("src")
            .join("backend")
            .join("target")
            .join("dingdong-web-debug.json"),
        explicit: false,
    });
    candidates.push(RuntimeCandidate {
        path: cwd
            .join("..")
            .join("backend")
            .join("target")
            .join("dingdong-web-debug.json"),
        explicit: false,
    });
    candidates
}

fn load_runtime_candidate(
    candidate: &RuntimeCandidate,
) -> Result<Option<(PathBuf, RuntimeFile)>, CliError> {
    if !candidate.path.exists() {
        if candidate.explicit {
            return Err(CliError::connection(
                "discovery_failed",
                format!(
                    "runtime bootstrap file not found: {}",
                    candidate.path.display()
                ),
            ));
        }
        return Ok(None);
    }
    let text = match fs::read_to_string(&candidate.path) {
        Ok(text) => text,
        Err(error) => {
            if candidate.explicit {
                return Err(CliError::connection(
                    "discovery_failed",
                    format!(
                        "failed to read runtime bootstrap file {}: {error}",
                        candidate.path.display()
                    ),
                ));
            }
            return Ok(None);
        }
    };
    match serde_json::from_str::<RuntimeFile>(&text) {
        Ok(runtime) => Ok(Some((candidate.path.clone(), runtime))),
        Err(error) => {
            if candidate.explicit {
                return Err(CliError::connection(
                    "discovery_failed",
                    format!(
                        "invalid runtime bootstrap file {}: {error}",
                        candidate.path.display()
                    ),
                ));
            }
            Ok(None)
        }
    }
}

pub(crate) fn lookup_runtime(
    candidates: &[RuntimeCandidate],
    data_root: &Path,
) -> Result<RuntimeLookup, CliError> {
    let default_path = data_root.join("config").join("cli.runtime.json");
    let mut first_existing = None;
    for candidate in candidates {
        if candidate.path.exists() && first_existing.is_none() {
            first_existing = Some(candidate.path.clone());
        }
        if let Some(found) = load_runtime_candidate(candidate)? {
            return Ok(RuntimeLookup {
                loaded: Some(found),
                first_existing,
                default_path,
            });
        }
    }
    Ok(RuntimeLookup {
        loaded: None,
        first_existing,
        default_path,
    })
}

/// Report a runtime file path/existence without reading file contents.
pub(crate) fn report_runtime_path(
    candidates: &[RuntimeCandidate],
    data_root: &Path,
) -> (PathBuf, bool) {
    for candidate in candidates {
        if candidate.path.exists() {
            return (candidate.path.clone(), true);
        }
    }
    let default_path = data_root.join("config").join("cli.runtime.json");
    let exists = default_path.exists();
    (default_path, exists)
}

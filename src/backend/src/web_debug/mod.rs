mod commands;
pub(crate) mod commands_authz;
pub(crate) mod commands_pipeline;
pub(crate) mod commands_ws;
mod server;
mod support;
mod whitelist;

#[cfg(test)]
mod tests;

use std::{fs::OpenOptions, io::Write, net::SocketAddr, path::PathBuf};

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use rand::{rngs::OsRng, RngCore};
use serde::Serialize;
use tauri::AppHandle;
use tokio::net::TcpListener;

const DEFAULT_PORT: u16 = 1421;

#[derive(Serialize)]
struct BootstrapConfig {
    token: String,
    port: u16,
}

pub fn start(app: AppHandle) {
    let port = match std::env::var("DINGDONG_WEB_DEBUG_PORT") {
        Ok(value) => match value.parse::<u16>() {
            Ok(port) => port,
            Err(error) => {
                tracing::error!(%error, "invalid DINGDONG_WEB_DEBUG_PORT");
                return;
            }
        },
        Err(_) => DEFAULT_PORT,
    };

    tauri::async_runtime::spawn(async move {
        if let Err(error) = run(app, port).await {
            tracing::error!(%error, "web debug server stopped");
        }
    });
}

async fn run(app: AppHandle, port: u16) -> Result<(), String> {
    let address = SocketAddr::from(([127, 0, 0, 1], port));
    let listener = TcpListener::bind(address)
        .await
        .map_err(|error| format!("failed to bind {address}: {error}"))?;
    let actual_port = listener
        .local_addr()
        .map_err(|error| error.to_string())?
        .port();
    let token = generate_token();
    write_bootstrap_config(actual_port, &token)?;
    tracing::info!(port = actual_port, "web debug server listening on loopback");
    server::serve(app, listener, token).await
}

fn generate_token() -> String {
    let mut bytes = [0_u8; 32];
    OsRng.fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

fn bootstrap_config_path() -> PathBuf {
    if let Some(path) = std::env::var_os("DINGDONG_WEB_DEBUG_CONFIG") {
        return PathBuf::from(path);
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("target")
        .join("dingdong-web-debug.json")
}

fn write_bootstrap_config(port: u16, token: &str) -> Result<(), String> {
    let path = bootstrap_config_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let mut options = OpenOptions::new();
    options.create(true).truncate(true).write(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options.open(&path).map_err(|error| error.to_string())?;
    let config = BootstrapConfig {
        token: token.to_string(),
        port,
    };
    file.write_all(&serde_json::to_vec(&config).map_err(|error| error.to_string())?)
        .map_err(|error| error.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600))
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

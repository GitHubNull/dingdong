use std::path::{Path, PathBuf};
use std::sync::Arc;

use axum::body::Body;
use axum::extract::{Path as AxumPath, State};
use axum::http::{header, HeaderMap, HeaderValue, Method, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use rand::RngCore;
use tokio::net::TcpListener;

use super::manifest::UiMode;
use super::store::PluginStore;

const BRIDGE_SCRIPT: &str = r#"(function () {
  var token = null;
  var seq = 0;
  var pending = new Map();
  function send(message) { parent.postMessage(message, '*') }
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'dingdong-plugin:handshake') {
      token = data.token;
      window.dingdong.__dialog = data.dialog || null;
      window.dingdong.__ready = true;
      window.dispatchEvent(new Event('dingdong-ready'));
      return;
    }
    if (data.type === 'dingdong-plugin:response') {
      var entry = pending.get(data.id);
      if (!entry) return;
      pending.delete(data.id);
      if (data.ok) entry.resolve(data.value);
      else entry.reject(new Error(data.error || 'plugin bridge call failed'));
    }
  });
  function request(method, payload) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending.set(id, { resolve: resolve, reject: reject });
      send({ type: 'dingdong-plugin:request', token: token, id: id, method: method, payload: payload });
    });
  }
  window.dingdong = {
    getConfig: function () { return request('getConfig') },
    setConfig: function (patch) { return request('setConfig', patch) },
    call: function (action, payload) { return request('call', { action: action, payload: payload }) },
    log: function (message) { return request('log', { message: String(message) }) },
    copyText: function (text) { return request('copyText', { text: String(text) }) },
    saveFile: function (name, content) { return request('saveFile', { name: String(name), content: String(content) }) },
    pickDirectory: function () { return request('pickDirectory') },
    pickFile: function () { return request('pickFile') },
    getDialogContext: function () { return window.dingdong.__dialog },
    closeDialog: function () { return request('closeDialog') }
  };
  send({ type: 'dingdong-plugin:hello' });
})()"#;

#[derive(Clone)]
struct UiServerState {
    token: String,
    port: u16,
    store: Arc<PluginStore>,
}

#[derive(Debug, Clone)]
pub(super) struct UiServerHandle {
    pub port: u16,
    pub token: String,
}

pub(super) async fn start(store: Arc<PluginStore>) -> Result<UiServerHandle, String> {
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|error| format!("failed to bind plugin ui server: {error}"))?;
    let port = listener
        .local_addr()
        .map_err(|error| format!("failed to read plugin ui server address: {error}"))?
        .port();
    let token = random_token();
    let state = UiServerState {
        token: token.clone(),
        port,
        store,
    };
    let app = Router::new()
        .route("/p/{token}/{id}/{*path}", get(serve))
        .with_state(state);
    tokio::spawn(async move {
        if let Err(error) = axum::serve(listener, app).await {
            tracing::warn!(%error, "plugin ui server stopped");
        }
    });
    Ok(UiServerHandle { port, token })
}

async fn serve(
    State(state): State<UiServerState>,
    AxumPath((token, id, path)): AxumPath<(String, String, String)>,
    method: Method,
    headers: HeaderMap,
) -> Response {
    if !constant_time_eq(&token, &state.token) || !host_allowed(&headers, state.port) {
        return StatusCode::NOT_FOUND.into_response();
    }
    let Some(plugin) = state.store.get(&id) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let Some(ui) = plugin.manifest.ui.as_ref() else {
        return StatusCode::NOT_FOUND.into_response();
    };
    if ui.mode != UiMode::Static {
        return StatusCode::NOT_FOUND.into_response();
    }
    let Some(relative) = sanitize_relative_path(&path) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let root = state.store.plugin_dir(&plugin).join("ui");
    let canonical_root = match root.canonicalize() {
        Ok(path) => path,
        Err(_) => return StatusCode::NOT_FOUND.into_response(),
    };
    let target = match root.join(relative).canonicalize() {
        Ok(path) => path,
        Err(_) => return StatusCode::NOT_FOUND.into_response(),
    };
    if !within_root(&canonical_root, &target) || !target.is_file() {
        return StatusCode::NOT_FOUND.into_response();
    }
    let metadata = match tokio::fs::metadata(&target).await {
        Ok(metadata) => metadata,
        Err(_) => return StatusCode::NOT_FOUND.into_response(),
    };
    if metadata.len() > 16 * 1024 * 1024 {
        return StatusCode::NOT_FOUND.into_response();
    }
    let bytes = match tokio::fs::read(&target).await {
        Ok(bytes) => bytes,
        Err(_) => return StatusCode::NOT_FOUND.into_response(),
    };
    let mime = mime_for(&target);
    let body = if mime.starts_with("text/html") {
        inject_bridge(&String::from_utf8_lossy(&bytes)).into_bytes()
    } else {
        bytes
    };
    let response = Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, mime)
        .header(header::CONTENT_LENGTH, body.len().to_string())
        .header(header::CACHE_CONTROL, "no-store")
        .header("X-Content-Type-Options", "nosniff")
        .header("Referrer-Policy", "no-referrer")
        .header("Access-Control-Allow-Origin", "*");
    if method == Method::HEAD {
        return response
            .body(Body::empty())
            .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
    }
    response
        .body(Body::from(body))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

fn random_token() -> String {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn constant_time_eq(left: &str, right: &str) -> bool {
    let left = left.as_bytes();
    let right = right.as_bytes();
    if left.len() != right.len() {
        return false;
    }
    let mut diff = 0u8;
    for (a, b) in left.iter().zip(right) {
        diff |= a ^ b;
    }
    diff == 0
}

fn host_allowed(headers: &HeaderMap<HeaderValue>, port: u16) -> bool {
    let Some(value) = headers
        .get(header::HOST)
        .and_then(|value| value.to_str().ok())
    else {
        return false;
    };
    let expected = [format!("127.0.0.1:{port}"), format!("localhost:{port}")];
    expected.iter().any(|host| value.eq_ignore_ascii_case(host))
}

fn sanitize_relative_path(raw: &str) -> Option<PathBuf> {
    let decoded = percent_decode(raw)?;
    if decoded.is_empty()
        || decoded.starts_with('/')
        || decoded.contains('\\')
        || decoded.contains(':')
        || decoded.contains('\0')
        || decoded.contains("..")
    {
        return None;
    }
    let mut path = PathBuf::new();
    for segment in decoded.split('/') {
        if segment.is_empty() || segment == "." || segment == ".." {
            return None;
        }
        if segment.ends_with('.') || segment.ends_with(' ') {
            return None;
        }
        if is_windows_reserved(segment) {
            return None;
        }
        path.push(segment);
    }
    Some(path)
}

fn percent_decode(raw: &str) -> Option<String> {
    let bytes = raw.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' {
            if index + 2 >= bytes.len() {
                return None;
            }
            let high = hex_value(bytes[index + 1])?;
            let low = hex_value(bytes[index + 2])?;
            out.push(high << 4 | low);
            index += 3;
        } else {
            out.push(bytes[index]);
            index += 1;
        }
    }
    String::from_utf8(out).ok()
}

fn hex_value(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

fn is_windows_reserved(segment: &str) -> bool {
    let stem = segment
        .split_once('.')
        .map(|(stem, _)| stem)
        .unwrap_or(segment)
        .to_ascii_uppercase();
    matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (stem.len() == 4
            && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.as_bytes()[3].is_ascii_digit())
}

fn within_root(root: &Path, target: &Path) -> bool {
    #[cfg(windows)]
    {
        let root = root.to_string_lossy().to_ascii_lowercase();
        let target = target.to_string_lossy().to_ascii_lowercase();
        target.starts_with(&root)
    }
    #[cfg(not(windows))]
    {
        target.starts_with(root)
    }
}

fn inject_bridge(html: &str) -> String {
    let script = format!("<script>{BRIDGE_SCRIPT}</script>");
    if let Some(head) = html.find("<head") {
        if let Some(offset) = html[head..].find('>') {
            let insert = head + offset + 1;
            let mut output = String::with_capacity(html.len() + script.len());
            output.push_str(&html[..insert]);
            output.push_str(&script);
            output.push_str(&html[insert..]);
            return output;
        }
    }
    format!("{script}{html}")
}

fn mime_for(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "html" | "htm" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "map" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "txt" => "text/plain; charset=utf-8",
        "wasm" => "application/wasm",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod tests {
    use super::BRIDGE_SCRIPT;

    /// 与 src/frontend/src/services/pluginBridge.ts 的 BRIDGE_CLIENT 能力清单逐条对齐，
    /// 防止双端桥脚本漂移。
    #[test]
    fn bridge_script_exposes_all_bridge_methods() {
        for method in [
            "getConfig",
            "setConfig",
            "call",
            "log",
            "copyText",
            "saveFile",
            "pickDirectory",
            "pickFile",
            "getDialogContext",
            "closeDialog",
        ] {
            assert!(
                BRIDGE_SCRIPT.contains(&format!("request('{method}'"))
                    || BRIDGE_SCRIPT.contains(&format!("{method}: function")),
                "BRIDGE_SCRIPT missing bridge method: {method}"
            );
        }
        assert!(BRIDGE_SCRIPT.contains("__dialog"));
    }
}

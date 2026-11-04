use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::task::JoinHandle;
use tracing::{info, warn};

pub const PREFERRED_PORT: u16 = 17890;
pub const TTL: Duration = Duration::from_secs(30);
const REQUEST_CAP: usize = 8192;
const RESPONSE_404: &str =
    "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";

struct ServerState {
    port: u16,
    deadline: Arc<Mutex<Instant>>,
    task: JoinHandle<()>,
}

/// 随二维码弹窗启停的 CA 证书下发端点：仅 `GET /ca.crt`，TTL 内无刷新自动停止。
#[derive(Default)]
pub struct CaServer {
    state: Mutex<Option<ServerState>>,
}

impl CaServer {
    pub fn new() -> Self {
        Self::default()
    }

    /// 确保端点运行并刷新 TTL，返回实际绑定端口。
    pub async fn ensure_started(&self, pem: &str) -> Result<u16, String> {
        self.ensure_started_with_ttl(pem, TTL).await
    }

    pub async fn ensure_started_with_ttl(&self, pem: &str, ttl: Duration) -> Result<u16, String> {
        {
            let guard = self.lock();
            if let Some(server) = guard.as_ref() {
                if !server.task.is_finished() {
                    *server
                        .deadline
                        .lock()
                        .unwrap_or_else(|poisoned| poisoned.into_inner()) = Instant::now() + ttl;
                    return Ok(server.port);
                }
            }
        }

        let listener = bind_with_fallback().await?;
        let port = listener
            .local_addr()
            .map_err(|error| format!("读取 CA 端点端口失败: {error}"))?
            .port();
        let deadline = Arc::new(Mutex::new(Instant::now() + ttl));
        let task = tokio::spawn(serve_loop(listener, pem.to_string(), Arc::clone(&deadline)));
        *self.lock() = Some(ServerState {
            port,
            deadline,
            task,
        });
        info!(port, "CA certificate endpoint started");
        Ok(port)
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, Option<ServerState>> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

async fn bind_with_fallback() -> Result<TcpListener, String> {
    let preferred = SocketAddr::from(([0, 0, 0, 0], PREFERRED_PORT));
    match TcpListener::bind(preferred).await {
        Ok(listener) => Ok(listener),
        Err(error) => {
            warn!(%error, port = PREFERRED_PORT, "preferred CA port busy; using ephemeral port");
            TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], 0)))
                .await
                .map_err(|error| format!("CA 端点监听失败: {error}"))
        }
    }
}

async fn serve_loop(listener: TcpListener, pem: String, deadline: Arc<Mutex<Instant>>) {
    loop {
        let next = *deadline
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        match tokio::time::timeout_at(next.into(), listener.accept()).await {
            // 超时：deadline 可能刚被刷新，复核后再退出。
            Err(_) => {
                let current = *deadline
                    .lock()
                    .unwrap_or_else(|poisoned| poisoned.into_inner());
                if current > Instant::now() {
                    continue;
                }
                break;
            }
            Ok(Err(_)) => break,
            Ok(Ok((stream, _))) => {
                let pem = pem.clone();
                let deadline = Arc::clone(&deadline);
                tokio::spawn(async move {
                    handle_connection(stream, pem, deadline).await;
                });
            }
        }
    }
}

async fn handle_connection(mut stream: TcpStream, pem: String, deadline: Arc<Mutex<Instant>>) {
    let request =
        match tokio::time::timeout(Duration::from_secs(5), read_request(&mut stream)).await {
            Ok(Ok(request)) => request,
            Ok(Err(error)) => {
                warn!(%error, "CA endpoint read failed");
                return;
            }
            Err(_) => return,
        };
    let Some(line_end) = request.find("\r\n") else {
        return;
    };
    let request_line = &request[..line_end];
    let mut parts = request_line.split_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("");

    if method == "GET" && path == "/ca.crt" {
        *deadline
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = Instant::now() + TTL;
        let body = pem.as_bytes();
        let response = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: application/x-pem-file\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
            body.len()
        );
        if let Err(error) = stream.write_all(response.as_bytes()).await {
            warn!(%error, "CA endpoint write header failed");
            return;
        }
        if let Err(error) = stream.write_all(body).await {
            warn!(%error, "CA endpoint write body failed");
        }
    } else {
        let _ = stream.write_all(RESPONSE_404.as_bytes()).await;
    }
}

async fn read_request(stream: &mut TcpStream) -> std::io::Result<String> {
    let mut buffer = vec![0u8; REQUEST_CAP];
    let mut filled = 0usize;
    loop {
        let read = stream.read(&mut buffer[filled..]).await?;
        if read == 0 {
            break;
        }
        filled += read;
        if filled >= 4 && buffer[..filled].windows(4).any(|w| w == b"\r\n\r\n") {
            break;
        }
        if filled == REQUEST_CAP {
            break;
        }
    }
    Ok(String::from_utf8_lossy(&buffer[..filled]).into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn http_get(port: u16, path: &str) -> String {
        let mut stream = TcpStream::connect(SocketAddr::from(([127, 0, 0, 1], port)))
            .await
            .unwrap();
        stream
            .write_all(format!("GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n").as_bytes())
            .await
            .unwrap();
        let mut response = Vec::new();
        stream.read_to_end(&mut response).await.unwrap();
        String::from_utf8_lossy(&response).into_owned()
    }

    #[tokio::test]
    async fn serves_ca_crt_and_rejects_other_paths() {
        let server = CaServer::new();
        let port = server
            .ensure_started_with_ttl(
                "-----BEGIN CERTIFICATE-----\nfake\n-----END CERTIFICATE-----\n",
                Duration::from_secs(60),
            )
            .await
            .unwrap();

        let ok = http_get(port, "/ca.crt").await;
        assert!(ok.starts_with("HTTP/1.1 200 OK"));
        assert!(ok.contains("BEGIN CERTIFICATE"));

        let missing = http_get(port, "/other").await;
        assert!(missing.starts_with("HTTP/1.1 404"));
    }

    #[tokio::test]
    async fn refresh_extends_ttl_and_server_stops_after_expiry() {
        let server = CaServer::new();
        let port = server
            .ensure_started_with_ttl("pem", Duration::from_secs(60))
            .await
            .unwrap();
        let same_port = server
            .ensure_started_with_ttl("pem", Duration::from_secs(60))
            .await
            .unwrap();
        assert_eq!(port, same_port);

        let short = CaServer::new();
        let short_port = short
            .ensure_started_with_ttl("pem", Duration::from_millis(150))
            .await
            .unwrap();
        tokio::time::sleep(Duration::from_millis(400)).await;
        let result = TcpStream::connect(SocketAddr::from(([127, 0, 0, 1], short_port))).await;
        assert!(result.is_err());
    }

    #[tokio::test]
    async fn stopped_server_restarts_on_demand() {
        let server = CaServer::new();
        let _port = server
            .ensure_started_with_ttl("pem", Duration::from_millis(100))
            .await
            .unwrap();
        tokio::time::sleep(Duration::from_millis(300)).await;
        let next_port = server
            .ensure_started_with_ttl("pem", Duration::from_secs(60))
            .await
            .unwrap();
        assert!(http_get(next_port, "/ca.crt")
            .await
            .starts_with("HTTP/1.1 200 OK"));
    }
}

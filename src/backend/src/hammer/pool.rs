//! 高并发连接池：预连接 + 空闲复用 + 上限等待（对标 TurboHammer `src/engine/pool.go`）。
//! TLS 复用 network 模块的 AcceptAnyVerifier（免校验 + 证书记录，对标 InsecureSkipVerify）。

use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use tokio::io::BufReader;
use tokio::net::TcpStream;
use tokio::sync::Notify;
use tokio::time::timeout;
use tokio_rustls::client::TlsStream;
use tokio_rustls::TlsConnector;

use crate::network::tls::factory::ring_provider;
use crate::network::tls::verifier::{AcceptAnyVerifier, SeenCertStore};

const DIAL_TIMEOUT: Duration = Duration::from_secs(10);

pub enum Stream {
    Plain(TcpStream),
    Tls(Box<TlsStream<TcpStream>>),
}

impl tokio::io::AsyncRead for Stream {
    fn poll_read(
        self: std::pin::Pin<&mut Self>,
        cx: &mut std::task::Context<'_>,
        buf: &mut tokio::io::ReadBuf<'_>,
    ) -> std::task::Poll<std::io::Result<()>> {
        match self.get_mut() {
            Stream::Plain(stream) => std::pin::Pin::new(stream).poll_read(cx, buf),
            Stream::Tls(stream) => std::pin::Pin::new(stream).poll_read(cx, buf),
        }
    }
}

impl tokio::io::AsyncWrite for Stream {
    fn poll_write(
        self: std::pin::Pin<&mut Self>,
        cx: &mut std::task::Context<'_>,
        buf: &[u8],
    ) -> std::task::Poll<std::io::Result<usize>> {
        match self.get_mut() {
            Stream::Plain(stream) => std::pin::Pin::new(stream).poll_write(cx, buf),
            Stream::Tls(stream) => std::pin::Pin::new(stream).poll_write(cx, buf),
        }
    }

    fn poll_flush(
        self: std::pin::Pin<&mut Self>,
        cx: &mut std::task::Context<'_>,
    ) -> std::task::Poll<std::io::Result<()>> {
        match self.get_mut() {
            Stream::Plain(stream) => std::pin::Pin::new(stream).poll_flush(cx),
            Stream::Tls(stream) => std::pin::Pin::new(stream).poll_flush(cx),
        }
    }

    fn poll_shutdown(
        self: std::pin::Pin<&mut Self>,
        cx: &mut std::task::Context<'_>,
    ) -> std::task::Poll<std::io::Result<()>> {
        match self.get_mut() {
            Stream::Plain(stream) => std::pin::Pin::new(stream).poll_shutdown(cx),
            Stream::Tls(stream) => std::pin::Pin::new(stream).poll_shutdown(cx),
        }
    }
}

/// 池连接：共享 BufReader 保证管道批量读序（对标 pool.Connection.BufReader）。
pub struct PooledConn {
    pub reader: BufReader<Stream>,
    broken: bool,
}

impl PooledConn {
    fn mark_broken(&mut self) {
        self.broken = true;
    }
}

pub struct ConnectionPool {
    idle: Mutex<Vec<PooledConn>>,
    active: AtomicUsize,
    max: usize,
    host: String,
    port: u16,
    use_tls: bool,
    connector: Option<TlsConnector>,
    notify: Notify,
    closed: AtomicBool,
}

impl ConnectionPool {
    pub fn new(
        host: &str,
        max: usize,
        use_tls: bool,
        port: Option<u16>,
        seen: Arc<SeenCertStore>,
    ) -> Self {
        let default_port = if use_tls { 443 } else { 80 };
        let port = port.unwrap_or(default_port);
        let connector = if use_tls {
            let provider = Arc::new(ring_provider());
            let config = rustls::ClientConfig::builder_with_provider(Arc::clone(&provider))
                .with_safe_default_protocol_versions()
                .expect("ring protocol versions")
                .dangerous()
                .with_custom_certificate_verifier(Arc::new(AcceptAnyVerifier::new(provider, seen)))
                .with_no_client_auth();
            Some(TlsConnector::from(Arc::new(config)))
        } else {
            None
        };
        Self {
            idle: Mutex::new(Vec::new()),
            active: AtomicUsize::new(0),
            max: max.max(1),
            host: host.to_string(),
            port,
            use_tls,
            connector,
            notify: Notify::new(),
            closed: AtomicBool::new(false),
        }
    }

    /// 并行预连接，消除首请求串行拨号（对标 pool.PreConnect）。
    pub async fn pre_connect(&self, n: usize) -> Result<(), String> {
        let mut handles = Vec::new();
        for _ in 0..n {
            let host = self.host.clone();
            let port = self.port;
            let use_tls = self.use_tls;
            let connector = self.connector.clone();
            handles.push(tokio::spawn(async move {
                Self::dial(&host, port, use_tls, connector.as_ref()).await
            }));
        }
        let mut first_error: Option<String> = None;
        for handle in handles {
            match handle.await {
                Ok(Ok(conn)) => self.push_idle(conn),
                Ok(Err(error)) => {
                    if first_error.is_none() {
                        first_error = Some(error);
                    }
                }
                Err(_) => {}
            }
        }
        match first_error {
            Some(error) => Err(format!("failed to pre-connect to {}: {error}", self.host)),
            None => Ok(()),
        }
    }

    async fn dial(
        host: &str,
        port: u16,
        _use_tls: bool,
        connector: Option<&TlsConnector>,
    ) -> Result<PooledConn, String> {
        let addr = format!("{host}:{port}");
        let stream = timeout(DIAL_TIMEOUT, TcpStream::connect(&addr))
            .await
            .map_err(|_| format!("dial {addr} timed out"))?
            .map_err(|error| format!("dial {addr} failed: {error}"))?;
        let _ = stream.set_nodelay(true);
        let stream = match connector {
            None => Stream::Plain(stream),
            Some(connector) => {
                let server_name = rustls::pki_types::ServerName::try_from(host.to_string())
                    .map_err(|_| format!("invalid TLS server name: {host}"))?;
                let tls = timeout(DIAL_TIMEOUT, connector.connect(server_name, stream))
                    .await
                    .map_err(|_| format!("TLS handshake with {addr} timed out"))?
                    .map_err(|error| format!("TLS handshake with {addr} failed: {error}"))?;
                Stream::Tls(Box::new(tls))
            }
        };
        Ok(PooledConn {
            reader: BufReader::with_capacity(64 * 1024, stream),
            broken: false,
        })
    }

    /// 获取连接：空闲直取 → 未满则锁外拨号 → 满则等待释放（对标 pool.Acquire）。
    pub async fn acquire(self: &Arc<Self>) -> Result<Lease, String> {
        loop {
            if self.closed.load(Ordering::Relaxed) {
                return Err("engine stopped".to_string());
            }
            let idle = self
                .idle
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner())
                .pop();
            if let Some(conn) = idle {
                self.active.fetch_add(1, Ordering::Relaxed);
                return Ok(Lease {
                    pool: Arc::clone(self),
                    conn: Some(conn),
                });
            }
            if self.active.load(Ordering::Relaxed) < self.max {
                self.active.fetch_add(1, Ordering::Relaxed);
                let host = self.host.clone();
                let port = self.port;
                let use_tls = self.use_tls;
                let connector = self.connector.clone();
                match Self::dial(&host, port, use_tls, connector.as_ref()).await {
                    Ok(conn) => {
                        return Ok(Lease {
                            pool: Arc::clone(self),
                            conn: Some(conn),
                        })
                    }
                    Err(error) => {
                        self.active.fetch_sub(1, Ordering::Relaxed);
                        self.notify.notify_one();
                        return Err(error);
                    }
                }
            }
            self.notify.notified().await;
        }
    }

    fn push_idle(&self, conn: PooledConn) {
        self.idle
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .push(conn);
    }

    fn release(&self, conn: PooledConn) {
        self.active.fetch_sub(1, Ordering::Relaxed);
        if self.closed.load(Ordering::Relaxed) || conn.broken {
            drop(conn);
        } else {
            self.push_idle(conn);
        }
        self.notify.notify_one();
    }

    /// 关闭空闲连接并唤醒等待者；在途连接由 Lease 归还时丢弃（对标 pool.Close + ctx cancel）。
    pub fn close(&self) {
        self.closed.store(true, Ordering::Relaxed);
        let mut idle = self
            .idle
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        for mut conn in idle.drain(..) {
            conn.mark_broken();
        }
        drop(idle);
        self.notify.notify_waiters();
    }
}

/// 连接租约：归还时完好连接回池、破损连接关闭（Drop 兜底防泄漏）。
pub struct Lease {
    pool: Arc<ConnectionPool>,
    conn: Option<PooledConn>,
}

impl Lease {
    pub fn conn_mut(&mut self) -> &mut PooledConn {
        self.conn.as_mut().expect("lease holds a connection")
    }

    pub fn mark_broken(&mut self) {
        if let Some(conn) = self.conn.as_mut() {
            conn.mark_broken();
        }
    }
}

impl Drop for Lease {
    fn drop(&mut self) {
        if let Some(conn) = self.conn.take() {
            self.pool.release(conn);
        }
    }
}

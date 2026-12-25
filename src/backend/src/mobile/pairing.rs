//! 局域网配对：广播发现（UDP）+ 6 位随机码握手（HTTP/TCP）。
//!
//! 对标 Android 无线调试配对：桌面端「手机连接」切到局域网配对时生成
//! 短时 6 位数字码并周期广播；手机发现后在有效期内提交配对码，
//! 校验通过返回连接配置（代理端口、CA 端口、根 CA 指纹、昵称）。
//! 安全约束：短 TTL、限次尝试、常量时间比较、单次成功即失效。

use std::net::{IpAddr, SocketAddr};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use serde::Deserialize;
use serde_json::json;
use tokio::net::{TcpListener, TcpStream, UdpSocket};
use tokio::task::JoinHandle;
use tracing::{info, warn};

use super::pairing_http::{read_http_request, write_json};
use super::pairing_state::{attempt, generate_code, Decision, PairState, MAX_ATTEMPTS};
use crate::dto::{MobilePairingInfo, MobilePairingStatus};

/// 手机监听桌面端配对广播的 UDP 端口（与移动端 `kPairingDiscoveryPort` 一致）。
pub const DISCOVERY_UDP_PORT: u16 = 17892;
/// 配对 HTTP 端点的首选 TCP 端口（被占用时回退临时端口并经广播通告）。
pub const PREFERRED_PAIR_PORT: u16 = 17891;
/// 配对码有效期。
pub const PAIRING_TTL: Duration = Duration::from_secs(120);
/// 广播间隔。
const ADVERTISE_INTERVAL: Duration = Duration::from_millis(800);

#[derive(Debug, Clone)]
pub struct PairingConfig {
    pub nickname: String,
    pub hostname: String,
    pub proxy_port: u16,
    pub ca_port: Option<u16>,
    pub fingerprint: String,
    pub ips: Vec<String>,
}

struct Session {
    config: PairingConfig,
    pair_port: u16,
    shared: Arc<Mutex<PairState>>,
    tasks: Vec<JoinHandle<()>>,
}

/// 配对服务状态机（挂在 `MobileService` 上，随二维码弹窗启停）。
#[derive(Default)]
pub struct PairServer {
    state: Mutex<Option<Session>>,
}

impl PairServer {
    pub fn new() -> Self {
        Self::default()
    }

    /// 启动一次配对会话：生成 6 位随机码、绑定配对端口、开始广播。
    pub async fn start(
        &self,
        config: PairingConfig,
        ttl: Duration,
    ) -> Result<MobilePairingInfo, String> {
        if config.fingerprint.trim().is_empty() {
            return Err("缺少根 CA 指纹，无法启动配对".to_string());
        }
        self.stop();
        let code = generate_code(&mut rand::thread_rng());
        let state = Arc::new(Mutex::new(PairState::new(code.clone(), ttl)));
        let listener = bind_listener().await?;
        let pair_port = listener
            .local_addr()
            .map_err(|error| format!("读取配对端口失败: {error}"))?
            .port();

        let accept_shared = Arc::clone(&state);
        let accept_config = config.clone();
        let accept_task = tokio::spawn(async move {
            accept_loop(listener, accept_shared, accept_config).await;
        });
        let broadcast_task = tokio::spawn(broadcast_loop(
            config.clone(),
            pair_port,
            Arc::clone(&state),
        ));

        let info = MobilePairingInfo {
            code,
            port: pair_port,
            expires_at: lock(&state).expires_at_ms,
            ttl_sec: ttl.as_secs(),
            hostname: config.hostname.clone(),
            nickname: config.nickname.clone(),
        };
        *lock(&self.state) = Some(Session {
            config,
            pair_port,
            shared: state,
            tasks: vec![accept_task, broadcast_task],
        });
        info!(
            port = pair_port,
            ttl_sec = ttl.as_secs(),
            "mobile pairing session started"
        );
        Ok(info)
    }

    pub fn status(&self) -> MobilePairingStatus {
        let guard = lock(&self.state);
        let Some(session) = guard.as_ref() else {
            return MobilePairingStatus::idle();
        };
        let state = lock(&session.shared);
        let (phase, active) = if state.paired.is_some() {
            ("paired", false)
        } else if state.is_locked() {
            ("locked", false)
        } else if state.stopped {
            ("idle", false)
        } else if state.is_expired() {
            ("expired", false)
        } else {
            ("advertising", true)
        };
        let now = Instant::now();
        let remaining_sec = state.expires_at.saturating_duration_since(now).as_secs();
        let paired = state.paired.as_ref();
        MobilePairingStatus {
            state: phase.to_string(),
            active,
            code: state.code.clone(),
            port: session.pair_port,
            expires_at: state.expires_at_ms,
            remaining_sec,
            remaining_attempts: MAX_ATTEMPTS.saturating_sub(state.failures),
            failures: state.failures,
            paired_device: paired.map(|device| device.name.clone()),
            paired_at: paired.map(|device| device.at_ms),
            hostname: session.config.hostname.clone(),
            nickname: session.config.nickname.clone(),
            proxy_port: session.config.proxy_port,
        }
    }

    pub fn stop(&self) {
        let mut guard = lock(&self.state);
        if let Some(session) = guard.take() {
            lock(&session.shared).stopped = true;
            for task in session.tasks {
                task.abort();
            }
            info!("mobile pairing session stopped");
        }
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

async fn bind_listener() -> Result<TcpListener, String> {
    let preferred = SocketAddr::from(([0, 0, 0, 0], PREFERRED_PAIR_PORT));
    match TcpListener::bind(preferred).await {
        Ok(listener) => Ok(listener),
        Err(error) => {
            warn!(%error, port = PREFERRED_PAIR_PORT, "preferred pairing port busy; using ephemeral port");
            TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], 0)))
                .await
                .map_err(|error| format!("配对端点监听失败: {error}"))
        }
    }
}

async fn accept_loop(listener: TcpListener, shared: Arc<Mutex<PairState>>, config: PairingConfig) {
    // 监听器随会话存在（stop 时 abort）：过期/锁定/已配对后仍可返回明确的
    // 410/429/409，而不是让手机侧变成无响应的连接拒绝。
    while let Ok((stream, peer)) = listener.accept().await {
        let shared = Arc::clone(&shared);
        let config = config.clone();
        tokio::spawn(async move {
            handle_pair(stream, peer, shared, config).await;
        });
    }
}

async fn broadcast_loop(config: PairingConfig, pair_port: u16, shared: Arc<Mutex<PairState>>) {
    let payload = json!({
        "magic": "dingdong-pair",
        "v": 1,
        "name": config.nickname,
        "hostname": config.hostname,
        "port": config.proxy_port,
        "caPort": config.ca_port,
        "fp": config.fingerprint,
        "pairPort": pair_port,
        "ips": config.ips,
    })
    .to_string();
    // 受限广播 255.255.255.255 只从首选（默认路由）IPv4 发出，避免绑定到
    // VPN 等次选地址的 socket 被内核按默认路由从局域网发出、把不可达源地址
    // （如 WireGuard 10.x）广播给手机导致重复/假设备；各 IPv4 只发各自 /24
    // 定向广播（按路由表走本网卡），覆盖部分路由器/Android Wi-Fi 的泛洪差异。
    let mut broadcasters: Vec<(UdpSocket, Vec<String>)> = Vec::new();
    for raw in &config.ips {
        let trimmed = raw.trim().trim_start_matches('[').trim_end_matches(']');
        let Ok(IpAddr::V4(ip)) = trimmed.parse::<IpAddr>() else {
            continue;
        };
        if ip.is_loopback() || ip.is_link_local() || ip.is_unspecified() {
            continue;
        }
        let octets = ip.octets();
        let mut targets = vec![format!(
            "{}.{}.{}.255:{DISCOVERY_UDP_PORT}",
            octets[0], octets[1], octets[2]
        )];
        if broadcasters.is_empty() {
            targets.push(format!("255.255.255.255:{DISCOVERY_UDP_PORT}"));
        }
        if let Ok(socket) = UdpSocket::bind((ip, 0)).await {
            let _ = socket.set_broadcast(true);
            broadcasters.push((socket, targets));
        }
    }
    if broadcasters.is_empty() {
        match UdpSocket::bind("0.0.0.0:0").await {
            Ok(socket) => {
                let _ = socket.set_broadcast(true);
                broadcasters.push((
                    socket,
                    vec![format!("255.255.255.255:{DISCOVERY_UDP_PORT}")],
                ));
            }
            Err(error) => {
                warn!(%error, "pairing broadcast socket bind failed");
                return;
            }
        }
    }
    let mut error_logged = false;
    let mut interval = tokio::time::interval(ADVERTISE_INTERVAL);
    loop {
        interval.tick().await;
        if !lock(&shared).is_advertisable() {
            break;
        }
        let mut sent = false;
        let mut last_error = None;
        for (socket, targets) in &broadcasters {
            for target in targets {
                match socket.send_to(payload.as_bytes(), target).await {
                    Ok(_) => sent = true,
                    Err(error) => last_error = Some(error),
                }
            }
        }
        if sent {
            error_logged = false;
        } else if !error_logged {
            if let Some(error) = last_error {
                warn!(%error, "pairing broadcast send failed");
                error_logged = true;
            }
        }
    }
}

#[derive(Debug, Deserialize)]
struct PairRequest {
    code: String,
    #[serde(default)]
    device: String,
}

async fn handle_pair(
    mut stream: TcpStream,
    peer: SocketAddr,
    shared: Arc<Mutex<PairState>>,
    config: PairingConfig,
) {
    let request =
        match tokio::time::timeout(Duration::from_secs(5), read_http_request(&mut stream)).await {
            Ok(Ok(request)) => request,
            Ok(Err(error)) => {
                warn!(%error, %peer, "pairing request read failed");
                let _ = write_json(
                    &mut stream,
                    400,
                    &json!({"ok": false, "error": "bad_request"}),
                )
                .await;
                return;
            }
            Err(_) => return,
        };
    let Some((method, path, body)) = request else {
        let _ = write_json(
            &mut stream,
            400,
            &json!({"ok": false, "error": "bad_request"}),
        )
        .await;
        return;
    };
    if method != "POST" || path != "/pair" {
        let _ = write_json(
            &mut stream,
            404,
            &json!({"ok": false, "error": "not_found"}),
        )
        .await;
        return;
    }
    let parsed: PairRequest = match serde_json::from_slice(&body) {
        Ok(value) => value,
        Err(_) => {
            let _ = write_json(
                &mut stream,
                400,
                &json!({"ok": false, "error": "bad_request"}),
            )
            .await;
            return;
        }
    };
    let decision = {
        let mut state = lock(&shared);
        attempt(&mut state, &parsed.code, &parsed.device)
    };
    match decision {
        Decision::Paired { device } => {
            info!(%peer, device = %device, "mobile paired over LAN");
            let body = json!({
                "ok": true,
                "port": config.proxy_port,
                "caPort": config.ca_port,
                "fp": config.fingerprint,
                "nickname": config.nickname,
                "hostname": config.hostname,
            });
            let _ = write_json(&mut stream, 200, &body).await;
        }
        Decision::Invalid { remaining } => {
            warn!(%peer, remaining, "mobile pairing code mismatch");
            let body = json!({"ok": false, "error": "invalid_code", "remaining": remaining});
            let _ = write_json(&mut stream, 401, &body).await;
        }
        Decision::Locked => {
            warn!(%peer, "mobile pairing locked after too many attempts");
            let _ = write_json(&mut stream, 429, &json!({"ok": false, "error": "locked"})).await;
        }
        Decision::Expired => {
            let _ = write_json(&mut stream, 410, &json!({"ok": false, "error": "expired"})).await;
        }
        Decision::AlreadyPaired => {
            let _ = write_json(&mut stream, 409, &json!({"ok": false, "error": "paired"})).await;
        }
    }
}

#[cfg(test)]
#[path = "pairing_tests.rs"]
mod tests;

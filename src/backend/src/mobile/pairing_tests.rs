use super::*;
use crate::mobile::pairing_state::{
    attempt, constant_time_eq, generate_code, sanitize_device_name, Decision, PairState,
    DEVICE_NAME_MAX_CHARS, MAX_ATTEMPTS,
};
use rand::rngs::StdRng;
use rand::SeedableRng;
use serde_json::json;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

fn config() -> PairingConfig {
    PairingConfig {
        nickname: "月见·A1".to_string(),
        hostname: "DESKTOP-X".to_string(),
        proxy_port: 8888,
        ca_port: Some(17890),
        fingerprint: "AA:BB:CC".to_string(),
        ips: vec!["192.168.1.5".to_string()],
    }
}

fn state_with(code: &str, ttl: Duration) -> PairState {
    PairState::new(code.to_string(), ttl)
}

#[test]
fn generated_code_is_always_six_digits() {
    let mut rng = StdRng::seed_from_u64(42);
    for _ in 0..50 {
        let code = generate_code(&mut rng);
        assert_eq!(code.len(), 6);
        assert!(code.chars().all(|ch| ch.is_ascii_digit()));
    }
    assert_eq!(generate_code(&mut StdRng::seed_from_u64(0)).len(), 6);
}

#[test]
fn constant_time_eq_basic() {
    assert!(constant_time_eq(b"123456", b"123456"));
    assert!(!constant_time_eq(b"123456", b"123457"));
    assert!(!constant_time_eq(b"123456", b"12345"));
}

#[test]
fn attempt_tracks_failures_lock_and_single_use() {
    let mut state = state_with("123456", Duration::from_secs(60));
    match attempt(&mut state, "000000", "Pixel 4") {
        Decision::Invalid { remaining } => assert_eq!(remaining, 4),
        _ => panic!("expected invalid"),
    }
    assert_eq!(state.failures, 1);
    for expected in [3u32, 2, 1] {
        match attempt(&mut state, "000000", "") {
            Decision::Invalid { remaining } => assert_eq!(remaining, expected),
            _ => panic!("expected invalid"),
        }
    }
    assert!(matches!(
        attempt(&mut state, "000000", ""),
        Decision::Locked
    ));
    assert!(matches!(
        attempt(&mut state, "123456", ""),
        Decision::Locked
    ));
}

#[test]
fn attempt_success_marks_paired_and_rejects_reuse() {
    let mut state = state_with("123456", Duration::from_secs(60));
    match attempt(&mut state, " 123456 ", "Pixel 4") {
        Decision::Paired { device } => assert_eq!(device, "Pixel 4"),
        _ => panic!("expected paired"),
    }
    assert!(state.paired.is_some());
    assert!(!state.is_advertisable());
    assert!(matches!(
        attempt(&mut state, "123456", ""),
        Decision::AlreadyPaired
    ));
}

#[test]
fn attempt_after_expiry_is_expired() {
    let mut state = state_with("123456", Duration::from_millis(10));
    std::thread::sleep(Duration::from_millis(20));
    assert!(matches!(
        attempt(&mut state, "123456", ""),
        Decision::Expired
    ));
}

#[test]
fn device_name_is_sanitized() {
    assert_eq!(sanitize_device_name("  Pixel\t4\n"), "Pixel4");
    assert_eq!(sanitize_device_name("   "), "移动设备");
    let long = "x".repeat(100);
    assert_eq!(
        sanitize_device_name(&long).chars().count(),
        DEVICE_NAME_MAX_CHARS
    );
}

async fn post_pair(port: u16, code: &str) -> (u16, serde_json::Value) {
    let mut stream = TcpStream::connect(("127.0.0.1", port)).await.unwrap();
    let body = json!({"code": code, "device": "Pixel 4"}).to_string();
    let request = format!(
        "POST /pair HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
        body.len(),
        body
    );
    stream.write_all(request.as_bytes()).await.unwrap();
    let mut response = Vec::new();
    stream.read_to_end(&mut response).await.unwrap();
    let text = String::from_utf8_lossy(&response).to_string();
    let status: u16 = text
        .split_whitespace()
        .nth(1)
        .and_then(|value| value.parse().ok())
        .unwrap_or(0);
    let json_body = text
        .split_once("\r\n\r\n")
        .map(|(_, rest)| serde_json::from_str(rest).unwrap_or(json!({})))
        .unwrap_or_else(|| json!({}));
    (status, json_body)
}

#[tokio::test]
async fn server_handshake_lifecycle() {
    let server = PairServer::new();
    let info = server
        .start(config(), Duration::from_secs(10))
        .await
        .unwrap();
    assert_eq!(info.code.len(), 6);
    assert_eq!(info.ttl_sec, 10);
    let status = server.status();
    assert_eq!(status.state, "advertising");
    assert!(status.active);
    assert_eq!(status.remaining_attempts, MAX_ATTEMPTS);
    assert_eq!(status.code, info.code);

    let wrong = if info.code == "000000" {
        "111111"
    } else {
        "000000"
    };
    let (code, body) = post_pair(info.port, wrong).await;
    assert_eq!(code, 401);
    assert_eq!(body["error"], "invalid_code");
    assert_eq!(body["remaining"], 4);
    assert_eq!(server.status().failures, 1);

    let (code, body) = post_pair(info.port, &info.code).await;
    assert_eq!(code, 200);
    assert_eq!(body["ok"], true);
    assert_eq!(body["port"], 8888);
    assert_eq!(body["caPort"], 17890);
    assert_eq!(body["fp"], "AA:BB:CC");
    assert_eq!(body["nickname"], "月见·A1");
    assert_eq!(body["hostname"], "DESKTOP-X");

    let status = server.status();
    assert_eq!(status.state, "paired");
    assert!(!status.active);
    assert_eq!(status.paired_device.as_deref(), Some("Pixel 4"));
    assert!(status.paired_at.is_some());

    let (code, body) = post_pair(info.port, &info.code).await;
    assert_eq!(code, 409);
    assert_eq!(body["error"], "paired");

    server.stop();
    assert_eq!(server.status().state, "idle");
    assert!(!server.status().active);
}

#[tokio::test]
async fn server_locks_after_max_attempts() {
    let server = PairServer::new();
    let info = server
        .start(config(), Duration::from_secs(10))
        .await
        .unwrap();
    let wrong = if info.code == "000000" {
        "111111"
    } else {
        "000000"
    };
    for _ in 0..4 {
        let (code, _) = post_pair(info.port, wrong).await;
        assert_eq!(code, 401);
    }
    let (code, body) = post_pair(info.port, wrong).await;
    assert_eq!(code, 429);
    assert_eq!(body["error"], "locked");
    let status = server.status();
    assert_eq!(status.state, "locked");
    assert_eq!(status.remaining_attempts, 0);
    let (code, _) = post_pair(info.port, &info.code).await;
    assert_eq!(code, 429);
    server.stop();
}

#[tokio::test]
async fn server_reports_expired() {
    let server = PairServer::new();
    let info = server
        .start(config(), Duration::from_millis(60))
        .await
        .unwrap();
    tokio::time::sleep(Duration::from_millis(90)).await;
    assert_eq!(server.status().state, "expired");
    assert!(!server.status().active);
    let (code, body) = post_pair(info.port, &info.code).await;
    assert_eq!(code, 410);
    assert_eq!(body["error"], "expired");
    server.stop();
}

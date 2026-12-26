use std::time::Duration;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use hudsucker::futures::StreamExt;
use hudsucker::tokio_tungstenite::tungstenite::Message;

use super::harness::{
    connect_via_proxy, event_count, frame_detail, next, seen_headers, send_binary, send_close,
    send_ping, send_text, start_harness, wait_for_frames, wait_for_session,
    wait_for_session_counts, wait_for_session_status, wait_for_sessions, wait_until,
};

#[tokio::test]
async fn handshake_is_captured_as_http_101() {
    let harness = start_harness(Duration::from_secs(30), false).await;
    let _client = connect_via_proxy(&harness, "/echo", None).await;
    let session = wait_for_session(&harness.db, Duration::from_secs(5)).await;
    assert_eq!(session.status, "open");
    assert_eq!(session.path, "echo");
    assert!(!session.is_tls);
    let request_id = session.request_id.expect("handshake request id");
    let detail = harness.db.get_request(request_id).await.unwrap().unwrap();
    assert_eq!(detail.request.method, "GET");
    assert!(detail.request.url.starts_with("http://127.0.0.1:"));
    assert!(detail.request.url.ends_with("/echo"));
    assert_eq!(detail.request.source, "proxy");
    assert!(detail.request.logger_captured);
    assert_eq!(detail.response.unwrap().status_code, 101);
}

#[tokio::test]
async fn captures_text_and_binary_frames() {
    let harness = start_harness(Duration::from_secs(30), false).await;
    let mut client = connect_via_proxy(&harness, "/echo", None).await;

    send_text(&mut client, "hello-frame").await;
    match next(&mut client, Duration::from_secs(3)).await {
        Some(Message::Text(text)) => assert_eq!(text.as_str(), "hello-frame"),
        other => panic!("unexpected text echo: {other:?}"),
    }
    send_binary(&mut client, vec![1, 2, 3, 255]).await;
    match next(&mut client, Duration::from_secs(3)).await {
        Some(Message::Binary(data)) => assert_eq!(data.as_ref(), &[1, 2, 3, 255]),
        other => panic!("unexpected binary echo: {other:?}"),
    }

    let session = wait_for_session_counts(&harness.db, Duration::from_secs(5)).await;
    assert_eq!(session.frame_count_c2s, 2);
    assert_eq!(session.frame_count_s2c, 2);
    let frames = wait_for_frames(&harness.db, session.id, 4, Duration::from_secs(5)).await;

    let text = frames
        .iter()
        .find(|frame| frame.direction == "c2s" && frame.frame_type == "text")
        .unwrap();
    assert_eq!(text.size, 11);
    let detail = frame_detail(&harness.db, text.id).await;
    assert_eq!(detail.text.as_deref(), Some("hello-frame"));
    assert!(detail.payload_base64.is_none());

    let binary = frames
        .iter()
        .find(|frame| frame.direction == "c2s" && frame.frame_type == "binary")
        .unwrap();
    assert_eq!(binary.size, 4);
    let detail = frame_detail(&harness.db, binary.id).await;
    assert_eq!(
        STANDARD.decode(detail.payload_base64.unwrap()).unwrap(),
        vec![1, 2, 3, 255]
    );
    assert!(detail.text.is_none());
}

#[tokio::test]
async fn captures_ping_pong_and_close() {
    let harness = start_harness(Duration::from_secs(30), false).await;
    let mut client = connect_via_proxy(&harness, "/echo", None).await;

    send_ping(&mut client, b"hb").await;
    match next(&mut client, Duration::from_secs(3)).await {
        Some(Message::Pong(payload)) => assert_eq!(payload.as_ref(), b"hb"),
        other => panic!("unexpected pong: {other:?}"),
    }
    send_close(&mut client, 1000, "done").await;

    let session = wait_for_session_status(&harness.db, "closed", Duration::from_secs(5)).await;
    assert_eq!(session.close_code, Some(1000));
    assert_eq!(session.close_reason.as_deref(), Some("done"));
    assert!(session.ended_at.is_some());
    let frames = wait_for_frames(&harness.db, session.id, 3, Duration::from_secs(5)).await;
    assert!(frames
        .iter()
        .any(|frame| frame.frame_type == "ping" && frame.direction == "c2s"));
    assert!(frames
        .iter()
        .any(|frame| frame.frame_type == "pong" && frame.direction == "s2c"));
    assert!(frames
        .iter()
        .any(|frame| frame.frame_type == "close" && frame.direction == "c2s"));
}

#[tokio::test]
async fn client_receives_close_handshake_reply() {
    let harness = start_harness(Duration::from_secs(30), false).await;
    let mut client = connect_via_proxy(&harness, "/echo", None).await;
    send_close(&mut client, 1000, "bye").await;

    let received = tokio::time::timeout(Duration::from_secs(3), async {
        loop {
            match client.next().await {
                Some(Ok(Message::Close(_))) => return true,
                Some(Ok(_)) => continue,
                Some(Err(_)) | None => return false,
            }
        }
    })
    .await
    .unwrap_or(false);
    assert!(
        received,
        "client must receive Close frame back instead of bare TCP EOF"
    );
    let session = wait_for_session_status(&harness.db, "closed", Duration::from_secs(5)).await;
    assert_eq!(session.close_code, Some(1000));
    let frames = wait_for_frames(&harness.db, session.id, 2, Duration::from_secs(5)).await;
    assert_eq!(
        frames
            .iter()
            .filter(|frame| frame.frame_type == "close")
            .count(),
        2,
        "both directions should capture the close handshake"
    );
    tokio::time::sleep(Duration::from_millis(150)).await;
    assert_eq!(
        event_count(&harness, "websocket:sessionClosed"),
        1,
        "clean close handshake must emit exactly one sessionClosed event"
    );
}

#[tokio::test]
async fn truncates_one_mib_payload() {
    let harness = start_harness(Duration::from_secs(30), false).await;
    let mut client = connect_via_proxy(&harness, "/echo", None).await;
    let size = 1024 * 1024 + 64;
    send_binary(&mut client, vec![7_u8; size]).await;
    match next(&mut client, Duration::from_secs(15)).await {
        Some(Message::Binary(data)) => assert_eq!(data.len(), size),
        other => panic!("unexpected large echo: {other:?}"),
    }

    let session = wait_for_session(&harness.db, Duration::from_secs(5)).await;
    let frames = wait_for_frames(&harness.db, session.id, 2, Duration::from_secs(10)).await;
    let c2s = frames
        .iter()
        .find(|frame| frame.direction == "c2s")
        .unwrap();
    assert!(c2s.truncated);
    assert_eq!(c2s.size, size as i64);
    assert!(frames
        .iter()
        .filter(|frame| frame.truncated)
        .all(|frame| frame.size == size as i64));

    let detail = frame_detail(&harness.db, c2s.id).await;
    assert!(detail.truncated);
    let stored = STANDARD.decode(detail.payload_base64.unwrap()).unwrap();
    assert_eq!(stored.len(), 1024 * 1024);
}

#[tokio::test]
async fn large_frames_bypass_intercept() {
    let harness = start_harness(Duration::from_secs(30), true).await;
    let mut client = connect_via_proxy(&harness, "/echo", None).await;
    let size = 9 * 1024 * 1024;
    send_binary(&mut client, vec![9_u8; size]).await;
    match next(&mut client, Duration::from_secs(30)).await {
        Some(Message::Binary(data)) => assert_eq!(data.len(), size),
        other => panic!("unexpected large echo: {other:?}"),
    }
    assert!(harness.intercept.queue().is_empty());

    let session = wait_for_session(&harness.db, Duration::from_secs(5)).await;
    let frames = wait_for_frames(&harness.db, session.id, 2, Duration::from_secs(10)).await;
    let c2s = frames
        .iter()
        .find(|frame| frame.direction == "c2s")
        .unwrap();
    assert!(!c2s.is_intercepted);
    assert!(c2s.truncated);
    assert_eq!(c2s.size, size as i64);
}

#[tokio::test]
async fn strips_permessage_deflate() {
    let harness = start_harness(Duration::from_secs(30), false).await;
    let _client = connect_via_proxy(&harness, "/echo", Some("permessage-deflate")).await;
    assert!(
        wait_until(
            || !seen_headers(&harness).is_empty(),
            Duration::from_secs(5)
        )
        .await
    );
    let headers = seen_headers(&harness);
    let origin = headers.last().unwrap();
    assert!(
        origin.get("sec-websocket-extensions").is_none(),
        "proxy must strip extension negotiation before the origin"
    );

    let session = wait_for_session(&harness.db, Duration::from_secs(5)).await;
    let detail = harness
        .db
        .get_request(session.request_id.unwrap())
        .await
        .unwrap()
        .unwrap();
    assert!(detail
        .request
        .headers
        .keys()
        .any(|key| key.eq_ignore_ascii_case("sec-websocket-extensions")));
}

#[tokio::test]
async fn concurrent_sessions_and_clear() {
    let harness = start_harness(Duration::from_secs(30), false).await;
    let mut first = connect_via_proxy(&harness, "/echo", None).await;
    let mut second = connect_via_proxy(&harness, "/echo", None).await;
    send_text(&mut first, "first").await;
    send_text(&mut second, "second").await;
    match next(&mut first, Duration::from_secs(3)).await {
        Some(Message::Text(text)) => assert_eq!(text.as_str(), "first"),
        other => panic!("unexpected first echo: {other:?}"),
    }
    match next(&mut second, Duration::from_secs(3)).await {
        Some(Message::Text(text)) => assert_eq!(text.as_str(), "second"),
        other => panic!("unexpected second echo: {other:?}"),
    }

    let sessions = wait_for_sessions(&harness.db, 2, Duration::from_secs(5)).await;
    assert_eq!(sessions.len(), 2);
    let stats = harness.db.websocket_stats().await.unwrap();
    assert!(stats.total_sessions >= 2);

    harness.db.clear_websocket().await.unwrap();
    assert!(harness
        .db
        .list_websocket_sessions(10, 0)
        .await
        .unwrap()
        .is_empty());
    assert!(harness
        .db
        .list_websocket_frames(sessions[0].id, None, None, 100, 0)
        .await
        .unwrap()
        .is_empty());
}

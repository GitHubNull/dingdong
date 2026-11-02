use std::time::Duration;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use hudsucker::tokio_tungstenite::tungstenite::Message;
use serde_json::json;

use crate::db::Db;
use crate::dto::WsFrameDto;

use super::harness::{
    connect_via_proxy, frame_detail, next, seen_text, send_binary, send_ping, send_text,
    start_harness, wait_for_frames, wait_for_queue, wait_for_session, wait_until,
};

async fn wait_for_frame<F: Fn(&WsFrameDto) -> bool>(
    db: &Db,
    session_id: i64,
    predicate: F,
    timeout: Duration,
) -> WsFrameDto {
    let deadline = tokio::time::Instant::now() + timeout;
    loop {
        let frames = db
            .list_websocket_frames(session_id, None, None, 100, 0)
            .await
            .unwrap();
        if let Some(frame) = frames.iter().find(|frame| predicate(frame)) {
            return frame.clone();
        }
        assert!(
            tokio::time::Instant::now() < deadline,
            "expected websocket frame flag was not persisted"
        );
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

#[tokio::test]
async fn forwards_intercepted_frame() {
    let harness = start_harness(Duration::from_secs(30), true).await;
    let mut client = connect_via_proxy(&harness, "/echo", None).await;
    send_text(&mut client, "forward-me").await;

    let view = wait_for_queue(&harness.intercept, Duration::from_secs(5)).await;
    assert_eq!(view.kind, "websocket");
    assert_eq!(view.direction.as_deref(), Some("c2s"));
    assert_eq!(view.frame_type.as_deref(), Some("text"));
    assert_eq!(view.body, "forward-me");
    assert_eq!(view.content_type, "text/plain");
    assert!(view.frame_id.is_some());

    harness.intercept.forward(&view.id).unwrap();
    let echo_view = wait_for_queue(&harness.intercept, Duration::from_secs(5)).await;
    assert_eq!(echo_view.direction.as_deref(), Some("s2c"));
    assert_eq!(echo_view.body, "forward-me");
    harness.intercept.forward(&echo_view.id).unwrap();
    match next(&mut client, Duration::from_secs(3)).await {
        Some(Message::Text(text)) => assert_eq!(text.as_str(), "forward-me"),
        other => panic!("unexpected echo after forward: {other:?}"),
    }

    let session = wait_for_session(&harness.db, Duration::from_secs(5)).await;
    let frame = wait_for_frame(
        &harness.db,
        session.id,
        |frame| frame.direction == "c2s",
        Duration::from_secs(5),
    )
    .await;
    assert!(frame.is_intercepted);
    assert!(!frame.is_modified);
    assert!(!frame.is_dropped);
    assert!(seen_text(&harness, "forward-me"));
}

#[tokio::test]
async fn modifies_text_and_binary_frames() {
    let harness = start_harness(Duration::from_secs(30), true).await;
    let mut client = connect_via_proxy(&harness, "/echo", None).await;

    send_text(&mut client, "original-text").await;
    let view = wait_for_queue(&harness.intercept, Duration::from_secs(5)).await;
    assert_eq!(view.body, "original-text");
    harness
        .intercept
        .modify(
            &view.id,
            json!({ "modified_frame": { "text": "modified-text" } }),
        )
        .unwrap();
    harness.intercept.forward(&view.id).unwrap();
    let echo_view = wait_for_queue(&harness.intercept, Duration::from_secs(5)).await;
    assert_eq!(echo_view.direction.as_deref(), Some("s2c"));
    assert_eq!(echo_view.body, "modified-text");
    harness.intercept.forward(&echo_view.id).unwrap();
    match next(&mut client, Duration::from_secs(3)).await {
        Some(Message::Text(text)) => assert_eq!(text.as_str(), "modified-text"),
        other => panic!("unexpected modified text echo: {other:?}"),
    }
    assert!(seen_text(&harness, "modified-text"));
    assert!(!seen_text(&harness, "original-text"));

    let session = wait_for_session(&harness.db, Duration::from_secs(5)).await;
    let text_frame = wait_for_frame(
        &harness.db,
        session.id,
        |frame| frame.direction == "c2s" && frame.frame_type == "text",
        Duration::from_secs(5),
    )
    .await;
    let text_detail = frame_detail(&harness.db, text_frame.id).await;
    assert!(text_detail.is_modified);
    assert_eq!(text_detail.text.as_deref(), Some("modified-text"));

    send_binary(&mut client, vec![1, 2, 3]).await;
    let view = wait_for_queue(&harness.intercept, Duration::from_secs(5)).await;
    assert_eq!(view.frame_type.as_deref(), Some("binary"));
    assert_eq!(view.content_type, "application/octet-stream");
    assert_eq!(view.body, STANDARD.encode([1, 2, 3]));
    harness
        .intercept
        .modify(
            &view.id,
            json!({ "modified_frame": { "payloadBase64": STANDARD.encode([9, 8, 7]) } }),
        )
        .unwrap();
    harness.intercept.forward(&view.id).unwrap();
    let echo_view = wait_for_queue(&harness.intercept, Duration::from_secs(5)).await;
    assert_eq!(echo_view.direction.as_deref(), Some("s2c"));
    assert_eq!(echo_view.body, STANDARD.encode([9, 8, 7]));
    harness.intercept.forward(&echo_view.id).unwrap();
    match next(&mut client, Duration::from_secs(3)).await {
        Some(Message::Binary(data)) => assert_eq!(data.as_ref(), &[9, 8, 7]),
        other => panic!("unexpected modified binary echo: {other:?}"),
    }
    assert!(seen_text(&harness, "binary:090807"));

    let binary_frame = wait_for_frame(
        &harness.db,
        session.id,
        |frame| frame.direction == "c2s" && frame.frame_type == "binary",
        Duration::from_secs(5),
    )
    .await;
    let binary_detail = frame_detail(&harness.db, binary_frame.id).await;
    assert!(binary_detail.is_modified);
    assert_eq!(
        STANDARD
            .decode(binary_detail.payload_base64.unwrap())
            .unwrap(),
        vec![9, 8, 7]
    );
}

#[tokio::test]
async fn drops_intercepted_frame() {
    let harness = start_harness(Duration::from_secs(30), true).await;
    let mut client = connect_via_proxy(&harness, "/echo", None).await;
    send_text(&mut client, "drop-me").await;
    let view = wait_for_queue(&harness.intercept, Duration::from_secs(5)).await;
    harness.intercept.drop_request(&view.id).unwrap();

    assert!(
        next(&mut client, Duration::from_millis(600))
            .await
            .is_none(),
        "dropped frame must not be echoed"
    );
    assert!(!seen_text(&harness, "drop-me"));
    let session = wait_for_session(&harness.db, Duration::from_secs(5)).await;
    let frame = wait_for_frame(
        &harness.db,
        session.id,
        |frame| frame.direction == "c2s" && frame.is_dropped,
        Duration::from_secs(5),
    )
    .await;
    assert!(frame.is_intercepted);
    assert!(!frame.is_modified);
}

#[tokio::test]
async fn timeout_forwards_original_frame() {
    let harness = start_harness(Duration::from_millis(300), true).await;
    let mut client = connect_via_proxy(&harness, "/echo", None).await;
    send_text(&mut client, "timeout-me").await;

    match next(&mut client, Duration::from_secs(3)).await {
        Some(Message::Text(text)) => assert_eq!(text.as_str(), "timeout-me"),
        other => panic!("timeout should forward the original frame: {other:?}"),
    }
    assert!(
        wait_until(
            || harness.intercept.queue().is_empty(),
            Duration::from_secs(2)
        )
        .await
    );
    assert!(seen_text(&harness, "timeout-me"));
    let session = wait_for_session(&harness.db, Duration::from_secs(5)).await;
    let frame = wait_for_frame(
        &harness.db,
        session.id,
        |frame| frame.direction == "c2s",
        Duration::from_secs(5),
    )
    .await;
    assert!(frame.is_intercepted);
    assert!(!frame.is_modified);
    assert!(!frame.is_dropped);
}

#[tokio::test]
async fn control_frames_bypass_backlog() {
    let harness = start_harness(Duration::from_secs(30), true).await;
    let mut client = connect_via_proxy(&harness, "/echo", None).await;

    send_text(&mut client, "held").await;
    let view = wait_for_queue(&harness.intercept, Duration::from_secs(5)).await;
    assert_eq!(view.body, "held");

    send_text(&mut client, "backlog-1").await;
    send_text(&mut client, "backlog-2").await;
    send_ping(&mut client, b"barrier").await;
    match next(&mut client, Duration::from_secs(3)).await {
        Some(Message::Pong(payload)) => assert_eq!(payload.as_ref(), b"barrier"),
        other => panic!("control frame must bypass the held data frame: {other:?}"),
    }

    harness.intercept.forward(&view.id).unwrap();
    let echo_view = wait_for_queue(&harness.intercept, Duration::from_secs(5)).await;
    assert_eq!(echo_view.direction.as_deref(), Some("s2c"));
    assert_eq!(echo_view.body, "held");
    harness.intercept.forward(&echo_view.id).unwrap();
    let mut received = Vec::new();
    while received.len() < 3 {
        match next(&mut client, Duration::from_secs(3)).await {
            Some(Message::Text(text)) => received.push(text.to_string()),
            Some(Message::Ping(_)) | Some(Message::Pong(_)) => continue,
            other => panic!("unexpected backlog echo: {other:?}"),
        }
    }
    assert_eq!(received, vec!["held", "backlog-1", "backlog-2"]);
    assert!(seen_text(&harness, "backlog-1"));
    assert!(seen_text(&harness, "backlog-2"));
    assert!(harness.intercept.queue().is_empty());

    let session = wait_for_session(&harness.db, Duration::from_secs(5)).await;
    let frames = wait_for_frames(&harness.db, session.id, 6, Duration::from_secs(5)).await;
    let intercepted = frames
        .iter()
        .filter(|frame| frame.direction == "c2s" && frame.is_intercepted)
        .count();
    assert_eq!(intercepted, 1, "only the held frame should be intercepted");
}

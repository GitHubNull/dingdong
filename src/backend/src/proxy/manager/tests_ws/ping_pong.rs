use std::collections::BTreeSet;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use hudsucker::futures::{SinkExt, StreamExt};
use hudsucker::tokio_tungstenite::accept_async;
use hudsucker::tokio_tungstenite::tungstenite::Message;
use tokio::net::TcpListener;

use super::harness::{connect_via_proxy, send_ping, start_harness_with_origin, wait_for_session};

#[tokio::test]
async fn ping_pong_forwarding_does_not_duplicate_responses() {
    let origin_listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin_listener.local_addr().unwrap().port();
    let origin_pongs = Arc::new(Mutex::new(Vec::<Vec<u8>>::new()));
    let origin_pongs_writer = Arc::clone(&origin_pongs);

    tokio::spawn(async move {
        let Ok((stream, _)) = origin_listener.accept().await else {
            return;
        };
        let Ok(socket) = accept_async(stream).await else {
            return;
        };
        let (mut sink, mut stream) = socket.split();
        let mut ticker = tokio::time::interval(Duration::from_millis(80));
        let mut sent = 0u8;
        loop {
            tokio::select! {
                _ = ticker.tick(), if sent < 3 => {
                    sent += 1;
                    let payload = format!("s-ping-{sent}");
                    if sink.send(Message::Ping(payload.into_bytes().into())).await.is_err() {
                        break;
                    }
                }
                msg = stream.next() => match msg {
                    Some(Ok(Message::Pong(p))) => origin_pongs_writer.lock().unwrap().push(p.to_vec()),
                    Some(Ok(_)) => {}
                    Some(Err(_)) | None => break,
                },
            }
        }
    });

    let harness =
        start_harness_with_origin(Duration::from_secs(30), false, Some(origin_port)).await;
    let mut client = connect_via_proxy(&harness, "/ping-pong-dedup", None).await;
    for i in 1..=3 {
        send_ping(&mut client, format!("c-ping-{i}").as_bytes()).await;
    }

    let mut client_pongs = Vec::<Vec<u8>>::new();
    let mut server_pings = Vec::<Vec<u8>>::new();
    let deadline = tokio::time::Instant::now() + Duration::from_millis(700);
    while tokio::time::Instant::now() < deadline {
        match tokio::time::timeout(Duration::from_millis(80), client.next()).await {
            Ok(Some(Ok(Message::Pong(p)))) => client_pongs.push(p.to_vec()),
            Ok(Some(Ok(Message::Ping(p)))) => server_pings.push(p.to_vec()),
            Ok(Some(Ok(_))) => {}
            Ok(Some(Err(_))) | Ok(None) => break,
            Err(_) => {}
        }
    }

    let mut expected_client_pongs = BTreeSet::new();
    for i in 1..=3 {
        expected_client_pongs.insert(format!("c-ping-{i}").into_bytes());
    }
    assert_eq!(
        client_pongs.iter().cloned().collect::<BTreeSet<_>>(),
        expected_client_pongs,
        "client must receive exactly one pong per client ping, got {client_pongs:?}"
    );
    assert_eq!(client_pongs.len(), 3, "client received duplicate pongs");
    assert_eq!(
        server_pings.len(),
        3,
        "all server pings must still reach client"
    );

    let mut expected_origin_pongs = BTreeSet::new();
    for i in 1..=3 {
        expected_origin_pongs.insert(format!("s-ping-{i}").into_bytes());
    }
    {
        let origin_received = origin_pongs.lock().unwrap();
        assert_eq!(
            origin_received.iter().cloned().collect::<BTreeSet<_>>(),
            expected_origin_pongs,
            "origin must receive exactly one pong per server ping, got {origin_received:?}"
        );
        assert_eq!(
            origin_received.len(),
            3,
            "origin received duplicate pongs: {origin_received:?}"
        );
    }

    let session = wait_for_session(&harness.db, Duration::from_secs(5)).await;
    let frames =
        super::harness::wait_for_frames(&harness.db, session.id, 12, Duration::from_secs(5)).await;
    tokio::time::sleep(Duration::from_millis(100)).await;
    let all = harness
        .db
        .list_websocket_frames(session.id, None, None, 100, 0)
        .await
        .unwrap();
    assert_eq!(
        all.len(),
        12,
        "expected 6 pings and 6 pongs captured in DB, got {} ({} waited)",
        all.len(),
        frames.len()
    );
    for (direction, kind) in [
        ("c2s", "ping"),
        ("s2c", "pong"),
        ("s2c", "ping"),
        ("c2s", "pong"),
    ] {
        let count = all
            .iter()
            .filter(|f| f.direction == direction && f.frame_type == kind)
            .count();
        assert_eq!(count, 3, "expected 3 {direction} {kind} frames in DB");
    }

    send_close_clean(&mut client).await;
}

async fn send_close_clean(
    client: &mut hudsucker::tokio_tungstenite::WebSocketStream<tokio::net::TcpStream>,
) {
    let _ = client
        .send(Message::Close(Some(
            hudsucker::tokio_tungstenite::tungstenite::protocol::CloseFrame {
                code: 1000.into(),
                reason: "done".into(),
            },
        )))
        .await;
}

use std::net::SocketAddr;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use hudsucker::tokio_tungstenite::tungstenite::protocol::CloseFrame;
use hudsucker::tokio_tungstenite::tungstenite::{Message, Utf8Bytes};

use crate::intercept::ModifiedFrame;
use crate::proxy::ws_frame::{apply_frame_modification, close_frame_parts, message_payload};
use crate::proxy::ws_session::{
    c2s_info, normalize_ws_uri, s2c_info, session_key, to_ws_url, url_host,
};

#[test]
fn converts_http_urls_to_ws_schemes() {
    assert_eq!(
        to_ws_url("https://example.com/ws?x=1"),
        "wss://example.com/ws?x=1"
    );
    assert_eq!(to_ws_url("http://example.com/ws"), "ws://example.com/ws");
    assert_eq!(to_ws_url("wss://example.com/ws"), "wss://example.com/ws");
}

#[test]
fn normalizes_upgrade_uris_to_ws_urls() {
    let uri: hudsucker::hyper::Uri = "http://example.com/chat?room=1".parse().unwrap();
    assert_eq!(normalize_ws_uri(&uri), "ws://example.com/chat?room=1");
    let uri: hudsucker::hyper::Uri = "https://example.com/chat".parse().unwrap();
    assert_eq!(normalize_ws_uri(&uri), "wss://example.com/chat");
    let uri: hudsucker::hyper::Uri = "wss://example.com/chat".parse().unwrap();
    assert_eq!(normalize_ws_uri(&uri), "wss://example.com/chat");
}

#[test]
fn derives_session_key_from_addr_and_url() {
    let addr: SocketAddr = "127.0.0.1:51000".parse().unwrap();
    let key = session_key(addr, "wss://example.com/ws");
    assert_eq!(key, "127.0.0.1:51000|wss://example.com/ws");
}

#[test]
fn extracts_host_from_ws_url() {
    assert_eq!(url_host("wss://api.example.com:8443/ws"), "api.example.com");
    assert_eq!(url_host("ws://example.com"), "example.com");
}

#[test]
fn splits_close_frame_parts() {
    let frame = CloseFrame {
        code: hudsucker::tokio_tungstenite::tungstenite::protocol::frame::coding::CloseCode::Normal,
        reason: Utf8Bytes::from("done"),
    };
    let (code, reason) = close_frame_parts(Some(&frame));
    assert_eq!(code, Some(1000));
    assert_eq!(reason, "done");
    assert_eq!(close_frame_parts(None), (None, String::new()));
}

#[test]
fn extracts_payload_from_messages() {
    assert_eq!(message_payload(&Message::text("hello")), b"hello".to_vec());
    assert_eq!(
        message_payload(&Message::Binary(vec![1, 2].into())),
        vec![1, 2]
    );
}

#[test]
fn applies_frame_modifications() {
    let (message, payload) = apply_frame_modification(
        Message::text("original"),
        &ModifiedFrame {
            text: Some("changed".to_string()),
            payload_base64: None,
        },
    );
    assert_eq!(message, Message::text("changed"));
    assert_eq!(payload, Some(b"changed".to_vec()));

    let (message, payload) = apply_frame_modification(
        Message::Binary(vec![1].into()),
        &ModifiedFrame {
            text: None,
            payload_base64: Some(STANDARD.encode([9, 8])),
        },
    );
    assert_eq!(message, Message::Binary(vec![9, 8].into()));
    assert_eq!(payload, Some(vec![9, 8]));

    let (message, payload) =
        apply_frame_modification(Message::text("keep"), &ModifiedFrame::default());
    assert_eq!(message, Message::text("keep"));
    assert!(payload.is_none());
}

#[test]
fn context_info_maps_direction_and_key() {
    let addr: SocketAddr = "127.0.0.1:51000".parse().unwrap();
    let uri: hudsucker::hyper::Uri = "wss://example.com/ws".parse().unwrap();
    let (direction, key, url) = c2s_info(addr, &uri);
    assert_eq!(direction, "c2s");
    assert_eq!(key, "127.0.0.1:51000|wss://example.com/ws");
    assert_eq!(url, "wss://example.com/ws");

    let (direction, key, _) = s2c_info(addr, &uri);
    assert_eq!(direction, "s2c");
    assert_eq!(key, "127.0.0.1:51000|wss://example.com/ws");
}

#[test]
fn classifies_close_handshake_protocol_errors_as_benign() {
    use hudsucker::tokio_tungstenite::tungstenite::error::ProtocolError;
    use hudsucker::tokio_tungstenite::tungstenite::Error as WsError;

    assert!(super::is_benign_close_error(&WsError::Protocol(
        ProtocolError::SendAfterClosing
    )));
    assert!(super::is_benign_close_error(&WsError::Protocol(
        ProtocolError::ReceivedAfterClosing
    )));
    assert!(!super::is_benign_close_error(&WsError::Protocol(
        ProtocolError::NonZeroReservedBits
    )));
    assert!(!super::is_benign_close_error(&WsError::ConnectionClosed));
}

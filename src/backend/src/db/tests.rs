use std::collections::HashMap;

use super::*;

fn sample_request() -> RequestInsert {
    RequestInsert {
        project_id: 1,
        method: "POST".to_string(),
        url: "https://example.com/api".to_string(),
        host: "example.com".to_string(),
        path: "/api".to_string(),
        query: Some("a=1".to_string()),
        headers: HashMap::from([("Content-Type".to_string(), "application/json".to_string())]),
        body: br#"{"hello":"world"}"#.to_vec(),
        content_type: Some("application/json".to_string()),
        timestamp: "2026-10-25T12:00:00.000Z".to_string(),
        port: 443,
        ip_address: Some("127.0.0.1".to_string()),
        is_tls: true,
        has_params: true,
        has_body_params: false,
        listen_port: Some(8888),
        is_modified: false,
        file_extension: None,
        user_agent: Some("test-agent".to_string()),
        referrer: None,
        start_time: Some("2026-10-25T12:00:00.000Z".to_string()),
        end_time: Some("2026-10-25T12:00:01.000Z".to_string()),
        page_title: None,
        note: None,
        color: None,
        source: "proxy".to_string(),
        logger_captured: false,
    }
}

#[tokio::test]
async fn stores_and_updates_websocket_sessions_and_frames() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();

    let session_id = db
        .insert_ws_session(WsSessionInsert {
            request_id: None,
            project_id: 1,
            url: "wss://example.com/ws".to_string(),
            host: "example.com".to_string(),
            path: "/ws".to_string(),
            is_tls: true,
            client_addr: Some("127.0.0.1:51000".to_string()),
            listen_port: Some(8888),
            started_at: "2026-11-02T10:00:00.000Z".to_string(),
        })
        .await
        .unwrap();

    let frame_id = db
        .insert_ws_frame(WsFrameInsert {
            session_id,
            direction: "c2s".to_string(),
            frame_type: "text".to_string(),
            payload: br#"{"ping":true}"#.to_vec(),
            size: 13,
            truncated: false,
            is_intercepted: false,
            timestamp: "2026-11-02T10:00:01.000Z".to_string(),
        })
        .await
        .unwrap();
    db.insert_ws_frame(WsFrameInsert {
        session_id,
        direction: "s2c".to_string(),
        frame_type: "binary".to_string(),
        payload: vec![0xde, 0xad],
        size: 2,
        truncated: false,
        is_intercepted: false,
        timestamp: "2026-11-02T10:00:02.000Z".to_string(),
    })
    .await
    .unwrap();

    let sessions = db.list_websocket_sessions(100, 0).await.unwrap();
    assert_eq!(sessions.len(), 1);
    assert_eq!(sessions[0].id, session_id);
    assert_eq!(sessions[0].frame_count_c2s, 1);
    assert_eq!(sessions[0].frame_count_s2c, 1);
    assert_eq!(sessions[0].byte_count_c2s, 13);
    assert_eq!(sessions[0].byte_count_s2c, 2);
    assert_eq!(sessions[0].status, "open");

    let frames = db
        .list_websocket_frames(session_id, None, None, 100, 0)
        .await
        .unwrap();
    assert_eq!(frames.len(), 2);

    let detail = db.get_websocket_frame(frame_id).await.unwrap().unwrap();
    assert_eq!(detail.text.as_deref(), Some(r#"{"ping":true}"#));
    assert!(detail.payload_base64.is_none());

    db.update_ws_frame(
        frame_id,
        Some(br#"{"ping":false}"#.to_vec()),
        true,
        true,
        false,
        None,
    )
    .await
    .unwrap();
    let detail = db.get_websocket_frame(frame_id).await.unwrap().unwrap();
    assert!(detail.is_modified);
    assert_eq!(detail.text.as_deref(), Some(r#"{"ping":false}"#));
    assert_eq!(detail.size, 14);

    db.close_ws_session(session_id, Some(1000), Some("done".to_string()), false)
        .await
        .unwrap();
    let sessions = db.list_websocket_sessions(100, 0).await.unwrap();
    assert_eq!(sessions[0].status, "closed");
    assert_eq!(sessions[0].close_code, Some(1000));
    assert!(sessions[0].ended_at.is_some());

    let stats = db.websocket_stats().await.unwrap();
    assert_eq!(stats.total_frames, 2);
    assert_eq!(stats.c2s_frames, 1);
    assert_eq!(stats.open_sessions, 0);
    assert_eq!(stats.total_sessions, 1);

    assert_eq!(db.delete_ws_sessions(vec![session_id]).await.unwrap(), 1);
    assert_eq!(db.websocket_stats().await.unwrap().total_frames, 0);

    // 错误终结后收到对端关闭帧：升级为干净关闭并保留 ended_at。
    let upgrade_id = db
        .insert_ws_session(WsSessionInsert {
            request_id: None,
            project_id: 1,
            url: "ws://b.test/".to_string(),
            host: "b.test".to_string(),
            path: "/".to_string(),
            is_tls: false,
            client_addr: None,
            listen_port: None,
            started_at: String::new(),
        })
        .await
        .unwrap();
    db.close_ws_session(upgrade_id, None, None, true)
        .await
        .unwrap();
    let sessions = db.list_websocket_sessions(100, 0).await.unwrap();
    let errored = sessions.iter().find(|s| s.id == upgrade_id).unwrap();
    assert_eq!(errored.status, "error");
    let ended_at = errored.ended_at.clone();
    db.upgrade_ws_session_close(upgrade_id, 1000, Some("late".to_string()))
        .await
        .unwrap();
    let sessions = db.list_websocket_sessions(100, 0).await.unwrap();
    let upgraded = sessions.iter().find(|s| s.id == upgrade_id).unwrap();
    assert_eq!(upgraded.status, "closed");
    assert_eq!(upgraded.close_code, Some(1000));
    assert_eq!(upgraded.close_reason.as_deref(), Some("late"));
    assert_eq!(upgraded.ended_at, ended_at);

    db.insert_ws_session(WsSessionInsert {
        request_id: None,
        project_id: 1,
        url: "ws://a.test/".to_string(),
        host: "a.test".to_string(),
        path: "/".to_string(),
        is_tls: false,
        client_addr: None,
        listen_port: None,
        started_at: String::new(),
    })
    .await
    .unwrap();
    db.clear_websocket().await.unwrap();
    let stats = db.websocket_stats().await.unwrap();
    assert_eq!(stats.total_sessions, 0);
    assert_eq!(stats.total_frames, 0);
}

#[tokio::test]
async fn switches_database_path_and_writer() {
    let temp = tempfile::tempdir().unwrap();
    let first_path = temp.path().join("first").join("dingdong.db");
    let second_path = temp.path().join("second").join("dingdong.db");
    std::fs::create_dir_all(second_path.parent().unwrap()).unwrap();
    let second = Db::new(second_path.clone()).unwrap();
    drop(second);

    let db = Db::new(first_path.clone()).unwrap();
    db.insert_request(sample_request()).await.unwrap();
    assert_eq!(db.request_count().await.unwrap(), 1);

    db.switch_to(second_path.clone()).await.unwrap();
    assert_eq!(db.path(), second_path);
    assert_eq!(db.request_count().await.unwrap(), 0);

    db.insert_request(sample_request()).await.unwrap();
    assert_eq!(db.request_count().await.unwrap(), 1);

    let missing = temp.path().join("missing.db");
    assert!(db.switch_to(missing).await.is_err());
    assert_eq!(db.path(), second_path);
    assert_eq!(db.request_count().await.unwrap(), 1);
}

#[tokio::test]
async fn stores_reads_updates_and_deletes_requests() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();

    let (request_id, sequence) = db.insert_request(sample_request()).await.unwrap();
    assert_eq!(sequence, 1);
    db.insert_response(ResponseInsert {
        request_id,
        status_code: 201,
        status: "Created".to_string(),
        headers: HashMap::new(),
        body: b"created".to_vec(),
        content_type: Some("text/plain".to_string()),
        size: 7,
        duration: 42,
        timestamp: "2026-10-25T12:00:01.000Z".to_string(),
        promote_logger: false,
    })
    .await
    .unwrap();

    let list = db.get_requests(100, 0).await.unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].status_code, 201);
    assert_eq!(list[0].body, "");

    let detail = db.get_request(request_id).await.unwrap().unwrap();
    assert_eq!(detail.request.status_code, 201);
    assert_eq!(detail.response.unwrap().body, "Y3JlYXRlZA==");

    db.update_metadata(
        request_id,
        Some("note".to_string()),
        Some("red".to_string()),
    )
    .await
    .unwrap();
    let detail = db.get_request(request_id).await.unwrap().unwrap();
    assert_eq!(detail.request.note.as_deref(), Some("note"));
    assert_eq!(detail.request.color.as_deref(), Some("red"));

    assert_eq!(db.statistics().await.unwrap().total_requests, 1);
    assert_eq!(db.request_count().await.unwrap(), 1);
    db.delete_request(request_id).await.unwrap();
    assert_eq!(db.request_count().await.unwrap(), 0);
}

#[tokio::test]
async fn main_list_and_counts_exclude_replay_sources() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();

    let mut proxied = sample_request();
    proxied.url = "https://example.com/proxied".to_string();
    let (proxied_id, _) = db.insert_request(proxied).await.unwrap();

    let mut replayed = sample_request();
    replayed.url = "https://example.com/replayed".to_string();
    replayed.source = "replay".to_string();
    replayed.logger_captured = true;
    let (replayed_id, _) = db.insert_request(replayed).await.unwrap();

    let items = db.get_requests(10, 0).await.unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0].id, proxied_id);
    assert_eq!(db.request_count().await.unwrap(), 1);
    assert_eq!(db.statistics().await.unwrap().total_requests, 1);

    // 详情仍可按 ID 查询（流量日志详情依赖它）
    let detail = db.get_request(replayed_id).await.unwrap().unwrap();
    assert_eq!(detail.request.source, "replay");
    // 流量日志列表仍包含重放条目
    let (traffic, total, _) = db.list_traffic_requests(None, 10).await.unwrap();
    assert_eq!(total, 1);
    assert_eq!(traffic[0].id, replayed_id);
}

#[tokio::test]
async fn startup_merges_legacy_websocket_sources() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let mut legacy = sample_request();
    legacy.url = "https://example.com/ws-handshake".to_string();
    legacy.source = "websocket".to_string();
    let (legacy_id, _) = db.insert_request(legacy).await.unwrap();

    // 再次 initialize 模拟重启维护（merge_legacy_sources 在启动时执行）
    let connection =
        rusqlite::Connection::open(temp.path().join("data").join("dingdong.db")).unwrap();
    crate::db::schema::initialize(&connection).unwrap();
    drop(connection);

    let detail = db.get_request(legacy_id).await.unwrap().unwrap();
    assert_eq!(detail.request.source, "proxy");
}

fn response_for(request_id: i64, promote_logger: bool) -> ResponseInsert {
    ResponseInsert {
        request_id,
        status_code: 200,
        status: "200 OK".to_string(),
        headers: HashMap::new(),
        body: b"ok".to_vec(),
        content_type: Some("text/plain".to_string()),
        size: 2,
        duration: 5,
        timestamp: "2026-10-25T12:00:01.000Z".to_string(),
        promote_logger,
    }
}

#[tokio::test]
async fn traffic_entries_paginate_promote_and_clear() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();

    let mut captured = sample_request();
    captured.url = "https://example.com/captured".to_string();
    captured.logger_captured = true;
    let (captured_id, _) = db.insert_request(captured).await.unwrap();

    let mut pending = sample_request();
    pending.url = "https://example.com/pending".to_string();
    pending.source = "replay".to_string();
    let (pending_id, _) = db.insert_request(pending).await.unwrap();
    db.insert_response(response_for(pending_id, true))
        .await
        .unwrap();

    let mut ignored = sample_request();
    ignored.url = "https://example.com/ignored".to_string();
    let (ignored_id, _) = db.insert_request(ignored).await.unwrap();
    db.insert_response(response_for(ignored_id, false))
        .await
        .unwrap();

    let (items, total, has_more) = db.list_traffic_requests(None, 200).await.unwrap();
    assert_eq!(total, 2);
    assert_eq!(items.len(), 2);
    assert_eq!(items[0].id, pending_id);
    assert!(items[0].logger_captured);
    assert_eq!(items[0].source, "replay");
    assert_eq!(items[0].status_code, 200);
    assert_eq!(items[1].id, captured_id);
    assert!(!has_more);

    let (items, total, has_more) = db.list_traffic_requests(None, 1).await.unwrap();
    assert_eq!(total, 2);
    assert_eq!(items.len(), 1);
    assert!(has_more);
    let (items, _, has_more) = db.list_traffic_requests(Some(pending_id), 1).await.unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0].id, captured_id);
    assert!(!has_more);

    assert_eq!(
        db.remove_traffic_entries(vec![captured_id]).await.unwrap(),
        1
    );
    let (items, total, _) = db.list_traffic_requests(None, 200).await.unwrap();
    assert_eq!(total, 1);
    assert_eq!(items[0].id, pending_id);

    assert_eq!(db.clear_traffic().await.unwrap(), 1);
    let (items, total, _) = db.list_traffic_requests(None, 200).await.unwrap();
    assert!(items.is_empty());
    assert_eq!(total, 0);

    // 清空只清除日志标记，数据仍然完整；主列表计数排除 replay 来源（2 = 代理 + 忽略条目）。
    assert_eq!(db.request_count().await.unwrap(), 2);
    let detail = db.get_request(pending_id).await.unwrap().unwrap();
    assert!(!detail.request.logger_captured);
}

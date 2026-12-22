use super::*;

#[tokio::test]
async fn websocket_frame_feed_sorts_by_whitelisted_fields() {
    async fn feed_ids(
        db: &Db,
        session_id: i64,
        sort: Option<&str>,
        order: Option<&str>,
    ) -> Vec<i64> {
        db.list_websocket_frame_feed(
            None,
            None,
            Some(session_id),
            None,
            sort.map(str::to_string),
            order.map(str::to_string),
            100,
            0,
        )
        .await
        .unwrap()
        .rows
        .into_iter()
        .map(|row| row.id)
        .collect()
    }

    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let session_id = db
        .insert_ws_session(WsSessionInsert {
            request_id: None,
            project_id: 1,
            url: "ws://sort.test/ws".to_string(),
            host: "sort.test".to_string(),
            path: "/ws".to_string(),
            is_tls: false,
            client_addr: None,
            listen_port: Some(8888),
            started_at: "2026-11-02T10:00:00.000Z".to_string(),
        })
        .await
        .unwrap();

    let insert =
        |direction: &str, frame_type: &str, size: i64, truncated: bool, timestamp: &str| {
            WsFrameInsert {
                session_id,
                direction: direction.to_string(),
                frame_type: frame_type.to_string(),
                payload: vec![b'x'; size as usize],
                size,
                truncated,
                is_intercepted: false,
                timestamp: timestamp.to_string(),
            }
        };
    let inserts = vec![
        insert("c2s", "text", 30, false, "2026-11-02T10:00:01.000Z"),
        insert("s2c", "binary", 10, true, "2026-11-02T10:00:03.000Z"),
        insert("c2s", "ping", 50, false, "2026-11-02T10:00:02.000Z"),
        insert("s2c", "text", 20, false, "2026-11-02T10:00:04.000Z"),
    ];
    let mut ids = Vec::new();
    for data in inserts {
        ids.push(db.insert_ws_frame(data).await.unwrap());
    }
    let (f1, f2, f3, f4) = (ids[0], ids[1], ids[2], ids[3]);
    db.update_ws_frame(f3, None, true, true, false, None)
        .await
        .unwrap();
    db.update_ws_frame(f4, None, true, true, true, None)
        .await
        .unwrap();

    assert_eq!(
        feed_ids(&db, session_id, None, None).await,
        vec![f4, f3, f2, f1]
    );
    assert_eq!(
        feed_ids(&db, session_id, Some("size"), Some("asc")).await,
        vec![f2, f4, f1, f3]
    );
    assert_eq!(
        feed_ids(&db, session_id, Some("size"), Some("desc")).await,
        vec![f3, f1, f4, f2]
    );
    assert_eq!(
        feed_ids(&db, session_id, Some("id"), Some("asc")).await,
        vec![f1, f2, f3, f4]
    );
    assert_eq!(
        feed_ids(&db, session_id, Some("direction"), Some("asc")).await,
        vec![f3, f1, f4, f2]
    );
    assert_eq!(
        feed_ids(&db, session_id, Some("type"), Some("asc")).await,
        vec![f2, f3, f4, f1]
    );
    assert_eq!(
        feed_ids(&db, session_id, Some("timestamp"), Some("asc")).await,
        vec![f1, f3, f2, f4]
    );
    assert_eq!(
        feed_ids(&db, session_id, Some("flags"), Some("asc")).await,
        vec![f1, f2, f3, f4]
    );
    assert_eq!(
        feed_ids(&db, session_id, Some("flags"), Some("desc")).await,
        vec![f4, f3, f2, f1]
    );
    assert_eq!(
        feed_ids(
            &db,
            session_id,
            Some("size; DROP TABLE websocket_frames"),
            Some("asc")
        )
        .await,
        vec![f4, f3, f2, f1]
    );
}

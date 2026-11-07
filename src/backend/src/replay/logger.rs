//! 重放流量写入 requests 表：来源记为 `replay`，只进流量日志（主列表查询排除），
//! 判定走与代理一致的捕获过滤器两阶段（IncludeNow / Pending / Discard）。
//! 与代理不同：不发 request:captured / response:captured 事件。
//! 条目进入流量日志（IncludeNow 带响应、Pending 提升、无响应的失败重放）时发 traffic:entryPromoted。

use std::collections::HashMap;

use tracing::warn;

use crate::db::{Db, RequestInsert, ResponseInsert};
use crate::events::{EventSink, TRAFFIC_ENTRY_PROMOTED};
use crate::proxy::{self, non_empty, params};
use crate::traffic::TrafficService;

pub struct ReplayTrafficFacts {
    pub method: String,
    pub url: String,
    pub host: String,
    pub path: String,
    pub query: Option<String>,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
    pub content_type: Option<String>,
    pub is_tls: bool,
    pub port: i64,
}

pub struct ReplayTrafficOutcome {
    pub duration: i64,
    pub status_code: i64,
    pub status: String,
    pub response_headers: HashMap<String, String>,
    pub response_body: Vec<u8>,
    pub response_content_type: Option<String>,
}

#[allow(clippy::too_many_arguments)]
pub fn facts(
    method: &str,
    url_text: &str,
    host: &str,
    path: &str,
    query: &Option<String>,
    headers: &HashMap<String, String>,
    body: &[u8],
    url: &reqwest::Url,
) -> ReplayTrafficFacts {
    ReplayTrafficFacts {
        method: method.to_string(),
        url: url_text.to_string(),
        host: host.to_string(),
        path: path.to_string(),
        query: query.clone(),
        headers: headers.clone(),
        body: body.to_vec(),
        content_type: non_empty(header_lookup(headers, "content-type")),
        is_tls: url.scheme().eq_ignore_ascii_case("https"),
        port: url.port_or_known_default().map_or(0, i64::from),
    }
}

pub fn outcome(
    duration: i64,
    status_code: i64,
    status: &str,
    response_headers: &HashMap<String, String>,
    raw_body: &[u8],
) -> ReplayTrafficOutcome {
    ReplayTrafficOutcome {
        duration,
        status_code,
        status: status.to_string(),
        response_headers: response_headers.clone(),
        response_body: raw_body.to_vec(),
        response_content_type: non_empty(header_lookup(response_headers, "content-type")),
    }
}

pub async fn record_traffic(
    db: &Db,
    traffic: &TrafficService,
    emit: &EventSink,
    request: &ReplayTrafficFacts,
    outcome: Option<ReplayTrafficOutcome>,
) {
    let timestamp = proxy::now();
    let user_agent = proxy::non_empty(header_lookup(&request.headers, "user-agent"));
    let referrer = proxy::non_empty(header_lookup(&request.headers, "referer"));
    let mut data = RequestInsert {
        project_id: 1,
        method: request.method.clone(),
        url: request.url.clone(),
        host: request.host.clone(),
        path: request.path.clone(),
        query: request.query.clone(),
        headers: request.headers.clone(),
        body: request.body.clone(),
        content_type: request.content_type.clone(),
        timestamp: timestamp.clone(),
        port: request.port,
        listen_port: None,
        ip_address: None,
        is_tls: request.is_tls,
        has_params: request.query.is_some(),
        has_body_params: params::has_body_params(
            request.content_type.as_deref().unwrap_or_default(),
            &request.body,
        ),
        is_modified: false,
        file_extension: proxy::file_extension(&request.path),
        user_agent,
        referrer,
        start_time: Some(timestamp.clone()),
        end_time: None,
        page_title: None,
        note: None,
        color: None,
        source: "replay".to_string(),
        logger_captured: false,
    };
    let (logger_captured, pending) = proxy::decide_request(traffic, &data);
    data.logger_captured = logger_captured;

    let (request_id, sequence) = match db.insert_request(data.clone()).await {
        Ok(ids) => ids,
        Err(error) => {
            warn!(%error, "failed to persist replayed request for traffic log");
            return;
        }
    };
    let dto = proxy::request_dto(&data, request_id, sequence);

    let Some(outcome) = outcome else {
        // 失败重放无响应行，但条目已标记进流量日志，仍需发事件让前端实时可见
        if data.logger_captured {
            let mut promoted = proxy::promoted_dto(&dto, 0, 0);
            // promoted_dto 恒置 has_response=true，须纠正为与库内一致
            promoted.has_response = false;
            if let Ok(payload) = serde_json::to_value(&promoted) {
                emit(TRAFFIC_ENTRY_PROMOTED, payload);
            }
        }
        return;
    };
    let size = outcome.response_body.len() as i64;
    let promote_logger = proxy::should_promote(
        pending.as_ref(),
        outcome.status_code,
        outcome.response_content_type.as_deref(),
        &outcome.response_headers,
        &outcome.response_body,
    );
    let response = ResponseInsert {
        request_id,
        status_code: outcome.status_code,
        status: outcome.status.clone(),
        headers: outcome.response_headers.clone(),
        body: outcome.response_body,
        content_type: outcome.response_content_type,
        size,
        duration: outcome.duration,
        timestamp,
        promote_logger,
    };
    match db.insert_response(response).await {
        Ok(_) => {
            if promote_logger || data.logger_captured {
                let promoted = proxy::promoted_dto(&dto, outcome.status_code, size);
                if let Ok(payload) = serde_json::to_value(&promoted) {
                    emit(TRAFFIC_ENTRY_PROMOTED, payload);
                }
            }
        }
        Err(error) => warn!(%error, "failed to persist replayed response for traffic log"),
    }
}

fn header_lookup(headers: &HashMap<String, String>, name: &str) -> String {
    headers
        .iter()
        .find(|(key, _)| key.eq_ignore_ascii_case(name))
        .map(|(_, value)| value.clone())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    use crate::events::{REQUEST_CAPTURED, RESPONSE_CAPTURED};

    type EventLog = Arc<Mutex<Vec<(String, serde_json::Value)>>>;

    fn counting_sink() -> (EventSink, EventLog) {
        let log: EventLog = Arc::new(Mutex::new(Vec::new()));
        let sink: EventSink = {
            let log = Arc::clone(&log);
            Arc::new(move |name, payload| log.lock().unwrap().push((name.to_string(), payload)))
        };
        (sink, log)
    }

    fn event_names(log: &EventLog) -> Vec<String> {
        log.lock()
            .unwrap()
            .iter()
            .map(|(name, _)| name.clone())
            .collect()
    }

    fn promoted_payload(log: &EventLog) -> serde_json::Value {
        log.lock()
            .unwrap()
            .iter()
            .find(|(name, _)| name == TRAFFIC_ENTRY_PROMOTED)
            .map(|(_, payload)| payload.clone())
            .expect("traffic:entryPromoted should be emitted")
    }

    fn facts() -> ReplayTrafficFacts {
        ReplayTrafficFacts {
            method: "GET".to_string(),
            url: "https://example.com/api".to_string(),
            host: "example.com".to_string(),
            path: "/api".to_string(),
            query: None,
            headers: HashMap::new(),
            body: Vec::new(),
            content_type: None,
            is_tls: true,
            port: 443,
        }
    }

    fn outcome() -> ReplayTrafficOutcome {
        ReplayTrafficOutcome {
            duration: 12,
            status_code: 200,
            status: "200 OK".to_string(),
            response_headers: HashMap::new(),
            response_body: b"ok".to_vec(),
            response_content_type: Some("text/plain".to_string()),
        }
    }

    #[tokio::test]
    async fn records_replay_source_and_emits_promoted_event() {
        let temp = tempfile::tempdir().unwrap();
        let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
        let traffic = TrafficService::load(temp.path().join("traffic.json"));
        let (sink, log) = counting_sink();

        record_traffic(&db, &traffic, &sink, &facts(), Some(outcome())).await;

        let (items, total, _) = db.list_traffic_requests(None, 10).await.unwrap();
        assert_eq!(total, 1);
        assert_eq!(items[0].source, "replay");
        assert!(items[0].logger_captured);
        assert_eq!(items[0].status_code, 200);
        let names = event_names(&log);
        assert!(!names.iter().any(|name| *name == REQUEST_CAPTURED));
        assert!(!names.iter().any(|name| *name == RESPONSE_CAPTURED));
        assert_eq!(names.len(), 1);
        assert_eq!(names[0], TRAFFIC_ENTRY_PROMOTED);
        let payload = promoted_payload(&log);
        assert_eq!(payload["status_code"].as_i64(), Some(200));
        assert_eq!(payload["has_response"].as_bool(), Some(true));
        assert_eq!(payload["logger_captured"].as_bool(), Some(true));
    }

    #[tokio::test]
    async fn records_failed_replay_without_response_row() {
        let temp = tempfile::tempdir().unwrap();
        let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
        let traffic = TrafficService::load(temp.path().join("traffic.json"));
        let (sink, log) = counting_sink();

        record_traffic(&db, &traffic, &sink, &facts(), None).await;

        let (items, total, _) = db.list_traffic_requests(None, 10).await.unwrap();
        assert_eq!(total, 1);
        assert!(items[0].logger_captured);
        assert_eq!(items[0].status_code, 0);
        let names = event_names(&log);
        assert_eq!(names.len(), 1);
        assert_eq!(names[0], TRAFFIC_ENTRY_PROMOTED);
        let payload = promoted_payload(&log);
        assert_eq!(payload["status_code"].as_i64(), Some(0));
        assert_eq!(payload["has_response"].as_bool(), Some(false));
        assert_eq!(payload["logger_captured"].as_bool(), Some(true));
    }

    #[tokio::test]
    async fn honors_capture_filter_discard_and_pending_promote() {
        let temp = tempfile::tempdir().unwrap();
        let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
        let traffic = TrafficService::load(temp.path().join("traffic.json"));
        let mut config = traffic.config();
        config.filter.source = "proxy".to_string();
        traffic.save_config(config).unwrap();
        let (sink, _) = counting_sink();

        record_traffic(&db, &traffic, &sink, &facts(), Some(outcome())).await;
        let (_, total, _) = db.list_traffic_requests(None, 10).await.unwrap();
        assert_eq!(total, 0);

        let mut config = traffic.config();
        config.filter.source = "replay".to_string();
        config.filter.status_expression = "200-299".to_string();
        traffic.save_config(config).unwrap();
        let (sink, counter) = counting_sink();
        record_traffic(&db, &traffic, &sink, &facts(), Some(outcome())).await;
        let names = event_names(&counter);
        assert_eq!(names.len(), 1);
        assert_eq!(names[0], TRAFFIC_ENTRY_PROMOTED);
    }
}

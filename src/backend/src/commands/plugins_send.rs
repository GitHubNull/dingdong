use serde_json::{json, Value};
use tauri::State;

use crate::dto::RequestWithResponse;
use crate::state::AppState;

/// 组装发给插件 action 的请求快照 payload。
/// headers 在捕获时已折叠为 map（重复头合并、顺序丢失），这里按 key 排序保证确定性。
pub fn build_plugin_request_payload(detail: &RequestWithResponse) -> Value {
    let request = &detail.request;
    let mut header_list: Vec<String> = request
        .headers
        .iter()
        .map(|(name, value)| format!("{name}: {value}"))
        .collect();
    header_list.sort();
    let response_content_type = detail
        .response
        .as_ref()
        .map(|response| response.content_type.clone());
    json!({
        "request": {
            "id": request.id,
            "method": request.method,
            "url": request.url,
            "host": request.host,
            "port": request.port,
            "isTls": request.is_tls,
            "headerList": header_list,
            "bodyBase64": request.body,
            "contentType": request.content_type,
            "statusCode": request.status_code,
            "responseContentType": response_content_type,
        }
    })
}

#[tauri::command]
pub async fn send_request_to_plugin(
    state: State<'_, AppState>,
    id: String,
    action: String,
    request_id: i64,
) -> Result<Value, String> {
    let detail = state
        .db
        .get_request(request_id)
        .await?
        .ok_or_else(|| format!("request {request_id} does not exist"))?;
    let mut payload = build_plugin_request_payload(&detail);
    if let Value::Object(map) = &mut payload {
        map.insert(
            "delivery".to_string(),
            json!({ "actionId": action, "requestId": request_id }),
        );
    }
    state.plugins.call_action(&id, &action, payload).await
}

#[cfg(test)]
mod tests {
    use super::*;

    use crate::dto::{RequestDto, ResponseDto};

    fn sample_request() -> RequestDto {
        RequestDto {
            id: 42,
            project_id: 1,
            sequence_number: 1,
            method: "POST".into(),
            url: "http://127.0.0.1:9527/api/user/login".into(),
            host: "127.0.0.1".into(),
            path: "/api/user/login".into(),
            query: String::new(),
            headers: [
                ("Content-Type".to_string(), "application/json".to_string()),
                ("Host".to_string(), "127.0.0.1:9527".to_string()),
            ]
            .into_iter()
            .collect(),
            body: "eyJ1c2VybmFtZSI6ImFkbWluIn0=".into(),
            content_type: "application/json".into(),
            note: None,
            color: None,
            data_sequence: 1,
            port: 9527,
            listen_port: None,
            status_code: 200,
            date_time: String::new(),
            response_length: 0,
            has_response: true,
            has_params: false,
            has_body_params: true,
            is_modified: false,
            is_tls: false,
            file_extension: None,
            user_agent: None,
            ip_address: None,
            start_time: None,
            end_time: None,
            page_title: None,
            referrer: None,
            timestamp: String::new(),
            created_at: String::new(),
            updated_at: String::new(),
            source: "proxy".into(),
            logger_captured: false,
        }
    }

    #[test]
    fn payload_contains_full_request_snapshot() {
        let detail = RequestWithResponse {
            request: sample_request(),
            response: Some(ResponseDto {
                id: 1,
                request_id: 42,
                status_code: 200,
                status: "200 OK".into(),
                headers: Default::default(),
                body: String::new(),
                content_type: "application/json".into(),
                size: 0,
                duration: 0,
                timestamp: String::new(),
                created_at: String::new(),
                updated_at: String::new(),
            }),
            decoded_request_body_base64: None,
            decoded_response_body_base64: None,
            decoded_by: None,
        };
        let payload = build_plugin_request_payload(&detail);
        let request = payload.get("request").expect("request object");
        assert_eq!(request["id"], 42);
        assert_eq!(request["method"], "POST");
        assert_eq!(request["url"], "http://127.0.0.1:9527/api/user/login");
        assert_eq!(request["port"], 9527);
        assert_eq!(request["isTls"], false);
        assert_eq!(request["bodyBase64"], "eyJ1c2VybmFtZSI6ImFkbWluIn0=");
        assert_eq!(request["contentType"], "application/json");
        assert_eq!(request["statusCode"], 200);
        assert_eq!(request["responseContentType"], "application/json");
        let headers = request["headerList"].as_array().unwrap();
        assert_eq!(headers.len(), 2);
        assert_eq!(headers[0], "Content-Type: application/json");
        assert_eq!(headers[1], "Host: 127.0.0.1:9527");
    }

    #[test]
    fn payload_headers_sorted_without_response() {
        let mut request = sample_request();
        request.headers.insert("Aaa".into(), "1".into());
        let detail = RequestWithResponse {
            request,
            response: None,
            decoded_request_body_base64: None,
            decoded_response_body_base64: None,
            decoded_by: None,
        };
        let payload = build_plugin_request_payload(&detail);
        let headers = payload["request"]["headerList"].as_array().unwrap();
        assert_eq!(headers[0], "Aaa: 1");
        assert_eq!(headers[1], "Content-Type: application/json");
        assert!(payload["request"]["responseContentType"].is_null());
    }
}

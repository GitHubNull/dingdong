//! HTTP client for the Dingdong bridge (`/invoke` and `/capabilities`).

use std::time::Duration;

use reqwest::header::{HeaderMap, HeaderValue, AUTHORIZATION};
use reqwest::StatusCode;
use serde_json::{json, Value};

use crate::discovery::normalize_endpoint;
use crate::error::{CliError, ErrorKind};

const USER_AGENT: &str = concat!("dingdong-cli/", env!("CARGO_PKG_VERSION"));

#[derive(Debug, Clone)]
pub struct Client {
    http: reqwest::Client,
    endpoint: String,
    timeout: Duration,
}

impl Client {
    pub fn new(endpoint: &str, token: Option<String>, timeout: Duration) -> Result<Self, CliError> {
        let endpoint = normalize_endpoint(endpoint);
        if !(endpoint.starts_with("http://") || endpoint.starts_with("https://")) {
            return Err(CliError::connection(
                "invalid_endpoint",
                format!("endpoint must start with http:// or https://: {endpoint}"),
            ));
        }
        let token = token
            .map(|token| token.trim().to_string())
            .filter(|token| !token.is_empty());
        let mut default_headers = HeaderMap::new();
        if let Some(token) = &token {
            if token
                .chars()
                .any(|ch| ch == '\r' || ch == '\n' || ch == '\0')
            {
                return Err(CliError::usage("token contains invalid control characters"));
            }
            let value = HeaderValue::from_str(&format!("Bearer {token}"))
                .map_err(|_| CliError::usage("token contains invalid header characters"))?;
            default_headers.insert(AUTHORIZATION, value);
        }
        let http = reqwest::Client::builder()
            .user_agent(USER_AGENT)
            .timeout(timeout)
            .connect_timeout(timeout)
            .default_headers(default_headers)
            .build()
            .map_err(|error| {
                CliError::connection_failed(format!("failed to initialize HTTP client: {error}"))
            })?;
        Ok(Self {
            http,
            endpoint,
            timeout,
        })
    }

    pub fn endpoint(&self) -> &str {
        &self.endpoint
    }

    pub fn timeout(&self) -> Duration {
        self.timeout
    }

    /// Invoke a bridge command via `POST /invoke`.
    pub async fn invoke(&self, name: &str, args: Value) -> Result<Value, CliError> {
        if !args.is_object() {
            return Err(CliError::usage("command args must be a JSON object"));
        }
        let url = format!("{}/invoke", self.endpoint);
        let body = json!({ "name": name, "args": args });
        let response = self
            .http
            .post(&url)
            .json(&body)
            .send()
            .await
            .map_err(|error| map_transport_error(&error, self.timeout, "request"))?;
        let status = response.status();
        let bytes = response
            .bytes()
            .await
            .map_err(|error| map_transport_error(&error, self.timeout, "response body"))?;
        parse_http_response(status, &bytes)
    }

    /// Fetch command capabilities via `GET /capabilities`.
    pub async fn capabilities(&self) -> Result<Value, CliError> {
        let url = format!("{}/capabilities", self.endpoint);
        let response = self
            .http
            .get(&url)
            .send()
            .await
            .map_err(|error| map_transport_error(&error, self.timeout, "request"))?;
        let status = response.status();
        let bytes = response
            .bytes()
            .await
            .map_err(|error| map_transport_error(&error, self.timeout, "response body"))?;
        let value = parse_http_response(status, &bytes)?;
        if !value.is_object() || !value.get("commands").map(Value::is_array).unwrap_or(false) {
            return Err(CliError::server(
                "invalid_response",
                "invalid capabilities response: expected object with a commands array",
            ));
        }
        Ok(value)
    }
}

fn map_transport_error(error: &reqwest::Error, timeout: Duration, stage: &str) -> CliError {
    if error.is_timeout() {
        CliError::timeout(format!(
            "{stage} timed out after {} ms",
            timeout.as_millis()
        ))
    } else {
        CliError::connection_failed(format!("{stage} failed: {error}"))
    }
}

/// Map an HTTP status + body into either a parsed success JSON value or a typed `CliError`.
pub fn parse_http_response(status: StatusCode, bytes: &[u8]) -> Result<Value, CliError> {
    if status.is_success() {
        if bytes.iter().all(|byte| byte.is_ascii_whitespace()) {
            return Ok(Value::Null);
        }
        return serde_json::from_slice::<Value>(bytes).map_err(|error| {
            CliError::server(
                "invalid_response",
                format!("invalid JSON response (HTTP {}): {error}", status.as_u16()),
            )
        });
    }
    Err(error_from_http_status(status.as_u16(), bytes))
}

struct ErrorDetails {
    code: Option<String>,
    message: Option<String>,
}

fn truncate_chars(text: &str, max_chars: usize) -> String {
    if text.chars().count() <= max_chars {
        text.to_string()
    } else {
        let mut out: String = text.chars().take(max_chars).collect();
        out.push_str("...");
        out
    }
}

fn parse_error_body(bytes: &[u8]) -> ErrorDetails {
    let text = String::from_utf8_lossy(bytes);
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return ErrorDetails {
            code: None,
            message: None,
        };
    }
    let Ok(value) = serde_json::from_str::<Value>(trimmed) else {
        return ErrorDetails {
            code: None,
            message: Some(truncate_chars(trimmed, 1000)),
        };
    };
    let Some(object) = value.as_object() else {
        let message = value
            .as_str()
            .map(str::to_string)
            .unwrap_or_else(|| trimmed.to_string());
        return ErrorDetails {
            code: None,
            message: Some(truncate_chars(&message, 1000)),
        };
    };
    let mut details = ErrorDetails {
        code: None,
        message: None,
    };
    if let Some(error) = object.get("error") {
        match error {
            Value::String(message) if !message.trim().is_empty() => {
                details.message = Some(message.trim().to_string());
            }
            Value::Object(inner) => {
                details.code = inner
                    .get("code")
                    .and_then(Value::as_str)
                    .map(str::trim)
                    .filter(|code| !code.is_empty())
                    .map(str::to_string);
                details.message = inner
                    .get("message")
                    .and_then(Value::as_str)
                    .map(str::trim)
                    .filter(|message| !message.is_empty())
                    .map(str::to_string)
                    .or_else(|| {
                        inner
                            .get("error")
                            .and_then(Value::as_str)
                            .map(str::to_string)
                    });
            }
            _ => {}
        }
    }
    if details.code.is_none() {
        details.code = object
            .get("code")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|code| !code.is_empty())
            .map(str::to_string);
    }
    if details.message.is_none() {
        details.message = object
            .get("message")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|message| !message.is_empty())
            .map(str::to_string)
            .or_else(|| {
                object
                    .get("error")
                    .and_then(Value::as_str)
                    .map(str::to_string)
            });
    }
    details.message = details
        .message
        .map(|message| truncate_chars(&message, 1000));
    details
}

/// Map an HTTP error status + body to a `CliError` with the documented exit code.
pub fn error_from_http_status(status: u16, bytes: &[u8]) -> CliError {
    let details = parse_error_body(bytes);
    let kind = match status {
        401 | 403 => ErrorKind::Auth,
        404 => ErrorKind::NotFound,
        _ => ErrorKind::Server,
    };
    let default_code = match status {
        400 => "bad_request",
        401 => "unauthorized",
        403 => "forbidden",
        404 => "not_found",
        422 => "unprocessable_entity",
        status if status >= 500 => "server_error",
        _ => "http_error",
    };
    let code = details.code.unwrap_or_else(|| default_code.to_string());
    let message = details.message.unwrap_or_else(|| format!("HTTP {status}"));
    CliError::new(kind, code, message)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn success_responses_parse_json_and_empty_body() {
        let status = StatusCode::OK;
        assert_eq!(
            parse_http_response(status, br#"{"running":true}"#).unwrap(),
            json!({"running": true})
        );
        assert_eq!(
            parse_http_response(status, b"\"1.2.3\"").unwrap(),
            json!("1.2.3")
        );
        assert_eq!(
            parse_http_response(StatusCode::NO_CONTENT, b"").unwrap(),
            Value::Null
        );
        let error = parse_http_response(status, b"not json").unwrap_err();
        assert_eq!(error.exit_code(), 1);
        assert_eq!(error.code, "invalid_response");
    }

    #[test]
    fn status_codes_map_to_exit_codes_and_default_codes() {
        let unauthorized = error_from_http_status(401, br#"{"error":"unauthorized"}"#);
        assert_eq!(unauthorized.exit_code(), 3);
        assert_eq!(unauthorized.code, "unauthorized");
        assert_eq!(unauthorized.message, "unauthorized");

        let forbidden = error_from_http_status(403, br#"{"error":"forbidden"}"#);
        assert_eq!(forbidden.exit_code(), 3);
        assert_eq!(forbidden.code, "forbidden");

        let not_found = error_from_http_status(404, br#"{"error":"unsupported command"}"#);
        assert_eq!(not_found.exit_code(), 2);
        assert_eq!(not_found.code, "not_found");
        assert_eq!(not_found.message, "unsupported command");

        let bad_request = error_from_http_status(400, br#"{"error":"bad input"}"#);
        assert_eq!(bad_request.exit_code(), 1);
        assert_eq!(bad_request.code, "bad_request");
        assert_eq!(bad_request.message, "bad input");

        let unprocessable = error_from_http_status(422, br#"{"error":"boom"}"#);
        assert_eq!(unprocessable.exit_code(), 1);
        assert_eq!(unprocessable.code, "unprocessable_entity");
        assert_eq!(unprocessable.message, "boom");

        let server = error_from_http_status(500, b"");
        assert_eq!(server.exit_code(), 1);
        assert_eq!(server.code, "server_error");
        assert_eq!(server.message, "HTTP 500");
    }

    #[test]
    fn structured_error_objects_override_code_and_message() {
        let body = br#"{"error":{"code":"custom_code","message":"custom message"}}"#;
        let error = error_from_http_status(400, body);
        assert_eq!(error.exit_code(), 1);
        assert_eq!(error.code, "custom_code");
        assert_eq!(error.message, "custom message");

        let body = br#"{"code":"top_code","message":"top message"}"#;
        let error = error_from_http_status(422, body);
        assert_eq!(error.code, "top_code");
        assert_eq!(error.message, "top message");

        let plain = error_from_http_status(500, b"internal exploded");
        assert_eq!(plain.exit_code(), 1);
        assert_eq!(plain.message, "internal exploded");
    }

    #[test]
    fn client_validates_endpoint_and_token() {
        let bad_endpoint = Client::new("127.0.0.1:1421", None, Duration::from_secs(1)).unwrap_err();
        assert_eq!(bad_endpoint.exit_code(), 4);

        let bad_token = Client::new(
            "http://127.0.0.1:1421",
            Some("bad\ntoken".to_string()),
            Duration::from_secs(1),
        )
        .unwrap_err();
        assert_eq!(bad_token.exit_code(), 2);

        let client = Client::new(
            "http://127.0.0.1:1421/",
            Some("good".to_string()),
            Duration::from_millis(500),
        )
        .unwrap();
        assert_eq!(client.endpoint(), "http://127.0.0.1:1421");
        assert_eq!(client.timeout(), Duration::from_millis(500));
    }
}

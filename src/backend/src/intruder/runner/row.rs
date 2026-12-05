//! 单行变体执行：重试循环 + replay 内核 + grep/auto-pause 标注 + 结果行组装。

use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use regex::Regex;
use reqwest::Client;
use serde_json::Value;
use tokio::time::sleep;

use crate::dto::{AutoPauseMode, GrepPayloadsConfig, IntruderResultRow};
use crate::replay::{ExecutedExchange, ReplayService};

use super::grep::{auto_pause_triggered, payload_hits, response_text, run_matchers};

/// 攻击级行执行配置（一次攻击一份，克隆进每个任务）。
#[derive(Clone)]
pub(crate) struct RowSettings {
    pub(crate) matchers: Vec<Regex>,
    pub(crate) exclude_match_headers: bool,
    pub(crate) extractors: Vec<(String, Regex, usize)>,
    pub(crate) max_capture_length: Option<usize>,
    pub(crate) auto_pause_regexes: Vec<Regex>,
    pub(crate) auto_pause_mode: AutoPauseMode,
    pub(crate) grep_payloads: GrepPayloadsConfig,
    pub(crate) store_requests: bool,
    pub(crate) store_responses: bool,
    pub(crate) retries: u32,
    pub(crate) retry_pause: Duration,
    pub(crate) redirect_gate: crate::replay::redirect_gate::RedirectGate,
}

/// 执行单个变体请求并组装结果行。
#[allow(clippy::too_many_arguments)]
pub(crate) async fn execute_row(
    replay: Arc<ReplayService>,
    client: Arc<Client>,
    request_data: Value,
    index: usize,
    payloads: Vec<String>,
    payload_encode_chars: Vec<Option<String>>,
    settings: Arc<RowSettings>,
    is_baseline: bool,
) -> IntruderResultRow {
    let mut attempt = 0u32;
    loop {
        match replay
            .execute_with_channel(
                &client,
                &request_data,
                Some(&settings.redirect_gate),
                crate::session::SessionChannel::Intruder,
            )
            .await
        {
            Ok(exchange) => {
                return build_row(
                    exchange,
                    index,
                    payloads,
                    payload_encode_chars,
                    &settings,
                    is_baseline,
                );
            }
            Err(failure) => {
                if attempt >= settings.retries {
                    let message = if settings.retries > 0 {
                        format!("已重试 {} 次: {}", settings.retries, failure.message)
                    } else {
                        failure.message
                    };
                    return IntruderResultRow {
                        index,
                        payloads,
                        status_code: 0,
                        length: 0,
                        duration_ms: failure.duration_ms,
                        error: Some(message),
                        matches: Vec::new(),
                        extracts: Vec::new(),
                        payload_hits: Vec::new(),
                        is_baseline,
                        request_base64: None,
                        auto_pause: false,
                        response_headers: HashMap::new(),
                        response_body_base64: String::new(),
                    };
                }
                attempt += 1;
                if !settings.retry_pause.is_zero() {
                    sleep(settings.retry_pause).await;
                }
            }
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn build_row(
    exchange: ExecutedExchange,
    index: usize,
    payloads: Vec<String>,
    payload_encode_chars: Vec<Option<String>>,
    settings: &RowSettings,
    is_baseline: bool,
) -> IntruderResultRow {
    let match_text = response_text(&exchange, settings.exclude_match_headers);
    let matches = run_matchers(&settings.matchers, &match_text);
    let extracts = settings
        .extractors
        .iter()
        .map(|(name, regex, group)| {
            let mut captured = regex
                .captures(&match_text)
                .and_then(|captures| captures.get(*group))
                .map(|matched| matched.as_str().to_string())
                .unwrap_or_else(|| {
                    tracing::debug!(rule = %name, "grep extract 未命中");
                    String::new()
                });
            if let Some(limit) = settings.max_capture_length {
                captured.truncate(limit);
            }
            captured
        })
        .collect();
    let payload_hits = if settings.grep_payloads.enabled {
        let text = response_text(&exchange, settings.grep_payloads.exclude_http_headers);
        let encode_chars = payload_encode_chars
            .iter()
            .map(Option::as_deref)
            .collect::<Vec<_>>();
        payload_hits(&payloads, &text, &settings.grep_payloads, &encode_chars)
    } else {
        Vec::new()
    };
    let auto_pause = auto_pause_triggered(
        &settings.auto_pause_regexes,
        &match_text,
        settings.auto_pause_mode,
    );
    let request_base64 = settings
        .store_requests
        .then(|| STANDARD.encode(build_request_text(&exchange)));
    let response_body_base64 = if settings.store_responses {
        STANDARD.encode(&exchange.raw_body)
    } else {
        String::new()
    };
    IntruderResultRow {
        index,
        payloads,
        status_code: exchange.status_code,
        length: exchange.raw_body.len(),
        duration_ms: exchange.duration_ms,
        error: None,
        matches,
        extracts,
        payload_hits,
        is_baseline,
        request_base64,
        auto_pause,
        response_headers: exchange.response_headers,
        response_body_base64,
    }
}

/// 由最终（插件链后）请求要素拼装原始请求报文。
fn build_request_text(exchange: &ExecutedExchange) -> Vec<u8> {
    let path = reqwest::Url::parse(&exchange.url)
        .map(|url| {
            let mut path = url.path().to_string();
            if let Some(query) = url.query() {
                path.push('?');
                path.push_str(query);
            }
            path
        })
        .unwrap_or_else(|_| exchange.url.clone());
    let mut text = format!(
        "{} {} HTTP/1.1\r\nHost: {}\r\n",
        exchange.method, path, exchange.host
    );
    for (name, value) in &exchange.headers {
        text.push_str(name);
        text.push_str(": ");
        text.push_str(value);
        text.push_str("\r\n");
    }
    text.push_str("\r\n");
    let mut bytes = text.into_bytes();
    bytes.extend_from_slice(&exchange.body);
    bytes
}

pub(crate) fn empty_error_row(
    index: usize,
    payloads: Vec<String>,
    message: String,
    is_baseline: bool,
) -> IntruderResultRow {
    IntruderResultRow {
        index,
        payloads,
        status_code: 0,
        length: 0,
        duration_ms: 0,
        error: Some(message),
        matches: Vec::new(),
        extracts: Vec::new(),
        payload_hits: Vec::new(),
        is_baseline,
        request_base64: None,
        auto_pause: false,
        response_headers: HashMap::new(),
        response_body_base64: String::new(),
    }
}

//! VU worker 的单条/管道批量请求执行与结果行构建（从 engine.rs 拆出）。

use std::sync::Arc;
use std::time::Duration;

use tokio::io::AsyncWriteExt;
use tokio::sync::mpsc;

use super::engine::{now_text, EngineConfig, EngineResult, QueuedRequest};
use super::http1::{self, RawResponse};
use super::pool::ConnectionPool;
use super::request::HammerRequest;

pub(super) async fn process_single(
    vu: usize,
    iteration: usize,
    item: QueuedRequest,
    cfg: &EngineConfig,
    pool: &Arc<ConnectionPool>,
    results: &mpsc::UnboundedSender<EngineResult>,
) {
    let request_time = now_text();
    let started = std::time::Instant::now();
    let mut lease = match pool.acquire().await {
        Ok(lease) => lease,
        Err(message) => {
            let mut row = error_row(&item, vu, iteration, message);
            row.request_time = request_time;
            let _ = results.send(row);
            return;
        }
    };
    let wire = item.request.to_wire_bytes(&host_header_of(&item.request));
    // 单条：写+读共用一个截止（对标 SetDeadline(timeout) 一次设定）。
    let outcome = tokio::time::timeout(cfg.timeout, async {
        let conn = lease.conn_mut();
        conn.reader
            .get_mut()
            .write_all(&wire)
            .await
            .map_err(|error| format!("write error: {error}"))?;
        http1::read_response(&mut conn.reader, &item.request.method).await
    })
    .await;
    let response_time = now_text();
    // 写/读错误或对端声明 Connection: close 的连接都不可复用。
    let broken = matches!(&outcome, Ok(Err(_)) | Err(_))
        || matches!(&outcome, Ok(Ok(response)) if response.close_required);
    let row = build_row(
        &item,
        vu,
        iteration,
        request_time,
        response_time,
        started,
        cfg.timeout_ms(),
        outcome,
    );
    if broken {
        lease.mark_broken();
    }
    let _ = results.send(row);
}

pub(super) async fn process_batch(
    vu: usize,
    iter_start: usize,
    items: Vec<QueuedRequest>,
    cfg: &EngineConfig,
    pool: &Arc<ConnectionPool>,
    results: &mpsc::UnboundedSender<EngineResult>,
) {
    let mut lease = match pool.acquire().await {
        Ok(lease) => lease,
        Err(message) => {
            // 对标单条路径补错误行（原版此处静默丢行，属体验修正）。
            for (offset, item) in items.iter().enumerate() {
                let mut row = error_row(item, vu, iter_start + offset, message.clone());
                row.request_time = now_text();
                let _ = results.send(row);
            }
            return;
        }
    };
    let wires: Vec<(QueuedRequest, Vec<u8>)> = items
        .into_iter()
        .map(|item| {
            let wire = item.request.to_wire_bytes(&host_header_of(&item.request));
            (item, wire)
        })
        .collect();
    // 整批写阶段共用一个写超时（对标 SetWriteDeadline(timeout × batch)）。
    let write_result = async {
        let conn = lease.conn_mut();
        for (_, wire) in &wires {
            conn.reader
                .get_mut()
                .write_all(wire)
                .await
                .map_err(|error| format!("write error: {error}"))?;
        }
        Ok::<(), String>(())
    };
    if let Err(message) = run_writes(write_result, cfg.timeout.mul_f64(wires.len() as f64)).await {
        lease.mark_broken();
        for (offset, (item, _)) in wires.iter().enumerate() {
            let mut row = error_row(item, vu, iter_start + offset, message.clone());
            row.request_time = now_text();
            row.response_time = row.request_time.clone();
            let _ = results.send(row);
        }
        return;
    }
    for (offset, (item, _)) in wires.into_iter().enumerate() {
        let iteration = iter_start + offset;
        let request_time = now_text();
        let started = std::time::Instant::now();
        let outcome = tokio::time::timeout(cfg.timeout, async {
            let conn = lease.conn_mut();
            http1::read_response(&mut conn.reader, &item.request.method).await
        })
        .await;
        let response_time = now_text();
        let broken = matches!(&outcome, Ok(Err(_)) | Err(_))
            || matches!(&outcome, Ok(Ok(response)) if response.close_required);
        let mut row = build_row(
            &item,
            vu,
            iteration,
            request_time,
            response_time,
            started,
            cfg.timeout_ms(),
            outcome,
        );
        if broken {
            // 管道顺序已破坏，后续响应不可再信：关闭连接但继续给出错误行。
            lease.mark_broken();
            row.error = row
                .error
                .map(|message| format!("pipeline broken: {message}"));
        }
        let _ = results.send(row);
    }
}

async fn run_writes<F>(writes: F, deadline: Duration) -> Result<(), String>
where
    F: std::future::Future<Output = Result<(), String>>,
{
    match tokio::time::timeout(deadline, writes).await {
        Ok(result) => result,
        Err(_) => Err("batch write timed out".to_string()),
    }
}

fn error_row(item: &QueuedRequest, vu: usize, iteration: usize, message: String) -> EngineResult {
    EngineResult {
        req_id: item.id,
        vu,
        iteration,
        status: 0,
        body_len: 0,
        duration_ms: 0,
        error: Some(message),
        request_time: now_text(),
        response_time: now_text(),
        raw_request: item.request.display_raw(),
        raw_response: String::new(),
        headers: Vec::new(),
        body: Vec::new(),
    }
}

fn host_header_of(request: &HammerRequest) -> String {
    request
        .headers
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case("host"))
        .map(|(_, v)| v.clone())
        .unwrap_or_default()
}

#[allow(clippy::too_many_arguments)]
fn build_row(
    item: &QueuedRequest,
    vu: usize,
    iteration: usize,
    request_time: String,
    response_time: String,
    started: std::time::Instant,
    timeout_ms: u64,
    outcome: Result<Result<RawResponse, String>, tokio::time::error::Elapsed>,
) -> EngineResult {
    let duration_ms = started.elapsed().as_millis() as u64;
    let (status, body_len, error, raw_response, headers, body) = match outcome {
        Err(_) => (
            0,
            0,
            Some(format!("request timed out after {timeout_ms} ms")),
            String::new(),
            Vec::new(),
            Vec::new(),
        ),
        Ok(Err(message)) => (0, 0, Some(message), String::new(), Vec::new(), Vec::new()),
        Ok(Ok(response)) => {
            // 无回调的行不回传头/体（Go 侧用不到，省 Base64 开销）。
            let body_len = response.body.len();
            let (headers, body) = if item.callback {
                (response.headers, response.body)
            } else {
                (Vec::new(), Vec::new())
            };
            (response.status, body_len, None, response.raw, headers, body)
        }
    };
    EngineResult {
        req_id: item.id,
        vu,
        iteration,
        status,
        body_len,
        duration_ms,
        error,
        request_time,
        response_time,
        raw_request: item.request.display_raw(),
        raw_response,
        headers,
        body,
    }
}

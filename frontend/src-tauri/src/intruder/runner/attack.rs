//! 攻击主循环：baseline 注入 + 变体 producer + 进度 consumer（auto-pause / auto-throttle）。

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use rand::Rng;
use serde_json::{json, Value};
use tokio::sync::{mpsc, Semaphore};
use tokio::time::{interval, sleep, Instant, MissedTickBehavior};

use crate::dto::{DelayMode, IntruderBaseRequest, IntruderResultRow, IntruderRunConfig};
use crate::events::EventSink;
use crate::intruder::raw_template;
use crate::intruder::variant_apply;
use crate::intruder::variants::VariantIter;
use crate::replay::ReplayService;

use super::http::clamp_delay;
use super::row::{empty_error_row, execute_row, RowSettings};
use super::{
    flush_progress, AttackOutcome, Operation, MAX_CONCURRENCY, PROGRESS_FLUSH_MS,
    PROGRESS_FLUSH_ROWS,
};

#[allow(clippy::too_many_arguments)]
pub(crate) async fn run_attack(
    config: IntruderRunConfig,
    sets: Vec<Vec<String>>,
    total: usize,
    settings: Arc<RowSettings>,
    client: Arc<reqwest::Client>,
    encode_chars: Vec<Option<String>>,
    operation: Arc<Operation>,
    replay: Arc<ReplayService>,
    emit: &EventSink,
) -> AttackOutcome {
    let attack_id = config.attack_id.clone();
    let config_pool_name = config.resource_pool.name.clone();
    let concurrency = config.resource_pool.concurrency.clamp(1, MAX_CONCURRENCY);
    let semaphore = Arc::new(Semaphore::new(concurrency));
    let (tx, mut rx) = mpsc::channel::<IntruderResultRow>(256);
    let position_count = config.positions.len();
    let attack_type = config.attack_type;
    let single_set = matches!(
        attack_type,
        crate::dto::AttackType::Sniper | crate::dto::AttackType::BatteringRam
    );
    let pool = &config.resource_pool;
    let delay_mode = pool.delay_mode;
    let increment_step = pool.increment_step_ms;
    let auto_throttle = pool.auto_throttle;
    let throttle_statuses = pool.throttle_statuses.clone();
    let throttle_base = Arc::new(AtomicU64::new(pool.delay_ms));
    let issued = Arc::new(AtomicU64::new(0));
    let consumer_throttle = Arc::clone(&throttle_base);
    if !config.request_headers.update_content_length {
        // 契约占位：正文长度恒由 HTTP 客户端按实际报文自动维护。
        tracing::debug!("intruder update_content_length=false：仍自动维护正文长度");
    }

    let producer = {
        let replay = Arc::clone(&replay);
        let operation = Arc::clone(&operation);
        tauri::async_runtime::spawn(async move {
            let set_connection = config.request_headers.set_connection;
            let raw_template_text = config.template_text.clone();

            if config.attack_results.baseline {
                let index = 0usize;
                let baseline = match raw_template_text.as_deref() {
                    Some(template) => raw_template::parse(template)
                        .map(|parsed| raw_template::to_execution_json(&parsed, set_connection)),
                    None => baseline_request(&config.base_request, set_connection),
                };
                match baseline {
                    Ok(request_data) => {
                        let Ok(permit) = semaphore.clone().acquire_owned().await else {
                            return;
                        };
                        spawn_row(
                            Arc::clone(&replay),
                            Arc::clone(&client),
                            Arc::clone(&settings),
                            tx.clone(),
                            permit,
                            Arc::clone(&throttle_base),
                            Arc::clone(&issued),
                            delay_mode,
                            increment_step,
                            request_data,
                            index,
                            Vec::new(),
                            Vec::new(),
                            true,
                        );
                    }
                    Err(message) => {
                        let _ = tx
                            .send(empty_error_row(index, Vec::new(), message, true))
                            .await;
                    }
                }
            }

            let base = config.base_request;
            let positions = config.positions;
            let iterator = VariantIter::new(attack_type, position_count, &sets);
            let offset = if config.attack_results.baseline { 1 } else { 0 };
            'outer: for (variant_index, variant) in iterator.enumerate() {
                if operation.stop.load(Ordering::Relaxed) {
                    break;
                }
                while operation.pause.load(Ordering::Relaxed) {
                    sleep(Duration::from_millis(100)).await;
                    if operation.stop.load(Ordering::Relaxed) {
                        break 'outer;
                    }
                }
                let Ok(permit) = semaphore.clone().acquire_owned().await else {
                    break;
                };
                let payloads: Vec<String> =
                    variant.iter().map(|(_, value)| value.clone()).collect();
                let payload_encode_chars = variant
                    .iter()
                    .map(|(position_index, _)| {
                        let set_index = if single_set { 0 } else { *position_index };
                        encode_chars.get(set_index).cloned().flatten()
                    })
                    .collect();
                let tx = tx.clone();
                let index = variant_index + offset;
                let applied = match raw_template_text.as_deref() {
                    Some(template) => {
                        variant_apply::apply_variant_raw(template, &positions, &variant)
                    }
                    None => variant_apply::apply_variant(&base, &positions, &variant),
                };
                match applied {
                    Ok(mut request_data) => {
                        if set_connection {
                            inject_connection_close(&mut request_data);
                        }
                        spawn_row(
                            Arc::clone(&replay),
                            Arc::clone(&client),
                            Arc::clone(&settings),
                            tx.clone(),
                            permit,
                            Arc::clone(&throttle_base),
                            Arc::clone(&issued),
                            delay_mode,
                            increment_step,
                            request_data,
                            index,
                            payloads,
                            payload_encode_chars,
                            false,
                        );
                    }
                    Err(message) => {
                        let _ = tx
                            .send(empty_error_row(index, payloads, message, false))
                            .await;
                        drop(permit);
                    }
                }
            }
        })
    };

    let mut completed = 0usize;
    let mut error_count = 0usize;
    let mut buffer: Vec<IntruderResultRow> = Vec::new();
    let mut tick = interval(Duration::from_millis(PROGRESS_FLUSH_MS));
    tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
    let started = Instant::now();
    loop {
        tokio::select! {
            _ = tick.tick() => flush_progress(&mut buffer, emit, &attack_id, completed, total),
            received = rx.recv() => match received {
                Some(row) => {
                    if row.error.is_some() {
                        error_count += 1;
                    }
                    if auto_throttle
                        && throttle_statuses.contains(&(row.status_code as u16))
                    {
                        let next = clamp_delay(
                            consumer_throttle.load(Ordering::Relaxed).saturating_mul(2),
                        );
                        consumer_throttle.store(next, Ordering::Relaxed);
                        tracing::info!(attack_id, status = row.status_code, delay_ms = next, "intruder auto-throttle");
                    }
                    if row.auto_pause && !operation.pause.load(Ordering::Relaxed) {
                        operation.pause.store(true, Ordering::Relaxed);
                        tracing::info!(attack_id, index = row.index, "intruder auto-pause 触发");
                    }
                    completed += 1;
                    buffer.push(row);
                    if buffer.len() >= PROGRESS_FLUSH_ROWS {
                        flush_progress(&mut buffer, emit, &attack_id, completed, total);
                    }
                }
                None => break,
            },
        }
    }
    flush_progress(&mut buffer, emit, &attack_id, completed, total);
    if let Err(error) = producer.await {
        tracing::warn!(%error, "intruder producer task failed");
    }
    let reason = if operation.stop.load(Ordering::Relaxed) {
        "stopped"
    } else {
        "completed"
    };
    tracing::info!(
        attack_id,
        pool = config_pool_name.as_deref().unwrap_or("default"),
        total,
        completed,
        error_count,
        elapsed_ms = started.elapsed().as_millis() as u64,
        "intruder attack finished"
    );
    AttackOutcome {
        reason,
        error_count,
    }
}

#[allow(clippy::too_many_arguments)]
fn spawn_row(
    replay: Arc<ReplayService>,
    client: Arc<reqwest::Client>,
    settings: Arc<RowSettings>,
    tx: mpsc::Sender<IntruderResultRow>,
    permit: tokio::sync::OwnedSemaphorePermit,
    throttle_base: Arc<AtomicU64>,
    issued: Arc<AtomicU64>,
    delay_mode: DelayMode,
    increment_step: u64,
    request_data: Value,
    index: usize,
    payloads: Vec<String>,
    payload_encode_chars: Vec<Option<String>>,
    is_baseline: bool,
) {
    tauri::async_runtime::spawn(async move {
        let base = throttle_base.load(Ordering::Relaxed);
        let delay_ms = match delay_mode {
            DelayMode::Fixed => base,
            DelayMode::Random => {
                if base == 0 {
                    0
                } else {
                    rand::thread_rng().gen_range(0..=base)
                }
            }
            DelayMode::Increment => {
                let count = issued.fetch_add(1, Ordering::Relaxed);
                clamp_delay(base.saturating_add(count.saturating_mul(increment_step)))
            }
        };
        if delay_ms > 0 {
            sleep(Duration::from_millis(delay_ms)).await;
        }
        let row = execute_row(
            replay,
            client,
            request_data,
            index,
            payloads,
            payload_encode_chars,
            settings,
            is_baseline,
        )
        .await;
        let _ = tx.send(row).await;
        drop(permit);
    });
}

/// 组装 baseline（未修改原始请求）的执行 JSON。
fn baseline_request(base: &IntruderBaseRequest, set_connection: bool) -> Result<Value, String> {
    let body = base.body_bytes()?;
    let mut headers = base.headers.clone();
    if set_connection {
        headers.insert("Connection".to_string(), "close".to_string());
    }
    Ok(json!({
        "method": base.method,
        "url": base.url,
        "headers": headers,
        "body": "",
        "body_base64": STANDARD.encode(&body),
    }))
}

fn inject_connection_close(request_data: &mut Value) {
    let Some(headers) = request_data
        .get_mut("headers")
        .and_then(Value::as_object_mut)
    else {
        return;
    };
    headers.insert("Connection".to_string(), json!("close"));
}

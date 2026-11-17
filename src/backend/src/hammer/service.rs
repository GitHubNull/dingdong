//! 高并发测试服务：编排「编译脚本 → 启动引擎 → 脚本宿主」生命周期，
//! 驱动结果行/标记/日志/异常事件聚合推送（对标 bridge.StartAttack/StopAttack）。

use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::Deserialize;
use tokio::sync::{Mutex as AsyncMutex, Notify};

use super::config::extract_config;
use super::engine::{self, EngineResult, EngineRun, QueuedRequest};
use super::script_host::{InitRequest, ResponseFrame, ScriptEvent, ScriptHost};
use super::stats::RunStats;
use super::{build, request};
use crate::events::{
    EventSink, HAMMER_FINISHED, HAMMER_ISSUE, HAMMER_LOG, HAMMER_PROGRESS, HAMMER_STATUS_CHANGED,
};
use crate::network::tls::verifier::SeenCertStore;

const PROGRESS_FLUSH_INTERVAL: Duration = Duration::from_millis(50);
const PROGRESS_FLUSH_ROWS: usize = 100;
const RAW_TRUNCATE: usize = 64 * 1024;
const STOP_DRAIN_TIMEOUT: Duration = Duration::from_secs(10);

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HammerStartParams {
    pub request_text: String,
    pub script_text: String,
    pub protocol: String,
    #[serde(default)]
    pub port: Option<u16>,
}

pub struct HammerService {
    emit: EventSink,
    cache_dir: PathBuf,
    seen: Arc<SeenCertStore>,
    slot: AsyncMutex<Option<RunSlot>>,
}

struct RunSlot {
    stop: Arc<Notify>,
    cancel: Arc<AtomicBool>,
}

impl HammerService {
    pub fn new(cache_dir: PathBuf, emit: EventSink) -> Arc<Self> {
        Arc::new(Self {
            emit,
            cache_dir,
            seen: Arc::new(SeenCertStore::new()),
            slot: AsyncMutex::new(None),
        })
    }

    pub async fn is_running(&self) -> bool {
        self.slot.lock().await.is_some()
    }

    pub async fn start(self: &Arc<Self>, params: HammerStartParams) -> Result<(), String> {
        if params.protocol != "http" && params.protocol != "https" {
            return Err(format!("协议仅支持 http/https: {}", params.protocol));
        }
        let base = request::parse_raw_request(&params.request_text)
            .map_err(|error| format!("请求报文解析失败: {error}"))?;
        let host_header = base
            .headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case("host"))
            .map(|(_, v)| v.clone())
            .ok_or_else(|| "请求报文缺少 Host 头".to_string())?;
        let (host, header_port) = request::split_host_port(&host_header);
        if host.is_empty() {
            return Err("Host 头为空".to_string());
        }
        let config = extract_config(&params.script_text);
        config.validate()?;
        let port = params.port.or(header_port);

        let mut slot = self.slot.lock().await;
        if slot.is_some() {
            return Err("已有高并发测试在运行，请先停止".to_string());
        }
        let cancel = Arc::new(AtomicBool::new(false));
        let binary = build::ensure_binary(&self.cache_dir, &params.script_text, &cancel).await?;
        let engine_config = config.to_engine_config(params.protocol == "https", port);
        let concurrency = engine_config.concurrency;
        let mut engine = engine::start(engine_config, host, Arc::clone(&self.seen)).await?;
        let init = InitRequest {
            method: base.method.clone(),
            url: base.url.clone(),
            headers: base.headers.clone(),
            body: base.body.clone(),
            raw: params.request_text.clone(),
        };
        let mut script = match ScriptHost::spawn(&binary, concurrency, &init).await {
            Ok(script) => script,
            Err(error) => {
                engine.stop();
                engine.close_queue();
                let engine = engine;
                let _ = tokio::time::timeout(STOP_DRAIN_TIMEOUT, engine.done).await;
                return Err(error);
            }
        };
        let stop = Arc::new(Notify::new());
        *slot = Some(RunSlot {
            stop: Arc::clone(&stop),
            cancel: Arc::clone(&cancel),
        });
        drop(slot);

        (self.emit)(
            HAMMER_STATUS_CHANGED,
            serde_json::json!({ "running": true }),
        );
        let service = Arc::clone(self);
        tokio::spawn(async move {
            service.drive_run(&mut script, engine, stop, cancel).await;
        });
        Ok(())
    }

    pub async fn stop(&self) -> Result<(), String> {
        let slot = self.slot.lock().await.take();
        match slot {
            Some(slot) => {
                slot.cancel.store(true, Ordering::Relaxed);
                slot.stop.notify_waiters();
                Ok(())
            }
            None => Err("没有运行中的高并发测试".to_string()),
        }
    }

    async fn clear_slot(&self) {
        *self.slot.lock().await = None;
    }

    /// 运行驱动循环：脚本事件 / 引擎结果 / 批量定时Flush / 停止通知 四路 select。
    async fn drive_run(
        self: Arc<Self>,
        script: &mut ScriptHost,
        mut engine: EngineRun,
        stop: Arc<Notify>,
        cancel: Arc<AtomicBool>,
    ) {
        let mut batch: Vec<serde_json::Value> = Vec::new();
        let mut flush_tick = tokio::time::interval(PROGRESS_FLUSH_INTERVAL);
        let mut seq: u64 = 0;
        let mut callback_ids: HashSet<u64> = HashSet::new();
        let mut display_ids: HashMap<u64, u64> = HashMap::new();
        let mut issues: HashSet<String> = HashSet::new();
        let mut stats = RunStats::new();
        let started = std::time::Instant::now();

        loop {
            tokio::select! {
                biased;
                _ = stop.notified() => break,
                event = script.events.recv() => match event {
                    None => break,
                    Some(ScriptEvent::Queue { id, request, has_callback }) => {
                        if has_callback {
                            callback_ids.insert(id);
                        }
                        if engine
                            .try_enqueue(QueuedRequest { id, request, callback: has_callback })
                            .is_err()
                        {
                            seq += 1;
                            display_ids.insert(id, seq);
                            stats.on_error();
                            batch.push(serde_json::json!({
                                "kind": "result", "id": seq, "reqId": id,
                                "vu": 0, "iteration": 0, "statusCode": 0, "length": 0,
                                "durationMs": 0, "requestTime": "", "responseTime": "",
                                "note": "engine queue full", "markColor": "", "markNote": "",
                                "request": "", "response": "",
                            }));
                        }
                    }
                    Some(ScriptEvent::Log { level, message }) => {
                        (self.emit)(HAMMER_LOG, serde_json::json!({ "level": level, "message": message }));
                        tracing::info!(target: "hammer_script", "{}", message);
                    }
                    Some(ScriptEvent::Issue { issue_type, mark_color, mark_note }) => {
                        if issue_type.is_empty() {
                            continue;
                        }
                        if issues.insert(issue_type.clone()) {
                            (self.emit)(HAMMER_ISSUE, serde_json::json!({
                                "issueType": issue_type,
                                "markColor": mark_color,
                                "markNote": mark_note,
                            }));
                        }
                    }
                    Some(ScriptEvent::Mark { id, mark_color, mark_note }) => {
                        if let Some(display) = display_ids.get(&id) {
                            let display = *display;
                            batch.push(serde_json::json!({
                                "kind": "mark", "id": display,
                                "markColor": mark_color, "markNote": mark_note,
                            }));
                        }
                    }
                    Some(ScriptEvent::ScriptDone) => engine.close_queue(),
                    Some(ScriptEvent::Exited) => {
                        engine.close_queue();
                        break;
                    }
                },
                result = engine.results.recv() => match result {
                    None => {
                        // 引擎已排空：宽限片刻收齐脚本回调的 mark/issue 帧再收尾。
                        self.drain_script_tail(script, &mut batch, &display_ids, &mut issues)
                            .await;
                        break;
                    }
                    Some(row) => {
                        seq += 1;
                        display_ids.insert(row.req_id, seq);
                        stats.on_result(&row);
                        if callback_ids.remove(&row.req_id) {
                            let frame = response_frame(row.req_id, &row);
                            if script.send_response(&frame).await.is_err() {
                                // 脚本已死：不再等待回调标记，排空引擎后结束。
                                engine.close_queue();
                            }
                        }
                        batch.push(result_row_json(seq, &row));
                        if batch.len() >= PROGRESS_FLUSH_ROWS {
                            self.flush_progress(&mut batch);
                        }
                    }
                },
                _ = flush_tick.tick() => self.flush_progress(&mut batch),
            }
        }

        // 收尾：停止/关闭引擎与脚本，等待 worker 排空。
        engine.stop();
        engine.close_queue();
        let engine = engine;
        let _ = tokio::time::timeout(STOP_DRAIN_TIMEOUT, engine.done).await;
        cancel.store(true, Ordering::Relaxed);
        script.kill().await;
        self.flush_progress(&mut batch);
        (self.emit)(
            HAMMER_FINISHED,
            serde_json::json!(stats.summary(started.elapsed())),
        );
        (self.emit)(
            HAMMER_STATUS_CHANGED,
            serde_json::json!({ "running": false }),
        );
        self.clear_slot().await;
    }

    /// 引擎排空后的宽限收束：回调 mark/issue/log 帧可能仍在管道中，避免收尾丢标记。
    async fn drain_script_tail(
        &self,
        script: &mut ScriptHost,
        batch: &mut Vec<serde_json::Value>,
        display_ids: &HashMap<u64, u64>,
        issues: &mut HashSet<String>,
    ) {
        let grace = tokio::time::sleep(Duration::from_millis(500));
        tokio::pin!(grace);
        loop {
            tokio::select! {
                _ = &mut grace => break,
                event = script.events.recv() => match event {
                    Some(ScriptEvent::Mark { id, mark_color, mark_note }) => {
                        if let Some(display) = display_ids.get(&id) {
                            batch.push(serde_json::json!({
                                "kind": "mark", "id": display,
                                "markColor": mark_color, "markNote": mark_note,
                            }));
                        }
                    }
                    Some(ScriptEvent::Issue { issue_type, mark_color, mark_note }) => {
                        if !issue_type.is_empty() && issues.insert(issue_type.clone()) {
                            (self.emit)(HAMMER_ISSUE, serde_json::json!({
                                "issueType": issue_type,
                                "markColor": mark_color,
                                "markNote": mark_note,
                            }));
                        }
                    }
                    Some(ScriptEvent::Log { level, message }) => {
                        (self.emit)(HAMMER_LOG, serde_json::json!({ "level": level, "message": message }));
                    }
                    _ => break,
                },
            }
        }
    }

    fn flush_progress(&self, batch: &mut Vec<serde_json::Value>) {
        if batch.is_empty() {
            return;
        }
        (self.emit)(
            HAMMER_PROGRESS,
            serde_json::json!({ "rows": std::mem::take(batch) }),
        );
    }
}

fn truncate_raw(text: &str) -> String {
    if text.len() <= RAW_TRUNCATE {
        return text.to_string();
    }
    format!("{}…[truncated]", &text[..RAW_TRUNCATE])
}

fn result_row_json(seq: u64, row: &EngineResult) -> serde_json::Value {
    serde_json::json!({
        "kind": "result",
        "id": seq,
        "reqId": row.req_id,
        "vu": row.vu,
        "iteration": row.iteration,
        "statusCode": row.status,
        "length": row.body_len,
        "durationMs": row.duration_ms,
        "requestTime": row.request_time,
        "responseTime": row.response_time,
        "note": row.error.clone().unwrap_or_default(),
        "markColor": "",
        "markNote": "",
        "request": truncate_raw(&row.raw_request),
        "response": truncate_raw(&row.raw_response),
    })
}

fn response_frame(id: u64, row: &EngineResult) -> ResponseFrame {
    let mut headers = BTreeMap::new();
    for (key, value) in &row.headers {
        headers.insert(key.clone(), value.clone());
    }
    ResponseFrame {
        id,
        status_code: row.status,
        headers,
        body_base64: STANDARD.encode(&row.body),
        raw_response: truncate_raw(&row.raw_response),
        error: row.error.clone().unwrap_or_default(),
        vu: row.vu,
        iteration: row.iteration,
    }
}

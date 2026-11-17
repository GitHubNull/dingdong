//! 高并发引擎（对标 TurboHammer `src/engine/engine.go` 的 tokio 移植）：
//! N 个 VU worker 从有界共享队列取请求，HTTP/1.1 管道批量先写后读；
//! Blast 模式首批按公平份额全排干；停止时关闭队列由 worker 排空缓冲后退出。
//! 单条/批量执行与结果行构建见 `worker.rs`。

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;

use chrono::Local;
use tokio::sync::{mpsc, Barrier, Mutex as AsyncMutex, Notify};
use tokio::task::JoinHandle;

use super::pool::ConnectionPool;
use super::request::HammerRequest;
use super::worker::{process_batch, process_single};
use crate::network::tls::verifier::SeenCertStore;

const BLAST_DRAIN_CAP: usize = 10_000;
const BLAST_QUEUE_POLL: Duration = Duration::from_millis(2);
const DEFAULT_BLAST_DELAY: Duration = Duration::from_millis(10);

#[derive(Debug, Clone)]
pub struct EngineConfig {
    pub concurrency: usize,
    pub pipeline: usize,
    pub timeout: Duration,
    pub use_tls: bool,
    pub port: Option<u16>,
    pub blast: bool,
    pub blast_delay: Duration,
}

impl Default for EngineConfig {
    fn default() -> Self {
        Self {
            concurrency: 10,
            pipeline: 1,
            timeout: Duration::from_secs(30),
            use_tls: false,
            port: None,
            blast: false,
            blast_delay: DEFAULT_BLAST_DELAY,
        }
    }
}

impl EngineConfig {
    pub fn timeout_ms(&self) -> u64 {
        self.timeout.as_millis() as u64
    }
}

#[derive(Debug)]
pub struct QueuedRequest {
    pub id: u64,
    pub request: HammerRequest,
    pub callback: bool,
}

#[derive(Debug)]
pub struct EngineResult {
    pub req_id: u64,
    pub vu: usize,
    pub iteration: usize,
    pub status: u16,
    pub body_len: usize,
    pub duration_ms: u64,
    pub error: Option<String>,
    pub request_time: String,
    pub response_time: String,
    pub raw_request: String,
    pub raw_response: String,
    /// 回调所需：解析后的响应头与正文（正文上限见 http1::MAX_BODY_BYTES）。
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
}

pub(super) fn now_text() -> String {
    Local::now().format("%Y-%m-%d %H:%M:%S%.3f").to_string()
}

fn queue_capacity(cfg: &EngineConfig) -> usize {
    (cfg.concurrency * cfg.pipeline * 1000).max(10_000)
}

/// 引擎句柄：queue 供脚本宿主入队（满即拒，由调用方补"queue full"行）；
/// results 为结果行流；done 在 worker 全部退出后完成。
pub struct EngineRun {
    queue: Option<mpsc::Sender<QueuedRequest>>,
    pub results: mpsc::UnboundedReceiver<EngineResult>,
    pub done: JoinHandle<()>,
    depth: Arc<AtomicUsize>,
    stop_notify: Arc<Notify>,
}

impl EngineRun {
    #[cfg(test)]
    pub fn depth(&self) -> usize {
        self.depth.load(Ordering::Relaxed)
    }

    pub fn stop(&self) {
        self.stop_notify.notify_waiters();
    }

    /// 关闭入队端：worker 排空缓冲后退出（对标 close(reqQueue) + Stop）。
    pub fn close_queue(&mut self) {
        self.queue = None;
    }

    pub fn try_enqueue(&self, item: QueuedRequest) -> Result<(), Box<QueuedRequest>> {
        let queue = match &self.queue {
            Some(queue) => queue,
            None => return Err(Box::new(item)),
        };
        match queue.try_send(item) {
            Ok(()) => {
                self.depth.fetch_add(1, Ordering::Relaxed);
                Ok(())
            }
            Err(mpsc::error::TrySendError::Full(item)) => Err(Box::new(item)),
            Err(mpsc::error::TrySendError::Closed(item)) => Err(Box::new(item)),
        }
    }
}

pub async fn start(
    cfg: EngineConfig,
    host: String,
    seen: Arc<SeenCertStore>,
) -> Result<EngineRun, String> {
    let cfg = normalize(cfg);
    let pool = Arc::new(ConnectionPool::new(
        &host,
        cfg.concurrency,
        cfg.use_tls,
        cfg.port,
        seen,
    ));
    pool.pre_connect(cfg.concurrency).await?;

    let (queue_tx, queue_rx) = mpsc::channel::<QueuedRequest>(queue_capacity(&cfg));
    let shared_rx = Arc::new(AsyncMutex::new(queue_rx));
    let (result_tx, result_rx) = mpsc::unbounded_channel::<EngineResult>();
    let depth = Arc::new(AtomicUsize::new(0));
    let stop_notify = Arc::new(Notify::new());

    // 爆发屏障：releaser + 全部 worker 就位后同时放行，最大化首批评并发（对标 burstBarrier）。
    let barrier = Arc::new(Barrier::new(cfg.concurrency + 1));
    spawn_burst_releaser(
        cfg.blast,
        cfg.blast_delay,
        Arc::clone(&barrier),
        Arc::clone(&depth),
        Arc::clone(&stop_notify),
    );

    let mut handles = Vec::with_capacity(cfg.concurrency);
    for vu in 1..=cfg.concurrency {
        handles.push(spawn_worker(
            vu,
            cfg.clone(),
            Arc::clone(&pool),
            Arc::clone(&shared_rx),
            result_tx.clone(),
            Arc::clone(&depth),
            Arc::clone(&barrier),
        ));
    }
    drop(result_tx);

    let done = tokio::spawn(async move {
        for handle in handles {
            let _ = handle.await;
        }
        pool.close();
    });

    Ok(EngineRun {
        queue: Some(queue_tx),
        results: result_rx,
        done,
        depth,
        stop_notify,
    })
}

fn normalize(cfg: EngineConfig) -> EngineConfig {
    EngineConfig {
        concurrency: cfg.concurrency.max(1),
        pipeline: cfg.pipeline.max(1),
        timeout: if cfg.timeout.is_zero() {
            Duration::from_secs(30)
        } else {
            cfg.timeout
        },
        blast_delay: if cfg.blast_delay.is_zero() {
            DEFAULT_BLAST_DELAY
        } else {
            cfg.blast_delay
        },
        ..cfg
    }
}

fn spawn_burst_releaser(
    blast: bool,
    blast_delay: Duration,
    barrier: Arc<Barrier>,
    depth: Arc<AtomicUsize>,
    stop_notify: Arc<Notify>,
) {
    tokio::spawn(async move {
        if blast {
            // 等首批请求入队（脚本 Queue 可能稍后才到），再给 grace 期聚齐。
            while depth.load(Ordering::Relaxed) == 0 {
                tokio::select! {
                    _ = tokio::time::sleep(BLAST_QUEUE_POLL) => {}
                    _ = stop_notify.notified() => break,
                }
                if depth.load(Ordering::Relaxed) > 0 {
                    break;
                }
            }
            tokio::time::sleep(blast_delay).await;
        }
        // 无论是否停止都放行屏障：worker 需解锁才能感知队列关闭并退出。
        let _ = barrier.wait().await;
    });
}

#[allow(clippy::too_many_arguments)]
fn spawn_worker(
    vu: usize,
    cfg: EngineConfig,
    pool: Arc<ConnectionPool>,
    queue_rx: Arc<AsyncMutex<mpsc::Receiver<QueuedRequest>>>,
    results: mpsc::UnboundedSender<EngineResult>,
    depth: Arc<AtomicUsize>,
    barrier: Arc<Barrier>,
) -> JoinHandle<()> {
    tokio::spawn(async move {
        let _ = barrier.wait().await;
        let mut iteration = 0usize;
        let mut first_batch = true;
        loop {
            let batch_size = if cfg.blast && first_batch {
                // 首批公平份额：每 worker 约分 1/Concurrency 队列，上限防内存膨胀。
                let estimate = depth.load(Ordering::Relaxed) + cfg.concurrency;
                estimate
                    .div_ceil(cfg.concurrency)
                    .max(cfg.pipeline)
                    .min(BLAST_DRAIN_CAP)
            } else {
                cfg.pipeline
            };
            first_batch = false;

            let first = match queue_rx.lock().await.recv().await {
                Some(item) => item,
                None => return,
            };
            depth.fetch_sub(1, Ordering::Relaxed);
            let mut items = vec![first];
            while items.len() < batch_size {
                let next = queue_rx.lock().await.try_recv();
                match next {
                    Ok(item) => {
                        depth.fetch_sub(1, Ordering::Relaxed);
                        items.push(item);
                    }
                    Err(_) => break,
                }
            }
            iteration += items.len();
            let iter_start = iteration - items.len() + 1;
            if items.len() > 1 {
                process_batch(vu, iter_start, items, &cfg, &pool, &results).await;
            } else {
                let item = items.pop().expect("one item");
                process_single(vu, iteration, item, &cfg, &pool, &results).await;
            }
        }
    })
}

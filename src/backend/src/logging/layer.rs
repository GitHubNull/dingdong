use std::fmt::Write as _;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;

use tokio::sync::mpsc;
use tracing::field::{Field, Visit};
use tracing::{Event, Level, Metadata, Subscriber};
use tracing_subscriber::layer::{Context, Layer};
use tracing_subscriber::prelude::*;
use tracing_subscriber::registry::LookupSpan;

const CHANNEL_CAP: usize = 16_384;
const SELF_TARGET_PREFIX: &str = "dingdong_lib::logging";

#[derive(Debug)]
pub struct RawLogEvent {
    pub ts_ms: i64,
    pub level: &'static str,
    pub target: String,
    pub message: String,
}

static SENDER: OnceLock<mpsc::Sender<RawLogEvent>> = OnceLock::new();
static DROPPED: AtomicU64 = AtomicU64::new(0);

pub fn init() -> mpsc::Receiver<RawLogEvent> {
    let (sender, receiver) = mpsc::channel(CHANNEL_CAP);
    let _ = SENDER.set(sender);
    receiver
}

pub fn dropped_count() -> u64 {
    DROPPED.load(Ordering::Relaxed)
}

pub fn is_self_target(target: &str) -> bool {
    target.starts_with(SELF_TARGET_PREFIX)
}

pub struct DingdongLogLayer;

impl<S> Layer<S> for DingdongLogLayer
where
    S: Subscriber + for<'span> LookupSpan<'span>,
{
    fn on_event(&self, event: &Event<'_>, _context: Context<'_, S>) {
        let metadata: &Metadata<'_> = event.metadata();
        if is_self_target(metadata.target()) {
            return;
        }
        let Some(sender) = SENDER.get() else {
            return;
        };
        let mut visitor = MessageVisitor::default();
        event.record(&mut visitor);
        let raw = RawLogEvent {
            ts_ms: chrono::Local::now().timestamp_millis(),
            level: level_name(metadata.level()),
            target: metadata.target().to_string(),
            message: visitor.message,
        };
        if sender.try_send(raw).is_err() {
            DROPPED.fetch_add(1, Ordering::Relaxed);
        }
    }
}

pub fn register_subscriber() {
    let filter = tracing_subscriber::EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info"));
    let _ = tracing_subscriber::registry()
        .with(filter)
        .with(tracing_subscriber::fmt::layer().with_writer(std::io::stderr))
        .with(DingdongLogLayer)
        .try_init();
}

fn level_name(level: &Level) -> &'static str {
    match *level {
        Level::ERROR => "ERROR",
        Level::WARN => "WARN",
        Level::INFO => "INFO",
        Level::DEBUG => "DEBUG",
        Level::TRACE => "TRACE",
    }
}

#[derive(Default)]
struct MessageVisitor {
    message: String,
}

impl Visit for MessageVisitor {
    fn record_debug(&mut self, field: &Field, value: &dyn std::fmt::Debug) {
        if field.name() == "message" {
            let _ = write!(self.message, "{value:?}");
        } else if self.message.is_empty() {
            let _ = write!(self.message, "{}={value:?}", field.name());
        } else {
            let _ = write!(self.message, " {}={value:?}", field.name());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skips_own_module_targets() {
        assert!(is_self_target("dingdong_lib::logging::worker"));
        assert!(is_self_target("dingdong_lib::logging"));
        assert!(!is_self_target("dingdong_lib::proxy::handler"));
        assert!(!is_self_target("hudsucker"));
    }

    #[test]
    fn level_names_are_uppercase() {
        assert_eq!(level_name(&Level::ERROR), "ERROR");
        assert_eq!(level_name(&Level::WARN), "WARN");
        assert_eq!(level_name(&Level::INFO), "INFO");
        assert_eq!(level_name(&Level::DEBUG), "DEBUG");
        assert_eq!(level_name(&Level::TRACE), "TRACE");
    }
}

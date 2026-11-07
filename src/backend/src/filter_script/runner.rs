use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::Duration;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use tokio::process::Command;
use tokio::sync::{Semaphore, SemaphorePermit};
use tokio::time::sleep;

use super::build::ensure_binary;
use super::model::{HistoryItem, ScriptItemError, ScriptRunResult};
use super::process::{execute, exit_error};
use super::protocol::{render_runner, WireResult, PROTOCOL_VERSION};

pub const MAX_SOURCE_BYTES: usize = 128 * 1024;
const MAX_BATCH_ITEMS: usize = 100;
const MAX_BATCH_BODY_BYTES: usize = 32 * 1024 * 1024;
const RUN_TIMEOUT: Duration = Duration::from_secs(15);

static RUN_LIMIT: OnceLock<Semaphore> = OnceLock::new();

pub struct GoScriptRunner {
    cache_dir: PathBuf,
}

impl GoScriptRunner {
    pub fn new(cache_dir: impl Into<PathBuf>) -> Self {
        Self {
            cache_dir: cache_dir.into(),
        }
    }

    pub async fn run(
        &self,
        source: &str,
        items: &[HistoryItem],
        cancel: Arc<AtomicBool>,
    ) -> Result<ScriptRunResult, String> {
        validate_source(source)?;
        if items.is_empty() {
            return Ok(ScriptRunResult::default());
        }
        let batches = make_batches(items)?;
        check_cancelled(&cancel)?;
        let binary = ensure_binary(
            &self.cache_dir,
            &render_runner(source),
            PROTOCOL_VERSION,
            &cancel,
        )
        .await?;
        let _run_guard = acquire_run_permit(&cancel).await?;
        let mut result = ScriptRunResult::default();
        for batch in batches {
            check_cancelled(&cancel)?;
            let input = encode_batch(&batch)?;
            let mut command = Command::new(&binary);
            let output = execute(
                &mut command,
                Some(input),
                &cancel,
                RUN_TIMEOUT,
                "Go script batch",
            )
            .await?;
            if !output.status.success() {
                return Err(exit_error("Go script batch", &output));
            }
            check_cancelled(&cancel)?;
            consume_output(&output.stdout, &batch, &mut result)?;
        }
        Ok(result)
    }
}

fn validate_source(source: &str) -> Result<(), String> {
    if source.trim().is_empty() {
        return Err("Go filter source is empty".to_string());
    }
    if source.len() > MAX_SOURCE_BYTES {
        return Err(format!(
            "Go filter source is {} bytes; maximum is {MAX_SOURCE_BYTES}",
            source.len()
        ));
    }
    Ok(())
}

fn make_batches(items: &[HistoryItem]) -> Result<Vec<Vec<&HistoryItem>>, String> {
    let mut ids = HashSet::with_capacity(items.len());
    let mut batches = Vec::new();
    let mut current = Vec::new();
    let mut current_body_bytes = 0usize;
    for item in items {
        if !ids.insert(item.id) {
            return Err(format!("duplicate input history item id {}", item.id));
        }
        let body_bytes = decoded_body_size(item)?;
        if body_bytes > MAX_BATCH_BODY_BYTES {
            return Err(format!(
                "history item {} has {body_bytes} decoded body bytes; batch maximum is {MAX_BATCH_BODY_BYTES}",
                item.id
            ));
        }
        if current.len() == MAX_BATCH_ITEMS
            || current_body_bytes + body_bytes > MAX_BATCH_BODY_BYTES
        {
            batches.push(std::mem::take(&mut current));
            current_body_bytes = 0;
        }
        current.push(item);
        current_body_bytes += body_bytes;
    }
    if !current.is_empty() {
        batches.push(current);
    }
    Ok(batches)
}

fn decoded_body_size(item: &HistoryItem) -> Result<usize, String> {
    let request = STANDARD
        .decode(item.request_body.as_bytes())
        .map_err(|error| {
            format!(
                "history item {} has invalid requestBody Base64: {error}",
                item.id
            )
        })?;
    let response = match &item.response_body {
        Some(body) => STANDARD.decode(body.as_bytes()).map_err(|error| {
            format!(
                "history item {} has invalid responseBody Base64: {error}",
                item.id
            )
        })?,
        None => Vec::new(),
    };
    request
        .len()
        .checked_add(response.len())
        .ok_or_else(|| format!("history item {} decoded body size overflow", item.id))
}

fn encode_batch(batch: &[&HistoryItem]) -> Result<Vec<u8>, String> {
    let mut input = Vec::new();
    for item in batch {
        serde_json::to_writer(&mut input, item)
            .map_err(|error| format!("failed to encode history item {}: {error}", item.id))?;
        input.push(b'\n');
    }
    Ok(input)
}

fn consume_output(
    stdout: &[u8],
    batch: &[&HistoryItem],
    result: &mut ScriptRunResult,
) -> Result<(), String> {
    let expected: HashSet<i64> = batch.iter().map(|item| item.id).collect();
    let mut outputs = HashMap::with_capacity(batch.len());
    for (index, line) in stdout.split(|byte| *byte == b'\n').enumerate() {
        if line.iter().all(u8::is_ascii_whitespace) {
            continue;
        }
        let wire: WireResult = serde_json::from_slice(line)
            .map_err(|error| format!("invalid Go script output on line {}: {error}", index + 1))?;
        if !expected.contains(&wire.id) {
            return Err(format!(
                "Go script returned unknown history item id {}",
                wire.id
            ));
        }
        if wire.match_value.is_some() == wire.error.is_some() {
            return Err(format!(
                "Go script output for id {} must contain exactly one of match or error",
                wire.id
            ));
        }
        if outputs.insert(wire.id, wire).is_some() {
            return Err("Go script returned a duplicate history item id".to_string());
        }
    }
    for item in batch {
        let wire = outputs
            .remove(&item.id)
            .ok_or_else(|| format!("Go script omitted history item id {}", item.id))?;
        if let Some(error) = wire.error {
            result.errors.push(ScriptItemError { id: item.id, error });
        } else if wire.match_value == Some(true) {
            result.matched_ids.push(item.id);
        }
    }
    Ok(())
}

fn run_limit() -> &'static Semaphore {
    RUN_LIMIT.get_or_init(|| Semaphore::new(1))
}

async fn acquire_run_permit(cancel: &AtomicBool) -> Result<SemaphorePermit<'static>, String> {
    loop {
        check_cancelled(cancel)?;
        tokio::select! {
            permit = run_limit().acquire() => {
                return permit.map_err(|_| "Go script run semaphore closed".to_string());
            }
            _ = sleep(Duration::from_millis(25)) => {}
        }
    }
}

fn check_cancelled(cancel: &AtomicBool) -> Result<(), String> {
    if cancel.load(Ordering::Relaxed) {
        Err("Go script run cancelled".to_string())
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(id: i64) -> HistoryItem {
        HistoryItem {
            id,
            ..HistoryItem::default()
        }
    }

    #[test]
    fn batches_have_at_most_one_hundred_items() {
        let items: Vec<_> = (0..101).map(item).collect();
        let batches = make_batches(&items).unwrap();
        assert_eq!(batches.len(), 2);
        assert_eq!(batches[0].len(), 100);
        assert_eq!(batches[1].len(), 1);
    }

    #[test]
    fn invalid_base64_is_an_explicit_error() {
        let mut value = item(1);
        value.request_body = "not base64".to_string();
        let error = make_batches(&[value]).unwrap_err();
        assert!(error.contains("invalid requestBody Base64"));
    }

    #[test]
    fn output_is_mapped_in_input_order() {
        let items = [item(2), item(1)];
        let batch: Vec<_> = items.iter().collect();
        let mut result = ScriptRunResult::default();
        consume_output(
            br#"{"id":1,"error":"bad"}
{"id":2,"match":true}
"#,
            &batch,
            &mut result,
        )
        .unwrap();
        assert_eq!(result.matched_ids, vec![2]);
        assert_eq!(result.errors[0].id, 1);
    }

    #[test]
    fn output_protocol_violations_are_rejected() {
        let items = [item(1), item(2)];
        let batch: Vec<_> = items.iter().collect();
        for (output, expected) in [
            (&b"not-json\n"[..], "invalid Go script output"),
            (&b"{\"id\":3,\"match\":true}\n"[..], "unknown"),
            (
                &b"{\"id\":1,\"match\":true}\n{\"id\":1,\"match\":false}\n"[..],
                "duplicate",
            ),
            (&b"{\"id\":1,\"match\":true}\n"[..], "omitted"),
            (
                &b"{\"id\":1,\"match\":true,\"error\":\"bad\"}\n"[..],
                "exactly one",
            ),
        ] {
            let mut result = ScriptRunResult::default();
            let error = consume_output(output, &batch, &mut result).unwrap_err();
            assert!(error.contains(expected), "expected {expected}: {error}");
        }
    }
}

use std::collections::{HashMap, HashSet};
use std::sync::atomic::AtomicBool;
use std::sync::OnceLock;
use std::time::Duration;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use tokio::process::Command;
use tokio::sync::{Semaphore, SemaphorePermit};
use tokio::time::sleep;

use super::model::HookKind;
use super::runtime::PluginRuntime;
use super::scaffold::{render_plugin_sources, PLUGIN_PROTOCOL_VERSION};
use crate::events::PLUGIN_FINDING;
use crate::filter_script::{
    ensure_binary_files, execute, exit_error, HistoryItem, ScriptItemError,
};

const MAX_BATCH_ITEMS: usize = 100;
const MAX_BATCH_BODY_BYTES: usize = 32 * 1024 * 1024;
const PASSIVE_TIMEOUT: Duration = Duration::from_secs(15);

static PASSIVE_LIMIT: OnceLock<Semaphore> = OnceLock::new();

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PassiveFinding {
    pub id: i64,
    pub severity: String,
    pub title: String,
    pub detail: String,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PassiveRunResult {
    pub findings: Vec<PassiveFinding>,
    pub errors: Vec<ScriptItemError>,
    pub scanned: usize,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct PassiveWireResult {
    id: i64,
    #[serde(default)]
    finding: Option<WireFinding>,
    #[serde(default)]
    error: Option<String>,
}

#[derive(Debug, Deserialize)]
struct WireFinding {
    severity: String,
    title: String,
    detail: String,
}

impl PluginRuntime {
    pub async fn run_passive(
        &self,
        id: &str,
        items: &[HistoryItem],
    ) -> Result<PassiveRunResult, String> {
        let record = self
            .store()
            .get(id)
            .ok_or_else(|| format!("plugin {id} does not exist"))?;
        if !record.manifest.supports(HookKind::Passive) {
            return Err(format!(
                "plugin {} does not declare the passive hook",
                record.manifest.name
            ));
        }
        if !record.enabled {
            return Err(format!("plugin {} is not enabled", record.manifest.name));
        }
        let sources = self.store().read_go_sources(&record)?;
        let rendered = render_plugin_sources(&record.manifest, &sources)?;
        let cancel = AtomicBool::new(false);
        let binary = ensure_binary_files(
            self.cache_dir(),
            &rendered,
            &sources.companions,
            PLUGIN_PROTOCOL_VERSION,
            &cancel,
        )
        .await
        .map_err(|error| format!("failed to build plugin {}: {error}", record.manifest.name))?;
        let batches = make_batches(items)?;
        let _guard = acquire_passive_permit(&cancel).await?;
        let mut result = PassiveRunResult::default();
        for batch in batches {
            let input = encode_batch(&batch)?;
            let mut command = Command::new(&binary);
            command.arg("--passive");
            let output = execute(
                &mut command,
                Some(input),
                &cancel,
                PASSIVE_TIMEOUT,
                "plugin passive batch",
            )
            .await?;
            if !output.status.success() {
                return Err(exit_error("plugin passive batch", &output));
            }
            consume_output(&output.stdout, &batch, &mut result, id, self.emit())?;
            result.scanned += batch.len();
        }
        Ok(result)
    }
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
    result: &mut PassiveRunResult,
    plugin_id: &str,
    emit: &crate::events::EventSink,
) -> Result<(), String> {
    let expected: HashSet<i64> = batch.iter().map(|item| item.id).collect();
    let mut outputs = HashMap::with_capacity(batch.len());
    for (index, line) in stdout.split(|byte| *byte == b'\n').enumerate() {
        if line.iter().all(u8::is_ascii_whitespace) {
            continue;
        }
        let wire: PassiveWireResult = serde_json::from_slice(line).map_err(|error| {
            format!(
                "invalid plugin passive output on line {}: {error}",
                index + 1
            )
        })?;
        if !expected.contains(&wire.id) {
            return Err(format!(
                "plugin returned unknown history item id {}",
                wire.id
            ));
        }
        if wire.finding.is_some() && wire.error.is_some() {
            return Err(format!(
                "plugin output for id {} carries both finding and error",
                wire.id
            ));
        }
        if outputs.insert(wire.id, wire).is_some() {
            return Err("plugin returned a duplicate history item id".to_string());
        }
    }
    for item in batch {
        let wire = outputs
            .remove(&item.id)
            .ok_or_else(|| format!("plugin omitted history item id {}", item.id))?;
        if let Some(error) = wire.error {
            result.errors.push(ScriptItemError { id: item.id, error });
        } else if let Some(finding) = wire.finding {
            let finding = PassiveFinding {
                id: item.id,
                severity: finding.severity,
                title: finding.title,
                detail: finding.detail,
            };
            (emit)(
                PLUGIN_FINDING,
                serde_json::json!({
                    "pluginId": plugin_id,
                    "requestId": finding.id,
                    "severity": finding.severity,
                    "title": finding.title,
                    "detail": finding.detail,
                }),
            );
            result.findings.push(finding);
        }
    }
    Ok(())
}

fn passive_limit() -> &'static Semaphore {
    PASSIVE_LIMIT.get_or_init(|| Semaphore::new(1))
}

async fn acquire_passive_permit(_cancel: &AtomicBool) -> Result<SemaphorePermit<'static>, String> {
    loop {
        tokio::select! {
            permit = passive_limit().acquire() => {
                return permit.map_err(|_| "plugin passive semaphore closed".to_string());
            }
            _ = sleep(Duration::from_millis(25)) => {}
        }
    }
}

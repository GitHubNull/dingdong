use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Instant;

use crate::db::Db;
use crate::filter_script::{GoScriptRunner, HistoryItem};
use crate::scope::{ScopeConfig, ScopeEvaluator, ScopeStore};

use super::convert::to_history_item;
use super::match_rule::compile_match_matcher;
use super::search::SearchMatcher;
use super::{FilterRequestConfig, FilterResult, FilterStats};

const DB_CHUNK_SIZE: usize = 500;

pub struct FilterService {
    db: Db,
    scope: Arc<ScopeStore>,
    scope_evaluator: Arc<ScopeEvaluator>,
    go_runner: Arc<GoScriptRunner>,
    operations: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

impl FilterService {
    pub fn new(
        db: Db,
        scope: Arc<ScopeStore>,
        scope_evaluator: Arc<ScopeEvaluator>,
        go_runner: Arc<GoScriptRunner>,
    ) -> Self {
        Self {
            db,
            scope,
            scope_evaluator,
            go_runner,
            operations: Mutex::new(HashMap::new()),
        }
    }

    pub async fn filter(
        &self,
        operation_id: String,
        ids: Vec<i64>,
        config: FilterRequestConfig,
    ) -> Result<FilterResult, String> {
        let (cancel, _registration) = self.register(&operation_id)?;
        self.run(operation_id, ids, config, cancel).await
    }

    pub fn cancel(&self, operation_id: &str) {
        if let Some(cancel) = self.lock_operations().get(operation_id) {
            cancel.store(true, Ordering::Relaxed);
        }
    }

    async fn run(
        &self,
        operation_id: String,
        ids: Vec<i64>,
        config: FilterRequestConfig,
        cancel: Arc<AtomicBool>,
    ) -> Result<FilterResult, String> {
        let started = Instant::now();
        let ids = unique_ids(ids);
        let (scope_config, scope_revision) = self.scope_snapshot();
        if ids.is_empty() {
            return Ok(result(
                operation_id,
                ids,
                vec![],
                vec![],
                vec![],
                scope_revision,
                started,
            ));
        }
        if config.script.enabled && config.match_config.enabled {
            return Err("script and match filters cannot be enabled at the same time".to_string());
        }
        let match_matcher = if config.match_config.enabled {
            compile_match_matcher(&config.match_config).map_err(|error| error.to_string())?
        } else {
            None
        };
        let remote = config.in_scope_only
            || config.script.enabled
            || match_matcher.is_some()
            || config.search.negative
            || !config.search.term.trim().is_empty();
        if !remote {
            return Ok(result(
                operation_id,
                ids.clone(),
                ids,
                vec![],
                vec![],
                scope_revision,
                started,
            ));
        }
        let search = SearchMatcher::compile(&config.search)?;
        let include_bodies = config.script.enabled
            || (search.is_some() && config.search.fields.needs_bodies())
            || match_matcher
                .as_ref()
                .is_some_and(|matcher| matcher.needs_bodies());
        let mut matched = HashSet::new();
        let mut failed = HashSet::new();
        let mut warnings = Vec::new();
        let mut script_items = Vec::new();

        for chunk in ids.chunks(DB_CHUNK_SIZE) {
            check_cancelled(&cancel)?;
            let records = self
                .db
                .get_filter_records(chunk.to_vec(), include_bodies)
                .await?;
            for record in records {
                check_cancelled(&cancel)?;
                if search
                    .as_ref()
                    .is_some_and(|search| !search.matches(&record))
                {
                    continue;
                }
                let needs_scope = config.in_scope_only || config.script.enabled;
                let in_scope = if needs_scope {
                    check_cancelled(&cancel)?;
                    let evaluated = self
                        .scope_evaluator
                        .is_in_scope(&scope_config, &record.url)
                        .await;
                    check_cancelled(&cancel)?;
                    match evaluated {
                        Ok(value) => value,
                        Err(error) => {
                            failed.insert(record.id);
                            warnings.push(format!(
                                "request {} scope evaluation failed: {error}",
                                record.id
                            ));
                            continue;
                        }
                    }
                } else {
                    false
                };
                if config.in_scope_only && !in_scope {
                    continue;
                }
                if config.script.enabled {
                    script_items.push(to_history_item(&record, in_scope));
                } else {
                    if match_matcher
                        .as_ref()
                        .is_some_and(|matcher| !matcher.matches(&record))
                    {
                        continue;
                    }
                    matched.insert(record.id);
                }
            }
        }

        if config.script.enabled {
            self.apply_script(
                &config.script.source,
                script_items,
                &cancel,
                &mut matched,
                &mut failed,
                &mut warnings,
            )
            .await?;
        }
        check_cancelled(&cancel)?;
        let matched_ids = ordered_matches(&ids, &matched);
        let failed_ids = ordered_matches(&ids, &failed);
        Ok(result(
            operation_id,
            ids,
            matched_ids,
            failed_ids,
            warnings,
            scope_revision,
            started,
        ))
    }

    async fn apply_script(
        &self,
        source: &str,
        items: Vec<HistoryItem>,
        cancel: &Arc<AtomicBool>,
        matched: &mut HashSet<i64>,
        failed: &mut HashSet<i64>,
        warnings: &mut Vec<String>,
    ) -> Result<(), String> {
        check_cancelled(cancel)?;
        let candidate_ids: Vec<i64> = items.iter().map(|item| item.id).collect();
        match self.go_runner.run(source, &items, Arc::clone(cancel)).await {
            Ok(output) => {
                matched.extend(output.matched_ids);
                for error in output.errors {
                    failed.insert(error.id);
                    warnings.push(format!(
                        "request {} Go filter failed: {}",
                        error.id, error.error
                    ));
                }
            }
            Err(error) => {
                check_cancelled(cancel)?;
                failed.extend(candidate_ids);
                warnings.push(format!("Go filter failed closed: {error}"));
            }
        }
        Ok(())
    }

    fn register(
        &self,
        operation_id: &str,
    ) -> Result<(Arc<AtomicBool>, OperationRegistration<'_>), String> {
        if operation_id.trim().is_empty() {
            return Err("filter operation id is empty".to_string());
        }
        let mut operations = self.lock_operations();
        if operations.contains_key(operation_id) {
            return Err(format!("filter operation already running: {operation_id}"));
        }
        let cancel = Arc::new(AtomicBool::new(false));
        operations.insert(operation_id.to_string(), Arc::clone(&cancel));
        let registration = OperationRegistration {
            operations: &self.operations,
            operation_id: operation_id.to_string(),
        };
        Ok((cancel, registration))
    }

    fn lock_operations(&self) -> MutexGuard<'_, HashMap<String, Arc<AtomicBool>>> {
        self.operations
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn scope_snapshot(&self) -> (ScopeConfig, u64) {
        loop {
            let before = self.scope.revision();
            let config = self.scope.snapshot();
            let after = self.scope.revision();
            if before == after {
                return (config, after);
            }
        }
    }
}

struct OperationRegistration<'a> {
    operations: &'a Mutex<HashMap<String, Arc<AtomicBool>>>,
    operation_id: String,
}

impl Drop for OperationRegistration<'_> {
    fn drop(&mut self) {
        let mut operations = self
            .operations
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        operations.remove(&self.operation_id);
    }
}

fn unique_ids(ids: Vec<i64>) -> Vec<i64> {
    let mut seen = HashSet::with_capacity(ids.len());
    ids.into_iter().filter(|id| seen.insert(*id)).collect()
}

fn ordered_matches(ids: &[i64], selected: &HashSet<i64>) -> Vec<i64> {
    ids.iter()
        .copied()
        .filter(|id| selected.contains(id))
        .collect()
}

fn check_cancelled(cancel: &AtomicBool) -> Result<(), String> {
    if cancel.load(Ordering::Relaxed) {
        Err("filter operation cancelled".to_string())
    } else {
        Ok(())
    }
}

fn result(
    operation_id: String,
    ids: Vec<i64>,
    matched_ids: Vec<i64>,
    failed_ids: Vec<i64>,
    warnings: Vec<String>,
    scope_revision: u64,
    started: Instant,
) -> FilterResult {
    let stats = FilterStats {
        total: ids.len(),
        matched: matched_ids.len(),
        failed: failed_ids.len(),
        duration_ms: u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX),
    };
    FilterResult {
        operation_id,
        matched_ids,
        failed_ids,
        warnings,
        scope_revision,
        stats,
    }
}

//! 入侵器攻击执行器：惰性展开变体、并发/节流控制、暂停/停止、进度聚合事件。
//! 执行复用 replay 执行内核（不写库、不记流量日志），结果仅经事件推送到前端内存。

mod attack;
mod grep;
mod http;
mod row;

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use regex::Regex;
use serde_json::json;

use crate::dto::{
    AttackType, GrepExtractRule, IntruderResultRow, IntruderRunConfig, RedirectPolicyKind,
    MAX_ATTACK_REQUESTS,
};
use crate::events::{EventSink, INTRUDER_FINISHED, INTRUDER_PROGRESS};
use crate::replay::ReplayService;
use crate::scope::ScopeStore;

use super::payload::expand_set;
use super::raw_template;
use super::variants::variant_count;

pub(crate) use attack::run_attack;
use grep::{compile_auto_pause, compile_matchers};
use http::build_attack_client;
use row::RowSettings;

pub(crate) const MAX_CONCURRENCY: usize = 32;
pub(crate) const PROGRESS_FLUSH_MS: u64 = 50;
pub(crate) const PROGRESS_FLUSH_ROWS: usize = 20;

pub(crate) struct Operation {
    pub(crate) pause: AtomicBool,
    pub(crate) stop: AtomicBool,
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) struct AttackOutcome {
    pub(crate) reason: &'static str,
    pub(crate) error_count: usize,
}

pub struct IntruderRunner {
    replay: Arc<ReplayService>,
    scope: Arc<ScopeStore>,
    emit: EventSink,
    operations: Arc<Mutex<HashMap<String, Arc<Operation>>>>,
}

impl IntruderRunner {
    pub fn new(replay: Arc<ReplayService>, scope: Arc<ScopeStore>, emit: EventSink) -> Self {
        Self {
            replay,
            scope,
            emit,
            operations: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    /// 校验并启动一次攻击（后台执行，进度经 `intruder:progress` 事件推送）。
    pub fn run(&self, config: IntruderRunConfig) -> Result<(), String> {
        let sets = validate_and_expand(&config)?;
        let variant_total = variant_count(
            config.attack_type,
            config.positions.len(),
            &sets.iter().map(Vec::len).collect::<Vec<_>>(),
        );
        if variant_total == 0 {
            return Err("攻击请求数为 0：请检查 payload 集与位置标记".to_string());
        }
        if variant_total > MAX_ATTACK_REQUESTS {
            return Err(format!(
                "攻击请求数 {variant_total} 超过上限 {MAX_ATTACK_REQUESTS}，请缩小 payload 范围"
            ));
        }
        let settings = self.build_row_settings(&config)?;
        let encode_chars: Vec<Option<String>> = config
            .payload_sets
            .iter()
            .map(|set| set.url_encode_chars.clone())
            .collect();
        let scope_cfg =
            (config.redirects.policy == RedirectPolicyKind::InScope).then(|| self.scope.snapshot());
        let target_url = match config.template_text.as_deref() {
            Some(template) => {
                raw_template::parse(template)
                    .map_err(|error| format!("模板解析失败: {error}"))?
                    .url
            }
            None => config.base_request.url.clone(),
        };
        let client = Arc::new(build_attack_client(
            &config.http,
            &config.redirects,
            &target_url,
            scope_cfg.as_ref(),
        ));
        let total = variant_total + usize::from(config.attack_results.baseline);
        let operation = Arc::new(Operation {
            pause: AtomicBool::new(false),
            stop: AtomicBool::new(false),
        });
        self.operations
            .lock()
            .unwrap()
            .insert(config.attack_id.clone(), Arc::clone(&operation));

        let replay = Arc::clone(&self.replay);
        let emit = Arc::clone(&self.emit);
        let operations = Arc::clone(&self.operations);
        let attack_id = config.attack_id.clone();
        tauri::async_runtime::spawn(async move {
            let outcome = run_attack(
                config,
                sets,
                total,
                settings,
                client,
                encode_chars,
                operation,
                replay,
                &emit,
            )
            .await;
            emit(
                INTRUDER_FINISHED,
                json!({
                    "attackId": attack_id,
                    "reason": outcome.reason,
                    "total": total,
                    "errorCount": outcome.error_count,
                }),
            );
            operations.lock().unwrap().remove(&attack_id);
            outcome
        });
        Ok(())
    }

    fn build_row_settings(&self, config: &IntruderRunConfig) -> Result<Arc<RowSettings>, String> {
        Ok(Arc::new(RowSettings {
            matchers: compile_matchers(&config.grep)?,
            exclude_match_headers: config.grep.exclude_http_headers,
            extractors: compile_extractors(&config.grep.extract)?,
            max_capture_length: config.grep.max_capture_length,
            auto_pause_regexes: compile_auto_pause(&config.auto_pause)?,
            auto_pause_mode: config.auto_pause.mode,
            grep_payloads: config.grep_payloads.clone(),
            store_requests: config.attack_results.store_requests,
            store_responses: config.attack_results.store_responses,
            retries: config.error_handling.retries,
            retry_pause: Duration::from_millis(config.error_handling.retry_pause_ms),
        }))
    }

    pub fn pause(&self, attack_id: &str) -> Result<(), String> {
        let operations = self.operations.lock().unwrap();
        let operation = operations
            .get(attack_id)
            .ok_or_else(|| "攻击不存在或已结束".to_string())?;
        operation.pause.store(true, Ordering::Relaxed);
        Ok(())
    }

    pub fn resume(&self, attack_id: &str) -> Result<(), String> {
        let operations = self.operations.lock().unwrap();
        let operation = operations
            .get(attack_id)
            .ok_or_else(|| "攻击不存在或已结束".to_string())?;
        operation.pause.store(false, Ordering::Relaxed);
        Ok(())
    }

    pub fn stop(&self, attack_id: &str) -> Result<(), String> {
        let operations = self.operations.lock().unwrap();
        let operation = operations
            .get(attack_id)
            .ok_or_else(|| "攻击不存在或已结束".to_string())?;
        operation.stop.store(true, Ordering::Relaxed);
        Ok(())
    }
}

pub(crate) fn validate_and_expand(config: &IntruderRunConfig) -> Result<Vec<Vec<String>>, String> {
    if config.positions.is_empty() {
        return Err("请至少标记一个 § 位置".to_string());
    }
    let single_set = matches!(
        config.attack_type,
        AttackType::Sniper | AttackType::BatteringRam
    );
    if single_set && config.payload_sets.is_empty() {
        return Err("缺少 payload 集".to_string());
    }
    if !single_set && config.payload_sets.len() != config.positions.len() {
        return Err(format!(
            "{} 攻击要求 payload 集数量（{}）与位置数量（{}）一致",
            if config.attack_type == AttackType::Pitchfork {
                "Pitchfork"
            } else {
                "Cluster bomb"
            },
            config.payload_sets.len(),
            config.positions.len()
        ));
    }
    if let Some(template) = config.template_text.as_deref() {
        raw_template::parse(template).map_err(|error| format!("模板解析失败: {error}"))?;
        let mut ranges: Vec<(usize, usize)> = Vec::with_capacity(config.positions.len());
        for position in &config.positions {
            if position.field != "raw" {
                return Err(format!(
                    "raw 模板模式下位置字段必须是 raw: {}",
                    position.field
                ));
            }
            if position.start > position.end || position.end > template.len() {
                return Err(format!(
                    "位置偏移无效: raw[{}..{}] / 模板长度 {}",
                    position.start,
                    position.end,
                    template.len()
                ));
            }
            if !template.is_char_boundary(position.start)
                || !template.is_char_boundary(position.end)
            {
                return Err("位置偏移不在 UTF-8 字符边界".to_string());
            }
            ranges.push((position.start, position.end));
        }
        ranges.sort_unstable();
        for pair in ranges.windows(2) {
            if pair[1].0 < pair[0].1 {
                return Err("位置区间重叠".to_string());
            }
        }
    } else {
        for position in &config.positions {
            if position.field == "raw" {
                return Err("raw 位置需要同时提供 templateText".to_string());
            }
            let valid = position.field == "method"
                || position.field == "url"
                || position.field == "body"
                || position.field.starts_with("header:");
            if !valid {
                return Err(format!("未知的位置字段: {}", position.field));
            }
            if position.start > position.end {
                return Err(format!(
                    "位置偏移无效: {}[{}..{}]",
                    position.field, position.start, position.end
                ));
            }
        }
    }
    config.payload_sets.iter().map(expand_set).collect()
}

pub(crate) fn compile_extractors(
    rules: &[GrepExtractRule],
) -> Result<Vec<(String, Regex, usize)>, String> {
    rules
        .iter()
        .map(|rule| {
            let regex = Regex::new(&rule.regex)
                .map_err(|error| format!("grep extract 正则无效 {}: {error}", rule.regex))?;
            Ok((rule.name.clone(), regex, rule.group))
        })
        .collect()
}

pub(crate) fn flush_progress(
    buffer: &mut Vec<IntruderResultRow>,
    emit: &EventSink,
    attack_id: &str,
    done: usize,
    total: usize,
) {
    if buffer.is_empty() {
        return;
    }
    let results = std::mem::take(buffer);
    emit(
        INTRUDER_PROGRESS,
        json!({
            "attackId": attack_id,
            "done": done,
            "total": total,
            "results": results,
        }),
    );
}

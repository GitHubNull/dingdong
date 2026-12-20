//! 解析节点共享辅助：正文限额/UTF-8 检查、序列出口、帧构造。

use std::collections::BTreeMap;

use super::engine_types::{NodeResult, SeqBatch, SeqItem, MAX_SEQ_ITEMS, MAX_SEQ_TOTAL_BYTES};
use super::ports::HookMessage;

pub const MAX_PARSE_BODY_BYTES: usize = 4 * 1024 * 1024;

/// 读取正文为 UTF-8 文本并校验大小。
pub fn body_text(message: &HookMessage) -> Result<String, String> {
    if message.body.len() > MAX_PARSE_BODY_BYTES {
        return Err(format!(
            "正文超过 {} MiB 上限",
            MAX_PARSE_BODY_BYTES / 1024 / 1024
        ));
    }
    String::from_utf8(message.body.clone()).map_err(|_| "body 不是合法 UTF-8".to_string())
}

/// 加工后批次统一从端口 0 下发。
pub fn seq_result(frames_in: usize, batch: &mut SeqBatch) -> NodeResult {
    NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, std::mem::take(batch))],
        frames_in,
        frames_out: frames_in,
        dropped: 0,
    }
}

/// 由值列表构造序列帧：克隆报文 + 注入 seq.index/count；构造前先校验帧数与总字节上限。
pub fn frames_from_texts(
    texts: Vec<String>,
    message: &HookMessage,
    base_vars: BTreeMap<String, String>,
) -> Result<SeqBatch, String> {
    let total = texts.len();
    if total > MAX_SEQ_ITEMS {
        return Err(format!("序列帧数超过上限 {MAX_SEQ_ITEMS}"));
    }
    if texts.iter().map(String::len).sum::<usize>() > MAX_SEQ_TOTAL_BYTES {
        return Err(format!(
            "序列总字节超过上限 {} MiB",
            MAX_SEQ_TOTAL_BYTES / 1024 / 1024
        ));
    }
    let items = texts
        .into_iter()
        .enumerate()
        .map(|(index, text)| {
            let mut vars = base_vars.clone();
            vars.insert("seq.index".to_string(), index.to_string());
            vars.insert("seq.count".to_string(), total.to_string());
            let mut frame = message.clone();
            frame.body = text.into_bytes();
            SeqItem {
                message: frame,
                vars,
            }
        })
        .collect();
    Ok(SeqBatch { items })
}

/// 帧变量快照（含 ctx 快照 + 帧自身变量覆盖）。
pub fn frame_vars_snapshot(
    ctx: &super::context::ExecContext,
    frame_vars: Option<&BTreeMap<String, String>>,
) -> BTreeMap<String, String> {
    match frame_vars {
        Some(vars) => vars.clone(),
        None => ctx
            .vars()
            .iter()
            .map(|(key, value)| (key.clone(), value.clone()))
            .collect(),
    }
}

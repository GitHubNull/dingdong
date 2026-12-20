//! csv 解析节点：parse（CSV→JSON）/ stringify（JSON→CSV），many 逐行展开为序列。

use serde_json::{Map, Value};

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch};
use super::model::{param_bool, param_str, Node};
use super::nodes_parse::{self, frame_vars_snapshot};
use super::ports::HookMessage;

const MAX_ROWS: usize = 10_000;
const MAX_MANY_ROWS: usize = 1_000;

fn delimiter(node: &Node) -> Result<u8, String> {
    match param_str(&node.params, "delimiter").as_str() {
        "" | "," => Ok(b','),
        ";" => Ok(b';'),
        "\\t" | "\t" => Ok(b'\t'),
        other => Err(format!("未知分隔符: {other}")),
    }
}

fn trim_option(node: &Node) -> csv::Trim {
    if param_bool(&node.params, "trim") {
        csv::Trim::All
    } else {
        csv::Trim::None
    }
}

fn parse_rows(node: &Node, text: &str) -> Result<Vec<Value>, String> {
    let has_header = param_bool(&node.params, "hasHeader");
    let mut reader = csv::ReaderBuilder::new()
        .delimiter(delimiter(node)?)
        .has_headers(has_header)
        .trim(trim_option(node))
        .from_reader(text.as_bytes());
    let mut rows = Vec::new();
    if has_header {
        let headers = reader
            .headers()
            .map_err(|error| format!("CSV 解析失败: {error}"))?
            .clone();
        for record in reader.records() {
            if rows.len() >= MAX_ROWS {
                return Err(format!("CSV 行数超过上限 {MAX_ROWS}"));
            }
            let record = record.map_err(|error| format!("CSV 解析失败: {error}"))?;
            let mut object = Map::new();
            for (index, field) in record.iter().enumerate() {
                let key = headers
                    .get(index)
                    .map(str::to_string)
                    .unwrap_or_else(|| format!("col{index}"));
                object.insert(key, Value::String(field.to_string()));
            }
            rows.push(Value::Object(object));
        }
    } else {
        for record in reader.records() {
            if rows.len() >= MAX_ROWS {
                return Err(format!("CSV 行数超过上限 {MAX_ROWS}"));
            }
            let record = record.map_err(|error| format!("CSV 解析失败: {error}"))?;
            rows.push(Value::Array(
                record
                    .iter()
                    .map(|field| Value::String(field.to_string()))
                    .collect(),
            ));
        }
    }
    Ok(rows)
}

fn stringify_rows(node: &Node, rows: &[Value]) -> Result<String, String> {
    let delimiter = delimiter(node)?;
    let mut writer = csv::WriterBuilder::new()
        .delimiter(delimiter)
        .from_writer(Vec::new());
    let has_header = param_bool(&node.params, "hasHeader");
    if has_header {
        // 表头取字典序键并集。
        let mut keys: Vec<String> = rows
            .iter()
            .filter_map(Value::as_object)
            .flat_map(|object| object.keys().cloned())
            .collect();
        keys.sort();
        keys.dedup();
        writer
            .write_record(&keys)
            .map_err(|error| format!("CSV 写入失败: {error}"))?;
        for row in rows {
            let object = row
                .as_object()
                .ok_or_else(|| "stringify hasHeader 需要对象数组".to_string())?;
            writer
                .write_record(keys.iter().map(|key| {
                    object
                        .get(key)
                        .map(|value| match value {
                            Value::String(text) => text.clone(),
                            other => other.to_string(),
                        })
                        .unwrap_or_default()
                }))
                .map_err(|error| format!("CSV 写入失败: {error}"))?;
        }
    } else {
        for row in rows {
            let array = row
                .as_array()
                .ok_or_else(|| "stringify 需要数组的数组".to_string())?;
            writer
                .write_record(array.iter().map(|value| match value {
                    Value::String(text) => text.clone(),
                    other => other.to_string(),
                }))
                .map_err(|error| format!("CSV 写入失败: {error}"))?;
        }
    }
    let bytes = writer
        .into_inner()
        .map_err(|error| format!("CSV 写入失败: {error}"))?;
    String::from_utf8(bytes).map_err(|_| "CSV 结果不是合法 UTF-8".to_string())
}

enum CsvOutcome {
    Written(bool),
    Frames(SeqBatch),
}

fn process_csv(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    frame_vars: Option<&std::collections::BTreeMap<String, String>>,
) -> Result<CsvOutcome, String> {
    let text = nodes_parse::body_text(message)?;
    let action = param_str(&node.params, "action");
    match action.as_str() {
        "" | "parse" => {
            let rows = parse_rows(node, &text)?;
            if param_bool(&node.params, "many") {
                if rows.len() > MAX_MANY_ROWS {
                    return Err(format!("many 行数超过上限 {MAX_MANY_ROWS}"));
                }
                let texts = rows
                    .iter()
                    .map(serde_json::to_string)
                    .collect::<Result<Vec<_>, _>>()
                    .map_err(|error| format!("序列化失败: {error}"))?;
                let vars = frame_vars_snapshot(ctx, frame_vars);
                return Ok(CsvOutcome::Frames(nodes_parse::frames_from_texts(
                    texts, message, vars,
                )?));
            }
            message.body = serde_json::to_string(&rows)
                .map_err(|error| format!("序列化失败: {error}"))?
                .into_bytes();
            Ok(CsvOutcome::Written(true))
        }
        "stringify" => {
            let value: Value = serde_json::from_str(&text)
                .map_err(|error| format!("body 不是合法 JSON: {error}"))?;
            let rows = value
                .as_array()
                .ok_or_else(|| "stringify 需要 JSON 数组".to_string())?;
            message.body = stringify_rows(node, rows)?.into_bytes();
            Ok(CsvOutcome::Written(true))
        }
        other => Err(format!("未知 csv 动作: {other}")),
    }
}

pub fn csv_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    match process_csv(node, message, ctx, None)? {
        CsvOutcome::Written(changed) => Ok(NodeResult::main(changed)),
        CsvOutcome::Frames(frames) => {
            let frames_out = frames.frames();
            Ok(NodeResult {
                changed: false,
                main_ports: Vec::new(),
                seq_ports: vec![(0, frames)],
                frames_in: 1,
                frames_out,
                dropped: 0,
            })
        }
    }
}

pub fn csv_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    let items = std::mem::take(&mut batch.items);
    let mut out = Vec::new();
    for mut item in items {
        match process_csv(node, &mut item.message, ctx, Some(&item.vars))? {
            CsvOutcome::Written(_) => out.push(item),
            CsvOutcome::Frames(frames) => out.extend(frames.items),
        }
    }
    let frames_out = out.len();
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, SeqBatch { items: out })],
        frames_in,
        frames_out,
        dropped: 0,
    })
}

#[cfg(test)]
#[path = "parse_csv_tests.rs"]
mod tests;

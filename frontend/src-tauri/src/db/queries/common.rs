use std::collections::HashMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use rusqlite::Row;

/// 重放流量只进流量日志，主列表/统计/站点地图查询统一排除。
pub const REPLAY_EXCLUSION: &str = "source != 'replay'";

pub fn headers_from_json(value: Option<String>) -> HashMap<String, String> {
    value
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

pub fn encode_body(bytes: Vec<u8>) -> String {
    STANDARD.encode(bytes)
}

pub fn get_string(row: &Row<'_>, index: usize) -> String {
    row.get::<_, Option<String>>(index)
        .ok()
        .flatten()
        .unwrap_or_default()
}

pub fn get_opt_string(row: &Row<'_>, index: usize) -> Option<String> {
    row.get::<_, Option<String>>(index).ok().flatten()
}

pub fn get_i64(row: &Row<'_>, index: usize) -> i64 {
    row.get::<_, Option<i64>>(index)
        .ok()
        .flatten()
        .unwrap_or_default()
}

pub fn get_bool(row: &Row<'_>, index: usize) -> bool {
    get_i64(row, index) != 0
}

pub fn get_blob(row: &Row<'_>, index: usize) -> Vec<u8> {
    row.get::<_, Option<Vec<u8>>>(index)
        .ok()
        .flatten()
        .unwrap_or_default()
}

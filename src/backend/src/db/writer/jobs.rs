//! 写入任务队列的任务枚举与插入结构：与 writer.rs 调度循环分离，防止文件超出行数门禁。

use std::collections::HashMap;
use std::path::PathBuf;

use tokio::sync::oneshot;

use super::ws_writer::{WsFrameInsert, WsSessionInsert};

type Reply<T> = oneshot::Sender<Result<T, String>>;

#[derive(Debug, Clone)]
pub struct RequestInsert {
    pub project_id: i64,
    pub method: String,
    pub url: String,
    pub host: String,
    pub path: String,
    pub query: Option<String>,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
    pub content_type: Option<String>,
    pub timestamp: String,
    pub port: i64,
    pub listen_port: Option<i64>,
    pub ip_address: Option<String>,
    pub is_tls: bool,
    pub has_params: bool,
    pub has_body_params: bool,
    pub is_modified: bool,
    pub file_extension: Option<String>,
    pub user_agent: Option<String>,
    pub referrer: Option<String>,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub page_title: Option<String>,
    pub note: Option<String>,
    pub color: Option<String>,
    pub source: String,
    pub logger_captured: bool,
}

#[derive(Debug)]
pub struct ResponseInsert {
    pub request_id: i64,
    pub status_code: i64,
    pub status: String,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
    pub content_type: Option<String>,
    pub size: i64,
    pub duration: i64,
    pub timestamp: String,
    pub promote_logger: bool,
}

#[derive(Debug)]
pub struct ReplayRecordInsert {
    pub project_id: i64,
    pub original_request_id: i64,
    pub method: String,
    pub url: String,
    pub host: String,
    pub path: String,
    pub query: Option<String>,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
    pub replay_count: i64,
    pub concurrency: i64,
    pub delay: i64,
    pub timeout: i64,
    pub executed_at: String,
    pub duration: i64,
    pub status_code: i64,
    pub response_size: i64,
    pub response_body: Vec<u8>,
    pub success: bool,
    pub error_message: Option<String>,
}

#[allow(dead_code)]
pub enum WriteJob {
    InsertRequest {
        data: Box<RequestInsert>,
        reply: Reply<(i64, i64)>,
    },
    InsertWsSession {
        data: Box<WsSessionInsert>,
        reply: Reply<i64>,
    },
    InsertWsFrame {
        data: Box<WsFrameInsert>,
        reply: Reply<i64>,
    },
    CloseWsSession {
        id: i64,
        close_code: Option<u16>,
        close_reason: Option<String>,
        error: bool,
        reply: Reply<()>,
    },
    UpgradeWsSessionClose {
        id: i64,
        close_code: u16,
        close_reason: Option<String>,
        reply: Reply<()>,
    },
    UpdateWsFrame {
        id: i64,
        payload: Option<Vec<u8>>,
        set_intercepted: bool,
        set_modified: bool,
        set_dropped: bool,
        truncated: Option<bool>,
        reply: Reply<()>,
    },
    DeleteWsSessions {
        ids: Vec<i64>,
        reply: Reply<i64>,
    },
    ClearWebsocket {
        reply: Reply<()>,
    },
    InsertResponse {
        data: Box<ResponseInsert>,
        reply: Reply<i64>,
    },
    InsertReplay {
        data: Box<ReplayRecordInsert>,
        reply: Reply<(i64, i64)>,
    },
    DeleteRequest {
        id: i64,
        reply: Reply<()>,
    },
    DeleteRequests {
        ids: Vec<i64>,
        reply: Reply<i64>,
    },
    Clear {
        reply: Reply<()>,
    },
    UpdateMetadata {
        id: i64,
        note: Option<String>,
        color: Option<String>,
        reply: Reply<()>,
    },
    RemoveTrafficEntries {
        ids: Vec<i64>,
        reply: Reply<i64>,
    },
    ClearTraffic {
        reply: Reply<i64>,
    },
    InsertLogs {
        logs: Vec<crate::db::log_writer::LogInsert>,
        db_limit: i64,
    },
    ClearLogs {
        reply: Reply<()>,
    },
    Switch {
        path: PathBuf,
        reply: Reply<()>,
    },
    AuthzSaveTarget {
        data: Box<crate::authz::model::AuthzTarget>,
        reply: Reply<i64>,
    },
    AuthzDeleteTarget {
        id: i64,
        reply: Reply<()>,
    },
    AuthzSaveRule {
        rule: Box<crate::authz::rule_model::JudgmentRule>,
        reply: Reply<i64>,
    },
    AuthzDeleteRule {
        id: i64,
        reply: Reply<()>,
    },
    AuthzSaveConfig {
        config: Box<crate::authz::config::AuthzConfig>,
        reply: Reply<()>,
    },
    AuthzSaveScopeEntry {
        entry: Box<crate::authz::scope::AuthzScopeEntry>,
        reply: Reply<i64>,
    },
    AuthzDeleteScopeEntry {
        id: i64,
        reply: Reply<()>,
    },
    AuthzSaveDedupConfig {
        config: Box<crate::authz::dedup::DedupConfig>,
        reply: Reply<i64>,
    },
    AuthzDeleteDedupConfig {
        id: i64,
        reply: Reply<()>,
    },
    AuthzClearDedupConfigs {
        reply: Reply<()>,
    },
    AuthzSaveApiRule {
        rule: Box<crate::authz::api_rule::ApiRule>,
        reply: Reply<i64>,
    },
    AuthzDeleteApiRule {
        id: i64,
        reply: Reply<()>,
    },
    AuthzClearApiRules {
        reply: Reply<()>,
    },
    AuthzUpdateTargetApi {
        id: i64,
        api: String,
        reply: Reply<()>,
    },
    AuthzSaveTestInfo {
        info: Box<crate::authz::config::AuthzTestInfo>,
        reply: Reply<()>,
    },
    AuthzDeleteTestInfo {
        reply: Reply<()>,
    },
    AuthzCreateRun {
        run: Box<crate::authz::model::AuthzRun>,
        reply: Reply<i64>,
    },
    AuthzUpdateRun {
        id: i64,
        status: String,
        completed: i64,
        escalated: i64,
        finished_at: Option<String>,
        reply: Reply<()>,
    },
    AuthzDeleteRun {
        id: i64,
        reply: Reply<()>,
    },
    AuthzClearRuns {
        reply: Reply<()>,
    },
    AuthzInsertResult {
        result: Box<crate::authz::model::AuthzResult>,
        reply: Reply<i64>,
    },
}

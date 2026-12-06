//! 权限测试域 DDL：与 schema.rs 分离以满足行数门禁；内容由 SCHEMA_SQL 拼接引用。

/// authz 十表 + 索引（schema v2 组成部分）。
pub const AUTHZ_SCHEMA_SQL: &str = r#"
CREATE TABLE IF NOT EXISTS authz_targets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL DEFAULT 1,
    name TEXT NOT NULL DEFAULT '',
    method TEXT NOT NULL,
    url TEXT NOT NULL,
    headers TEXT,
    body BLOB,
    content_type TEXT,
    baseline_status INTEGER,
    baseline_headers TEXT,
    baseline_body BLOB,
    api TEXT NOT NULL DEFAULT '',
    dedup_key TEXT NOT NULL DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS authz_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL DEFAULT 1,
    name TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT 1,
    active BOOLEAN NOT NULL DEFAULT 0,
    persistent BOOLEAN NOT NULL DEFAULT 0,
    success_color TEXT,
    success_note TEXT,
    failure_color TEXT,
    failure_note TEXT,
    remark TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS authz_rule_conditions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_id INTEGER NOT NULL,
    target TEXT NOT NULL,
    method TEXT NOT NULL,
    expression TEXT NOT NULL DEFAULT '',
    negate BOOLEAN NOT NULL DEFAULT 0,
    operator TEXT NOT NULL DEFAULT 'and',
    enabled BOOLEAN NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (rule_id) REFERENCES authz_rules(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS authz_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    threshold REAL NOT NULL DEFAULT 0.7,
    realtime_mode BOOLEAN NOT NULL DEFAULT 1,
    request_timeout_secs INTEGER NOT NULL DEFAULT 30,
    max_concurrent INTEGER NOT NULL DEFAULT 1,
    retry_count INTEGER NOT NULL DEFAULT 0,
    retry_delay_ms INTEGER NOT NULL DEFAULT 1000,
    replay_delay_ms INTEGER NOT NULL DEFAULT 0,
    auto_test_enabled BOOLEAN NOT NULL DEFAULT 0,
    use_target_scope BOOLEAN NOT NULL DEFAULT 0,
    default_rule_seeded BOOLEAN NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS authz_scope_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL DEFAULT 1,
    name TEXT NOT NULL DEFAULT '',
    url_pattern TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT 1,
    description TEXT NOT NULL DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS authz_dedup_configs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL DEFAULT 1,
    strategy TEXT NOT NULL DEFAULT 'PATH',
    expression TEXT NOT NULL DEFAULT '',
    keep_policy TEXT NOT NULL DEFAULT 'FIRST',
    priority INTEGER NOT NULL DEFAULT 10,
    enabled BOOLEAN NOT NULL DEFAULT 1,
    storage TEXT NOT NULL DEFAULT 'project',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS api_extraction_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL DEFAULT 1,
    name TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT 'URL_PATH',
    method TEXT NOT NULL DEFAULT 'REGEX',
    expression TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT 1,
    priority INTEGER NOT NULL DEFAULT 1,
    remark TEXT NOT NULL DEFAULT '',
    global BOOLEAN NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS authz_test_info (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    project_id INTEGER NOT NULL DEFAULT 1,
    target_name TEXT NOT NULL DEFAULT '',
    target_entry TEXT NOT NULL DEFAULT '',
    time_range TEXT NOT NULL DEFAULT '',
    tester TEXT NOT NULL DEFAULT '',
    report_title TEXT NOT NULL DEFAULT '',
    use_default_title BOOLEAN NOT NULL DEFAULT 1,
    report_subtitle TEXT NOT NULL DEFAULT '',
    screenshots TEXT NOT NULL DEFAULT '[]',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS authz_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL DEFAULT 1,
    target_id INTEGER NOT NULL,
    mode TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'running',
    params TEXT,
    total_count INTEGER NOT NULL DEFAULT 0,
    completed_count INTEGER NOT NULL DEFAULT 0,
    escalated_count INTEGER NOT NULL DEFAULT 0,
    started_at DATETIME,
    finished_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (target_id) REFERENCES authz_targets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS authz_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER NOT NULL,
    seq INTEGER NOT NULL DEFAULT 0,
    session_id TEXT,
    session_name TEXT NOT NULL DEFAULT '',
    is_anonymous BOOLEAN NOT NULL DEFAULT 0,
    is_baseline BOOLEAN NOT NULL DEFAULT 0,
    payload_value TEXT,
    status_code INTEGER DEFAULT 0,
    response_len INTEGER DEFAULT 0,
    duration_ms INTEGER DEFAULT 0,
    judgment TEXT NOT NULL DEFAULT 'pending',
    similarity REAL,
    matched_rule TEXT,
    note TEXT,
    color TEXT,
    error TEXT,
    request_headers TEXT,
    request_body BLOB,
    response_headers TEXT,
    response_body BLOB,
    body_truncated BOOLEAN NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (run_id) REFERENCES authz_runs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_authz_targets_project ON authz_targets(project_id);
CREATE INDEX IF NOT EXISTS idx_authz_rules_project ON authz_rules(project_id);
CREATE INDEX IF NOT EXISTS idx_authz_rule_conditions_rule ON authz_rule_conditions(rule_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_authz_runs_project ON authz_runs(project_id, id);
CREATE INDEX IF NOT EXISTS idx_authz_results_run ON authz_results(run_id, seq);
CREATE INDEX IF NOT EXISTS idx_authz_results_judgment ON authz_results(run_id, judgment);
CREATE INDEX IF NOT EXISTS idx_authz_scope_project ON authz_scope_entries(project_id);
CREATE INDEX IF NOT EXISTS idx_authz_dedup_project ON authz_dedup_configs(project_id);
CREATE INDEX IF NOT EXISTS idx_api_rules_project ON api_extraction_rules(project_id);
"#;

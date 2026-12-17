use rusqlite::Connection;

pub const SCHEMA_VERSION: i32 = 3;

const SCHEMA_CORE_SQL: &str = r#"
CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    file_path TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    start_time DATETIME NOT NULL,
    end_time DATETIME,
    active BOOLEAN DEFAULT TRUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    method TEXT NOT NULL,
    url TEXT NOT NULL,
    host TEXT NOT NULL,
    path TEXT NOT NULL,
    query TEXT,
    headers TEXT,
    body BLOB,
    content_type TEXT,
    timestamp DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    sequence_number INTEGER,
    note TEXT DEFAULT NULL,
    color VARCHAR(20) DEFAULT NULL,
    display_index INTEGER DEFAULT NULL,
    port INTEGER DEFAULT 80,
    ip_address TEXT DEFAULT NULL,
    is_tls BOOLEAN DEFAULT 0,
    has_params BOOLEAN DEFAULT 0,
    has_body_params BOOLEAN DEFAULT NULL,
    listen_port INTEGER DEFAULT NULL,
    is_modified BOOLEAN DEFAULT 0,
    file_extension TEXT DEFAULT NULL,
    page_title TEXT DEFAULT NULL,
    user_agent TEXT DEFAULT NULL,
    referrer TEXT DEFAULT NULL,
    start_time DATETIME DEFAULT NULL,
    end_time DATETIME DEFAULT NULL,
    data_sequence INTEGER DEFAULT NULL,
    status_code INTEGER DEFAULT NULL,
    date_time DATETIME DEFAULT NULL,
    response_length INTEGER DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'proxy',
    logger_captured BOOLEAN NOT NULL DEFAULT 0,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER NOT NULL,
    status_code INTEGER NOT NULL,
    status TEXT NOT NULL,
    headers TEXT,
    body BLOB,
    content_type TEXT,
    size INTEGER DEFAULT 0,
    duration INTEGER DEFAULT 0,
    timestamp DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS replay_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    seq INTEGER,
    project_id INTEGER NOT NULL,
    original_request_id INTEGER NOT NULL,
    method TEXT NOT NULL,
    url TEXT NOT NULL,
    host TEXT NOT NULL,
    path TEXT NOT NULL,
    query TEXT,
    headers TEXT,
    body BLOB,
    replay_count INTEGER DEFAULT 1,
    concurrency INTEGER DEFAULT 1,
    delay INTEGER DEFAULT 0,
    timeout INTEGER DEFAULT 30,
    executed_at DATETIME NOT NULL,
    duration INTEGER DEFAULT 0,
    status_code INTEGER DEFAULT 0,
    response_size INTEGER DEFAULT 0,
    response_body BLOB,
    success BOOLEAN DEFAULT FALSE,
    error_message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (original_request_id) REFERENCES requests(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS replay_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    mode TEXT DEFAULT 'sequential',
    interval INTEGER DEFAULT 100,
    failure_strategy TEXT DEFAULT 'continue',
    random_order BOOLEAN DEFAULT FALSE,
    status TEXT DEFAULT 'pending',
    total_count INTEGER DEFAULT 0,
    completed_count INTEGER DEFAULT 0,
    success_count INTEGER DEFAULT 0,
    failure_count INTEGER DEFAULT 0,
    start_time DATETIME,
    end_time DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_requests_project_id ON requests(project_id);
CREATE INDEX IF NOT EXISTS idx_requests_timestamp ON requests(timestamp);
CREATE INDEX IF NOT EXISTS idx_requests_method ON requests(method);
CREATE INDEX IF NOT EXISTS idx_requests_host ON requests(host);
CREATE INDEX IF NOT EXISTS idx_requests_path ON requests(path);
CREATE INDEX IF NOT EXISTS idx_requests_sequence_number ON requests(sequence_number);
CREATE INDEX IF NOT EXISTS idx_requests_color ON requests(color) WHERE color IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_requests_display_index ON requests(display_index);
CREATE INDEX IF NOT EXISTS idx_requests_port ON requests(port);
CREATE INDEX IF NOT EXISTS idx_requests_is_tls ON requests(is_tls);
CREATE INDEX IF NOT EXISTS idx_requests_has_params ON requests(has_params);
CREATE INDEX IF NOT EXISTS idx_requests_file_extension ON requests(file_extension) WHERE file_extension IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_requests_start_time ON requests(start_time) WHERE start_time IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_requests_status_code ON requests(status_code);
CREATE INDEX IF NOT EXISTS idx_requests_date_time ON requests(date_time);
CREATE INDEX IF NOT EXISTS idx_requests_response_length ON requests(response_length);
CREATE INDEX IF NOT EXISTS idx_requests_data_sequence ON requests(data_sequence);
CREATE INDEX IF NOT EXISTS idx_requests_logger_captured ON requests(logger_captured, id) WHERE logger_captured = 1;
CREATE INDEX IF NOT EXISTS idx_responses_request_id ON responses(request_id);
CREATE INDEX IF NOT EXISTS idx_responses_status_code ON responses(status_code);
CREATE INDEX IF NOT EXISTS idx_responses_timestamp ON responses(timestamp);
CREATE INDEX IF NOT EXISTS idx_sessions_project_id ON sessions(project_id);
CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(active);
CREATE INDEX IF NOT EXISTS idx_replay_records_project_id ON replay_records(project_id);
CREATE INDEX IF NOT EXISTS idx_replay_records_original_request_id ON replay_records(original_request_id);
CREATE INDEX IF NOT EXISTS idx_replay_records_executed_at ON replay_records(executed_at);
CREATE INDEX IF NOT EXISTS idx_replay_records_success ON replay_records(success);
CREATE INDEX IF NOT EXISTS idx_replay_sessions_project_id ON replay_sessions(project_id);
CREATE INDEX IF NOT EXISTS idx_replay_sessions_status ON replay_sessions(status);
CREATE INDEX IF NOT EXISTS idx_replay_sessions_created_at ON replay_sessions(created_at);

CREATE TABLE IF NOT EXISTS app_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts_ms INTEGER NOT NULL,
    level TEXT NOT NULL,
    target TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_app_logs_id ON app_logs(id);
CREATE INDEX IF NOT EXISTS idx_app_logs_ts_ms ON app_logs(ts_ms);
CREATE INDEX IF NOT EXISTS idx_app_logs_level ON app_logs(level);

CREATE TABLE IF NOT EXISTS websocket_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER,
    project_id INTEGER NOT NULL DEFAULT 1,
    url TEXT NOT NULL,
    host TEXT NOT NULL,
    path TEXT NOT NULL,
    is_tls BOOLEAN DEFAULT 0,
    client_addr TEXT,
    listen_port INTEGER,
    status TEXT DEFAULT 'open',
    close_code INTEGER,
    close_reason TEXT,
    frame_count_c2s INTEGER DEFAULT 0,
    frame_count_s2c INTEGER DEFAULT 0,
    byte_count_c2s INTEGER DEFAULT 0,
    byte_count_s2c INTEGER DEFAULT 0,
    started_at DATETIME NOT NULL,
    ended_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS websocket_frames (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    direction TEXT NOT NULL,
    frame_type TEXT NOT NULL,
    payload BLOB,
    size INTEGER NOT NULL,
    is_intercepted BOOLEAN DEFAULT 0,
    is_modified BOOLEAN DEFAULT 0,
    is_dropped BOOLEAN DEFAULT 0,
    truncated BOOLEAN DEFAULT 0,
    timestamp DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session_id) REFERENCES websocket_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ws_sessions_started_at ON websocket_sessions(started_at);
CREATE INDEX IF NOT EXISTS idx_ws_sessions_host ON websocket_sessions(host);
CREATE INDEX IF NOT EXISTS idx_ws_sessions_status ON websocket_sessions(status);
CREATE INDEX IF NOT EXISTS idx_ws_sessions_request_id ON websocket_sessions(request_id);
CREATE INDEX IF NOT EXISTS idx_ws_frames_session ON websocket_frames(session_id, id);
CREATE INDEX IF NOT EXISTS idx_ws_frames_timestamp ON websocket_frames(timestamp);

"#;

pub fn initialize(conn: &Connection) -> Result<(), String> {
    let current: i32 = conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(|error| format!("failed to read schema version: {error}"))?;
    if current > SCHEMA_VERSION {
        return Err(format!(
            "工程数据库结构版本 {current} 高于当前应用支持的 {SCHEMA_VERSION}，请升级叮咚"
        ));
    }
    // 完整 DDL = 核心 + 权限测试域（schema_authz.rs，行数门禁拆分）
    let schema_sql = format!(
        "{SCHEMA_CORE_SQL}{}",
        crate::db::schema_authz::AUTHZ_SCHEMA_SQL
    );
    conn.execute_batch(&schema_sql)
        .map_err(|error| format!("failed to initialize schema: {error}"))?;
    migrate_replay_seq(conn)?;
    seed_default_project(conn)?;
    seed_authz_config(conn)?;
    seed_authz_default_rule(conn)?;
    conn.pragma_update(None, "user_version", SCHEMA_VERSION)
        .map_err(|error| format!("failed to update schema version: {error}"))?;
    Ok(())
}

/// replay_records.seq：持久发送序号（删除留空缺不重排）；历史库补列并回填 seq = id
fn migrate_replay_seq(conn: &Connection) -> Result<(), String> {
    let mut statement = conn
        .prepare("PRAGMA table_info(replay_records)")
        .map_err(|error| format!("failed to inspect replay_records schema: {error}"))?;
    let columns: Vec<String> = statement
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|error| format!("failed to read replay_records columns: {error}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;
    if !columns.iter().any(|name| name == "seq") {
        conn.execute_batch("ALTER TABLE replay_records ADD COLUMN seq INTEGER")
            .map_err(|error| format!("failed to add replay seq column: {error}"))?;
    }
    conn.execute("UPDATE replay_records SET seq = id WHERE seq IS NULL", [])
        .map_err(|error| format!("failed to backfill replay seq: {error}"))?;
    Ok(())
}

fn seed_default_project(conn: &Connection) -> Result<(), String> {
    conn.execute(
        "INSERT OR IGNORE INTO projects (id, name, description) VALUES (1, 'Default Project', '')",
        [],
    )
    .map_err(|error| format!("failed to seed default project: {error}"))?;
    Ok(())
}

fn seed_authz_config(conn: &Connection) -> Result<(), String> {
    conn.execute(
        "INSERT OR IGNORE INTO authz_config (id, threshold) VALUES (1, 0.7)",
        [],
    )
    .map_err(|error| format!("failed to seed authz config: {error}"))?;
    Ok(())
}

/// 内置默认相似度规则组（SIMILARITY > 0.90，对标 repeaterManger 默认兜底规则组）：
/// 仅首次播种一次（default_rule_seeded 标记），用户可查看/修改/禁用/删除。
fn seed_authz_default_rule(conn: &Connection) -> Result<(), String> {
    let seeded: bool = conn
        .query_row(
            "SELECT default_rule_seeded FROM authz_config WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .map_err(|error| format!("failed to read authz seed flag: {error}"))?;
    if seeded {
        return Ok(());
    }
    conn.execute(
        "INSERT INTO authz_rules (project_id, name, enabled, active, success_color, success_note, failure_color, failure_note, remark)
         VALUES (1, '默认相似度规则组', 1, 0, '#ff0000', '相似度超过90%，疑似越权', '#90ee90', '安全', '内置兜底规则组')",
        [],
    )
    .map_err(|error| format!("failed to seed authz default rule: {error}"))?;
    let rule_id = conn.last_insert_rowid();
    conn.execute(
        "INSERT INTO authz_rule_conditions
         (rule_id, target, method, expression, negate, operator, enabled, sort_order)
         VALUES (?1, 'similarity', 'greaterThan', '0.9', 0, 'and', 1, 0)",
        [rule_id],
    )
    .map_err(|error| format!("failed to seed authz default rule condition: {error}"))?;
    conn.execute(
        "UPDATE authz_config SET default_rule_seeded = 1 WHERE id = 1",
        [],
    )
    .map_err(|error| format!("failed to mark authz default rule seeded: {error}"))?;
    Ok(())
}

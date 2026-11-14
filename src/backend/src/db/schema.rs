use std::collections::HashSet;

use rusqlite::Connection;

#[path = "params_backfill.rs"]
mod params_backfill;

pub const SCHEMA_VERSION: i32 = 1;

const SCHEMA_SQL: &str = r#"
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

const REQUEST_ADDITIVE_COLUMNS: &[(&str, &str)] = &[
    ("sequence_number", "INTEGER"),
    ("note", "TEXT DEFAULT NULL"),
    ("color", "VARCHAR(20) DEFAULT NULL"),
    ("display_index", "INTEGER DEFAULT NULL"),
    ("port", "INTEGER DEFAULT 80"),
    ("ip_address", "TEXT DEFAULT NULL"),
    ("is_tls", "BOOLEAN DEFAULT 0"),
    ("has_params", "BOOLEAN DEFAULT 0"),
    ("has_body_params", "BOOLEAN DEFAULT NULL"),
    ("listen_port", "INTEGER DEFAULT NULL"),
    ("is_modified", "BOOLEAN DEFAULT 0"),
    ("file_extension", "TEXT DEFAULT NULL"),
    ("page_title", "TEXT DEFAULT NULL"),
    ("user_agent", "TEXT DEFAULT NULL"),
    ("referrer", "TEXT DEFAULT NULL"),
    ("start_time", "DATETIME DEFAULT NULL"),
    ("end_time", "DATETIME DEFAULT NULL"),
    ("data_sequence", "INTEGER DEFAULT NULL"),
    ("status_code", "INTEGER DEFAULT NULL"),
    ("date_time", "DATETIME DEFAULT NULL"),
    ("response_length", "INTEGER DEFAULT 0"),
    ("source", "TEXT NOT NULL DEFAULT 'proxy'"),
    ("logger_captured", "BOOLEAN NOT NULL DEFAULT 0"),
];

pub fn initialize(conn: &Connection) -> Result<(), String> {
    let current: i32 = conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(|error| format!("failed to read schema version: {error}"))?;
    if current > SCHEMA_VERSION {
        return Err(format!(
            "工程数据库结构版本 {current} 高于当前应用支持的 {SCHEMA_VERSION}，请升级叮咚"
        ));
    }
    conn.execute_batch(SCHEMA_SQL)
        .map_err(|error| format!("failed to initialize schema: {error}"))?;
    ensure_columns(conn)?;
    conn.execute_batch(
        "CREATE INDEX IF NOT EXISTS idx_requests_logger_captured
         ON requests(logger_captured, id) WHERE logger_captured = 1;",
    )
    .map_err(|error| format!("failed to create traffic index: {error}"))?;
    params_backfill::backfill(conn)?;
    backfill(conn)?;
    merge_legacy_sources(conn)?;
    seed_default_project(conn)?;
    conn.pragma_update(None, "user_version", SCHEMA_VERSION)
        .map_err(|error| format!("failed to update schema version: {error}"))?;
    Ok(())
}

fn ensure_columns(conn: &Connection) -> Result<(), String> {
    let mut statement = conn
        .prepare("PRAGMA table_info(requests)")
        .map_err(|error| error.to_string())?;
    let existing: HashSet<String> = statement
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|error| error.to_string())?
        .filter_map(Result::ok)
        .collect();

    for (name, definition) in REQUEST_ADDITIVE_COLUMNS {
        if existing.contains(*name) {
            continue;
        }
        let sql = format!("ALTER TABLE requests ADD COLUMN {name} {definition}");
        conn.execute(&sql, [])
            .map_err(|error| format!("failed to add requests.{name}: {error}"))?;
    }
    Ok(())
}

fn backfill(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        r#"
UPDATE requests
SET data_sequence = COALESCE(data_sequence, sequence_number, id)
WHERE data_sequence IS NULL;

UPDATE requests
SET date_time = COALESCE(date_time, timestamp)
WHERE date_time IS NULL;

UPDATE requests
SET status_code = COALESCE(
    (SELECT status_code FROM responses r WHERE r.request_id = requests.id ORDER BY r.id DESC LIMIT 1),
    status_code,
    0
)
WHERE status_code IS NULL OR status_code = 0;

UPDATE requests
SET response_length = COALESCE(
    (SELECT size FROM responses r WHERE r.request_id = requests.id ORDER BY r.id DESC LIMIT 1),
    response_length,
    0
)
WHERE response_length IS NULL OR response_length = 0;
"#,
    )
    .map_err(|error| format!("failed to backfill requests: {error}"))
}

fn merge_legacy_sources(conn: &Connection) -> Result<(), String> {
    let has_legacy: bool = conn
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM requests WHERE source = 'websocket')",
            [],
            |row| row.get(0),
        )
        .map_err(|error| format!("failed to check legacy sources: {error}"))?;
    if !has_legacy {
        return Ok(());
    }
    conn.execute(
        "UPDATE requests SET source = 'proxy' WHERE source = 'websocket'",
        [],
    )
    .map_err(|error| format!("failed to merge legacy sources: {error}"))?;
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

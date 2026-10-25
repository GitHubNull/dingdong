-- Replay functionality tables

-- Replay records table
CREATE TABLE IF NOT EXISTS replay_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    original_request_id INTEGER NOT NULL,
    method TEXT NOT NULL,
    url TEXT NOT NULL,
    host TEXT NOT NULL,
    path TEXT NOT NULL,
    query TEXT,
    headers TEXT, -- JSON string
    body BLOB,
    
    -- Replay configuration
    replay_count INTEGER DEFAULT 1,
    concurrency INTEGER DEFAULT 1,
    delay INTEGER DEFAULT 0, -- milliseconds
    timeout INTEGER DEFAULT 30, -- seconds
    
    -- Execution results
    executed_at DATETIME NOT NULL,
    duration INTEGER DEFAULT 0, -- milliseconds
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

-- Replay sessions table
CREATE TABLE IF NOT EXISTS replay_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    
    -- Configuration
    mode TEXT DEFAULT 'sequential', -- parallel, sequential, burst
    interval INTEGER DEFAULT 100, -- milliseconds
    failure_strategy TEXT DEFAULT 'continue', -- continue, stop, retry
    random_order BOOLEAN DEFAULT FALSE,
    
    -- Status
    status TEXT DEFAULT 'pending', -- pending, running, completed, failed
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

-- Indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_replay_records_project_id ON replay_records(project_id);
CREATE INDEX IF NOT EXISTS idx_replay_records_original_request_id ON replay_records(original_request_id);
CREATE INDEX IF NOT EXISTS idx_replay_records_executed_at ON replay_records(executed_at);
CREATE INDEX IF NOT EXISTS idx_replay_records_success ON replay_records(success);

CREATE INDEX IF NOT EXISTS idx_replay_sessions_project_id ON replay_sessions(project_id);
CREATE INDEX IF NOT EXISTS idx_replay_sessions_status ON replay_sessions(status);
CREATE INDEX IF NOT EXISTS idx_replay_sessions_created_at ON replay_sessions(created_at);

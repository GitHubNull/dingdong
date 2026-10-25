-- Add enhanced fields for comprehensive 18-field request list
-- Migration: 005_add_enhanced_request_fields.sql

-- Add display index field (auto-incrementing display sequence)
-- Use IF NOT EXISTS equivalent approach for SQLite idempotency
ALTER TABLE requests ADD COLUMN display_index INTEGER DEFAULT NULL;

-- Add networking fields
ALTER TABLE requests ADD COLUMN port INTEGER DEFAULT 80;
ALTER TABLE requests ADD COLUMN ip_address TEXT DEFAULT NULL;
ALTER TABLE requests ADD COLUMN is_tls BOOLEAN DEFAULT 0;

-- Add request analysis fields
ALTER TABLE requests ADD COLUMN has_params BOOLEAN DEFAULT 0;
ALTER TABLE requests ADD COLUMN is_modified BOOLEAN DEFAULT 0;
ALTER TABLE requests ADD COLUMN file_extension TEXT DEFAULT NULL;

-- Add header-extracted fields
ALTER TABLE requests ADD COLUMN page_title TEXT DEFAULT NULL;
ALTER TABLE requests ADD COLUMN user_agent TEXT DEFAULT NULL;
ALTER TABLE requests ADD COLUMN referrer TEXT DEFAULT NULL;

-- Add timing fields
ALTER TABLE requests ADD COLUMN start_time DATETIME DEFAULT NULL;
ALTER TABLE requests ADD COLUMN end_time DATETIME DEFAULT NULL;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_requests_display_index ON requests(display_index);
CREATE INDEX IF NOT EXISTS idx_requests_port ON requests(port);
CREATE INDEX IF NOT EXISTS idx_requests_is_tls ON requests(is_tls);
CREATE INDEX IF NOT EXISTS idx_requests_has_params ON requests(has_params);
CREATE INDEX IF NOT EXISTS idx_requests_file_extension ON requests(file_extension) WHERE file_extension IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_requests_start_time ON requests(start_time) WHERE start_time IS NOT NULL;

-- Initialize display_index for existing records (ascending order by id)
UPDATE requests 
SET display_index = (
    SELECT COUNT(*) 
    FROM requests r2 
    WHERE r2.id <= requests.id
) 
WHERE display_index IS NULL;

-- Extract port from URL for existing records
UPDATE requests 
SET port = CASE 
    WHEN url LIKE 'https://%' THEN 443
    WHEN url LIKE 'http://%' THEN 80
    ELSE 80
END
WHERE port = 80;

-- Set is_tls flag based on URL scheme
UPDATE requests 
SET is_tls = CASE 
    WHEN url LIKE 'https://%' THEN 1
    ELSE 0
END;

-- Detect if request has parameters
UPDATE requests 
SET has_params = CASE 
    WHEN query IS NOT NULL AND query != '' THEN 1
    WHEN url LIKE '%?%' THEN 1
    ELSE 0
END;

-- Extract file extension from path (simple SQLite version)
UPDATE requests 
SET file_extension = CASE 
    WHEN path LIKE '%.js' THEN 'js'
    WHEN path LIKE '%.css' THEN 'css'
    WHEN path LIKE '%.html' THEN 'html'
    WHEN path LIKE '%.json' THEN 'json'
    WHEN path LIKE '%.xml' THEN 'xml'
    WHEN path LIKE '%.png' THEN 'png'
    WHEN path LIKE '%.jpg' THEN 'jpg'
    WHEN path LIKE '%.gif' THEN 'gif'
    WHEN path LIKE '%.pdf' THEN 'pdf'
    WHEN path LIKE '%.txt' THEN 'txt'
    ELSE NULL
END
WHERE file_extension IS NULL;

-- Update updated_at timestamp
UPDATE requests SET updated_at = CURRENT_TIMESTAMP;

-- Add comment for documentation
PRAGMA table_info(requests);

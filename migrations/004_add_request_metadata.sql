-- Add note and color fields to requests table for user annotations
-- Migration: 004_add_request_metadata.sql

ALTER TABLE requests ADD COLUMN note TEXT DEFAULT NULL;
ALTER TABLE requests ADD COLUMN color VARCHAR(20) DEFAULT NULL;

-- Add index for faster queries on color field
CREATE INDEX IF NOT EXISTS idx_requests_color ON requests(color) WHERE color IS NOT NULL;

-- Update updated_at timestamp for any existing records
UPDATE requests SET updated_at = CURRENT_TIMESTAMP WHERE updated_at IS NULL;

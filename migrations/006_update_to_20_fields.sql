-- Update to 20-field request list structure
-- Migration: 006_update_to_20_fields.sql

-- Rename display_index to data_sequence for consistency with frontend
ALTER TABLE requests ADD COLUMN data_sequence INTEGER DEFAULT NULL;

-- Add missing fields for complete 20-field structure
ALTER TABLE requests ADD COLUMN status_code INTEGER DEFAULT NULL;
ALTER TABLE requests ADD COLUMN date_time DATETIME DEFAULT NULL;
ALTER TABLE requests ADD COLUMN response_length INTEGER DEFAULT 0;

-- Update date_time to match timestamp
UPDATE requests SET date_time = timestamp WHERE date_time IS NULL;

-- Add missing content_type field if not exists (should already exist)
-- ALTER TABLE requests ADD COLUMN content_type TEXT DEFAULT NULL;

-- Create indexes for the new fields
CREATE INDEX IF NOT EXISTS idx_requests_status_code ON requests(status_code);
CREATE INDEX IF NOT EXISTS idx_requests_date_time ON requests(date_time);
CREATE INDEX IF NOT EXISTS idx_requests_response_length ON requests(response_length);

-- Drop old display_index column after data migration
-- Note: SQLite doesn't support DROP COLUMN directly, so we keep both for now
-- The application will use data_sequence going forward

-- Update the updated_at timestamp
UPDATE requests SET updated_at = CURRENT_TIMESTAMP;

-- Comment for documentation
-- This migration aligns the backend model with the frontend 20-field configuration:
-- 1. dataSequence (data_sequence) - Request sequence number
-- 2. method - HTTP method
-- 3. host - Target host
-- 4. port - Target port
-- 5. url - Request URL/path
-- 6. statusCode (status_code) - Response status code
-- 7. dateTime (date_time) - Request timestamp
-- 8. responseLength (response_length) - Response body size
-- 9. contentType - Response content type
-- 10. hasParams (has_params) - Whether request has parameters
-- 11. isModified (is_modified) - Whether request was modified
-- 12. isTLS (is_tls) - Whether connection uses TLS
-- 13. fileExtension (file_extension) - File extension from URL
-- 14. userAgent (user_agent) - Client user agent
-- 15. ipAddress (ip_address) - Target IP address
-- 16. note - User notes
-- 17. startTime (start_time) - Request start time
-- 18. endTime (end_time) - Request end time
-- 19. pageTitle (page_title) - Response page title
-- 20. referrer - Request referrer

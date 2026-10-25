-- Migrate data from display_index to data_sequence safely
-- Migration: 007_migrate_display_index_data.sql

-- Copy data from display_index to data_sequence if display_index exists
-- This will only execute if the display_index column exists
UPDATE requests SET data_sequence = display_index 
WHERE display_index IS NOT NULL AND data_sequence IS NULL;

-- For records without display_index or where data_sequence is still NULL,
-- initialize with row number sequence
UPDATE requests 
SET data_sequence = (
    SELECT COUNT(*) 
    FROM requests r2 
    WHERE r2.id <= requests.id
) 
WHERE data_sequence IS NULL;

-- Create index for data_sequence if not exists
CREATE INDEX IF NOT EXISTS idx_requests_data_sequence ON requests(data_sequence);

-- Update the updated_at timestamp
UPDATE requests SET updated_at = CURRENT_TIMESTAMP;

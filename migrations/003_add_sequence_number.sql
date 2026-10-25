-- Add sequence_number field to requests table for global request numbering

-- Add sequence_number column to requests table
ALTER TABLE requests ADD COLUMN sequence_number INTEGER;

-- Create index for sequence_number
CREATE INDEX IF NOT EXISTS idx_requests_sequence_number ON requests(sequence_number);

-- Update existing requests with sequence numbers based on their creation order
UPDATE requests 
SET sequence_number = (
    SELECT COUNT(*) 
    FROM requests r2 
    WHERE r2.id <= requests.id
) 
WHERE sequence_number IS NULL;

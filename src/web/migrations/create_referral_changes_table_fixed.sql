-- Migration: Create referral_changes table for tracking edit history
-- This table will store every change made to referral eligibility, priority, and reasoning

CREATE TABLE referral_changes (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    referral_id BIGINT NOT NULL, -- Changed from UUID to BIGINT to match grading.id
    changed_by VARCHAR(255) NOT NULL, -- email or user identifier
    change_type VARCHAR(50) NOT NULL, -- 'edit', 'revert'
    field_name VARCHAR(100) NOT NULL, -- 'eligibility_grade', 'priority_grade', 'reasoning', 'description'
    old_value TEXT,
    new_value TEXT,
    change_reason TEXT, -- optional reason provided by the user
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add foreign key constraint
ALTER TABLE referral_changes 
ADD CONSTRAINT fk_referral_changes_referral_id 
FOREIGN KEY (referral_id) 
REFERENCES grading(id) 
ON DELETE CASCADE;

-- Create indexes for performance
CREATE INDEX idx_referral_changes_referral_id ON referral_changes(referral_id);
CREATE INDEX idx_referral_changes_created_at ON referral_changes(created_at);
CREATE INDEX idx_referral_changes_changed_by ON referral_changes(changed_by);

-- Add comments for documentation
COMMENT ON TABLE referral_changes IS 'Tracks all changes made to referral grading including edits and reverts';
COMMENT ON COLUMN referral_changes.referral_id IS 'References the grading table id';
COMMENT ON COLUMN referral_changes.changed_by IS 'Email or identifier of the user who made the change';
COMMENT ON COLUMN referral_changes.change_type IS 'Type of change: edit, revert';
COMMENT ON COLUMN referral_changes.field_name IS 'Which field was changed: eligibility_grade, priority_grade, reasoning, description';
COMMENT ON COLUMN referral_changes.old_value IS 'Previous value before the change';
COMMENT ON COLUMN referral_changes.new_value IS 'New value after the change';
COMMENT ON COLUMN referral_changes.change_reason IS 'Optional reason provided by the user for the change';

-- Create a view for easy querying of change history with referral details
CREATE VIEW referral_change_history AS
SELECT 
    rc.id,
    rc.referral_id,
    g.request_id,
    rc.changed_by,
    rc.change_type,
    rc.field_name,
    rc.old_value,
    rc.new_value,
    rc.change_reason,
    rc.created_at
FROM referral_changes rc
JOIN grading g ON rc.referral_id = g.id
ORDER BY rc.created_at DESC;

-- Grant appropriate permissions (adjust based on your security requirements)
-- GRANT SELECT, INSERT ON referral_changes TO authenticated;
-- GRANT SELECT ON referral_change_history TO authenticated;
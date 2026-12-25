-- V3__async_job_runs.sql
-- Job run tracking for async file upload processing

CREATE TABLE IF NOT EXISTS job_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_name VARCHAR(500) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    processed_rows BIGINT NOT NULL DEFAULT 0,
    error_message TEXT,
    started_at TIMESTAMP,
    completed_at TIMESTAMP
);

-- Index on status for faster status lookups
CREATE INDEX IF NOT EXISTS idx_job_runs_status ON job_runs(status);

-- Index on completed_at for chronological queries
CREATE INDEX IF NOT EXISTS idx_job_runs_completed_at ON job_runs(completed_at DESC);
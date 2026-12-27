-- V4__category_detection.sql
-- Async category detection: jobs, confirmation batches, and per-record detection state.

-- One row per async detection run triggered after an import.
CREATE TABLE IF NOT EXISTS category_detection_jobs (
    id BIGSERIAL PRIMARY KEY,
    import_batch_id BIGINT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',   -- PENDING, RUNNING, COMPLETED, FAILED
    phase VARCHAR(50),
    records_scanned INT NOT NULL DEFAULT 0,
    auto_categorized INT NOT NULL DEFAULT 0,
    needs_confirmation INT NOT NULL DEFAULT 0,
    categories_created INT NOT NULL DEFAULT 0,
    error_message TEXT,
    started_at TIMESTAMP,
    finished_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_detection_job_batch FOREIGN KEY (import_batch_id)
        REFERENCES import_batches(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_detection_job_batch ON category_detection_jobs(import_batch_id);
CREATE INDEX IF NOT EXISTS idx_detection_job_status ON category_detection_jobs(status);

-- A proposed grouping of bank transactions that the user should confirm
-- all belong to one category. Created when detection is not confident enough
-- to auto-assign.
CREATE TABLE IF NOT EXISTS category_confirmation_batches (
    id BIGSERIAL PRIMARY KEY,
    detection_job_id BIGINT NOT NULL,
    import_batch_id BIGINT NOT NULL,
    proposed_category VARCHAR(100) NOT NULL,
    confidence DOUBLE PRECISION NOT NULL DEFAULT 0,
    record_count INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',   -- PENDING, CONFIRMED, REJECTED
    sample_description TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP,
    resolved_by VARCHAR(255),
    CONSTRAINT fk_confirmation_job FOREIGN KEY (detection_job_id)
        REFERENCES category_detection_jobs(id) ON DELETE CASCADE,
    CONSTRAINT fk_confirmation_batch FOREIGN KEY (import_batch_id)
        REFERENCES import_batches(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_confirmation_status ON category_confirmation_batches(status);
CREATE INDEX IF NOT EXISTS idx_confirmation_batch ON category_confirmation_batches(import_batch_id);

-- Join table: which records belong to which confirmation batch.
CREATE TABLE IF NOT EXISTS category_confirmation_items (
    confirmation_batch_id BIGINT NOT NULL,
    bank_transaction_id BIGINT NOT NULL,
    PRIMARY KEY (confirmation_batch_id, bank_transaction_id),
    CONSTRAINT fk_confirmation_item_batch FOREIGN KEY (confirmation_batch_id)
        REFERENCES category_confirmation_batches(id) ON DELETE CASCADE,
    CONSTRAINT fk_confirmation_item_tx FOREIGN KEY (bank_transaction_id)
        REFERENCES bank_transactions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_confirmation_item_tx ON category_confirmation_items(bank_transaction_id);

-- Per-record detection state, so the UI can show progress.
ALTER TABLE bank_transactions ADD COLUMN IF NOT EXISTS detection_status VARCHAR(30) DEFAULT 'PENDING';
ALTER TABLE bank_transactions ADD COLUMN IF NOT EXISTS detection_confidence DOUBLE PRECISION;
ALTER TABLE bank_transactions ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP;
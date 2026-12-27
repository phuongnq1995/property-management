-- V2__bank_import_and_categories.sql
-- Tables for bank Excel import, auto-categorization, and category review.

-- Import batch: one row per uploaded Excel file.
CREATE TABLE IF NOT EXISTS import_batches (
    id BIGSERIAL PRIMARY KEY,
    file_name VARCHAR(500) NOT NULL,
    bank_name VARCHAR(255) NOT NULL,
    statement_start_date DATE,
    statement_end_date DATE,
    status VARCHAR(50) NOT NULL DEFAULT 'COMPLETED',   -- COMPLETED, FAILED, PARTIAL
    total_records INT NOT NULL DEFAULT 0,
    auto_tagged_records INT NOT NULL DEFAULT 0,
    manual_tagged_records INT NOT NULL DEFAULT 0,
    uncategorized_records INT NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

-- Categories (system-defined or user-created).
CREATE TABLE IF NOT EXISTS categories (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    type VARCHAR(20) NOT NULL DEFAULT 'EXPENSE',   -- INCOME, EXPENSE, TRANSFER
    system_defined BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

-- Seed common categories.
INSERT INTO categories (name, description, type, system_defined) VALUES
    ('Salary',            'Payroll / salary income',                    'INCOME',  TRUE),
    ('Rent Income',       'Rental payments received',                   'INCOME',  TRUE),
    ('Interest',          'Bank interest earned',                       'INCOME',  TRUE),
    ('Dividend',          'Investment dividends',                       'INCOME',  TRUE),
    ('Mortgage Payment',  'Monthly mortgage / home loan payment',       'EXPENSE', TRUE),
    ('Utilities',         'Electric, water, gas, internet',             'EXPENSE', TRUE),
    ('Insurance',         'Property / home insurance',                  'EXPENSE', TRUE),
    ('Maintenance',       'Repairs and maintenance',                    'EXPENSE', TRUE),
    ('Property Tax',      'Annual property tax',                        'EXPENSE', TRUE),
    ('HOA Fees',          'Homeowners association fees',                'EXPENSE', TRUE),
    ('Groceries',         'Food and household supplies',                'EXPENSE', TRUE),
    ('Transportation',    'Fuel, transit, ride-share',                  'EXPENSE', TRUE),
    ('Transfer',          'Internal transfers between accounts',        'TRANSFER',TRUE)
ON CONFLICT (name) DO NOTHING;

-- Auto-categorization rules.
CREATE TABLE IF NOT EXISTS category_rules (
    id BIGSERIAL PRIMARY KEY,
    pattern VARCHAR(500) NOT NULL,           -- keyword or regex
    regex BOOLEAN NOT NULL DEFAULT FALSE,
    case_insensitive BOOLEAN NOT NULL DEFAULT TRUE,
    category VARCHAR(100) NOT NULL,
    priority INT NOT NULL DEFAULT 100,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    hit_count INT NOT NULL DEFAULT 0,
    override_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP,
    CONSTRAINT fk_rule_category FOREIGN KEY (category) REFERENCES categories(name)
);

-- Raw bank transaction records imported from Excel.
CREATE TABLE IF NOT EXISTS bank_transactions (
    id BIGSERIAL PRIMARY KEY,
    import_batch_id BIGINT NOT NULL,
    transaction_date DATE NOT NULL,
    value_date DATE,
    description TEXT NOT NULL,
    reference VARCHAR(255),
    amount NUMERIC(19, 2) NOT NULL,          -- positive = credit, negative = debit
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    running_balance NUMERIC(19, 2),
    category VARCHAR(100),
    manual_category BOOLEAN NOT NULL DEFAULT FALSE,
    auto_tagged BOOLEAN NOT NULL DEFAULT FALSE,
    matched_rule VARCHAR(500),
    confidence DOUBLE PRECISION,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP,
    CONSTRAINT fk_bank_tx_batch FOREIGN KEY (import_batch_id) REFERENCES import_batches(id) ON DELETE CASCADE,
    CONSTRAINT fk_bank_tx_category FOREIGN KEY (category) REFERENCES categories(name)
);

-- Indexes for filtering / summing.
CREATE INDEX IF NOT EXISTS idx_bank_tx_category        ON bank_transactions(category);
CREATE INDEX IF NOT EXISTS idx_bank_tx_txn_date        ON bank_transactions(transaction_date);
CREATE INDEX IF NOT EXISTS idx_bank_tx_amount          ON bank_transactions(amount);
CREATE INDEX IF NOT EXISTS idx_bank_tx_import_batch    ON bank_transactions(import_batch_id);
CREATE INDEX IF NOT EXISTS idx_bank_tx_description     ON bank_transactions(description);

-- Rule pattern index (for fast lookups when auto-tagging).
CREATE INDEX IF NOT EXISTS idx_category_rules_pattern  ON category_rules(pattern);

-- Audit trail: every manual category change is logged here.
CREATE TABLE IF NOT EXISTS category_audit_log (
    id BIGSERIAL PRIMARY KEY,
    bank_transaction_id BIGINT NOT NULL,
    old_category VARCHAR(100),
    new_category VARCHAR(100) NOT NULL,
    changed_by VARCHAR(255),
    changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reason TEXT,
    CONSTRAINT fk_audit_bank_tx FOREIGN KEY (bank_transaction_id) REFERENCES bank_transactions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_category_audit_txn ON category_audit_log(bank_transaction_id);
CREATE INDEX IF NOT EXISTS idx_category_audit_new ON category_audit_log(new_category);

-- Property management: extend properties with purchase date, primary residence, notes.
ALTER TABLE properties ADD COLUMN IF NOT EXISTS purchase_date DATE;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS primary_residence BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS notes TEXT;
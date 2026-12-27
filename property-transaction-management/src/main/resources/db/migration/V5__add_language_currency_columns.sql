-- V5__add_language_currency_columns.sql
-- Add language and currency columns to users table

-- Language column (default 'vi' for Vietnamese)
ALTER TABLE users ADD COLUMN language VARCHAR(10) NOT NULL DEFAULT 'vi';

-- Currency column (default 'VND' for Vietnamese Dong)
ALTER TABLE users ADD COLUMN currency VARCHAR(3) NOT NULL DEFAULT 'VND';
CREATE DATABASE IF NOT EXISTS bluemoon
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE bluemoon;
-- Sprint 1.
CREATE TABLE IF NOT EXISTS households (
    id CHAR(36) PRIMARY KEY,
    apartment_number VARCHAR(50) NOT NULL UNIQUE,
    area DECIMAL(10,2) NOT NULL,
    head_name VARCHAR(150) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CHECK (area > 0),
    CONSTRAINT chk_household_active CHECK (is_active IN (0, 1))
);

CREATE TABLE IF NOT EXISTS residents (
    id CHAR(36) PRIMARY KEY,
    household_id CHAR(36) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    birth_date DATE NOT NULL,
    national_id VARCHAR(12) NULL UNIQUE,
    relationship ENUM('Chủ hộ', 'Vợ/chồng', 'Con', 'Cha/mẹ', 'Khác') NOT NULL,
    is_residing TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_resident_household
        FOREIGN KEY (household_id) REFERENCES households(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CHECK (
        national_id IS NULL
        OR national_id REGEXP '^[0-9]{12}$'
    ),
    CONSTRAINT chk_resident_status CHECK (is_residing IN (0,1))
);

CREATE TABLE IF NOT EXISTS accounts (
    id CHAR(36) PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(150) NOT NULL,
    role ENUM('admin', 'manager', 'treasurer') NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    failed_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
    locked_until DATETIME(3) NULL,
    CONSTRAINT chk_account_active CHECK (is_active IN (0, 1))
);

-- Sprint 2
CREATE TABLE IF NOT EXISTS fees (
    id VARCHAR(20) PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    normalized_name VARCHAR(150) NOT NULL UNIQUE,
    type ENUM('required', 'voluntary') NOT NULL,
    rate BIGINT NULL,
    start_period CHAR(7) NULL,
    end_period CHAR(7) NULL,
    note VARCHAR(500) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CHECK (
        (type = 'required' AND rate IS NOT NULL AND rate > 0)
        OR (type = 'voluntary' AND rate IS NULL)
    ),
    CHECK (start_period IS NULL OR start_period REGEXP '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'),
    CHECK (end_period IS NULL OR end_period REGEXP '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'),
    CONSTRAINT chk_fee_period_range CHECK (start_period IS NULL OR end_period IS NULL OR end_period >= start_period)
);

CREATE TABLE IF NOT EXISTS fee_sheets (
    period CHAR(7) PRIMARY KEY,
    created_by CHAR(36) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_fee_sheet_account
        FOREIGN KEY (created_by) REFERENCES accounts(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CHECK (period REGEXP '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$')
);

CREATE TABLE IF NOT EXISTS fee_sheet_items (
    id CHAR(36) PRIMARY KEY,
    period CHAR(7) NOT NULL,
    fee_id VARCHAR(20) NOT NULL,
    fee_name VARCHAR(150) NOT NULL,
    rate BIGINT NOT NULL,
    CONSTRAINT fk_sheet_item_sheet
        FOREIGN KEY (period) REFERENCES fee_sheets(period)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT fk_sheet_item_fee
        FOREIGN KEY (fee_id) REFERENCES fees(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    UNIQUE KEY uq_sheet_fee (period, fee_id),
    CHECK (rate > 0)
);

CREATE TABLE IF NOT EXISTS charges (
    id CHAR(36) PRIMARY KEY,
    period CHAR(7) NOT NULL,
    household_id CHAR(36) NOT NULL,
    fee_id VARCHAR(20) NOT NULL,
    apartment_number VARCHAR(50) NOT NULL,
    head_name VARCHAR(150) NOT NULL,
    area DECIMAL(10,2) NOT NULL,
    amount BIGINT NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_charge_sheet
        FOREIGN KEY (period) REFERENCES fee_sheets(period)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT fk_charge_household
        FOREIGN KEY (household_id) REFERENCES households(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_charge_fee
        FOREIGN KEY (fee_id) REFERENCES fees(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    UNIQUE KEY uq_charge_period_household_fee (period, household_id, fee_id),
    CHECK (area > 0),
    CHECK (amount >= 0)
);

CREATE TABLE IF NOT EXISTS receipts (
    id CHAR(36) PRIMARY KEY,
    charge_id CHAR(36) NOT NULL UNIQUE,
    collected_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    collector_id CHAR(36) NOT NULL,
    collector_username VARCHAR(50) NOT NULL,
    collector_name VARCHAR(150) NOT NULL,
    method ENUM('Tiền mặt') NOT NULL DEFAULT 'Tiền mặt',
    CONSTRAINT fk_receipt_charge
        FOREIGN KEY (charge_id) REFERENCES charges(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_receipt_collector
        FOREIGN KEY (collector_id) REFERENCES accounts(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id CHAR(36) PRIMARY KEY,
    actor_id CHAR(36) NOT NULL,
    actor_username VARCHAR(50) NOT NULL,
    action VARCHAR(50) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id VARCHAR(50) NOT NULL,
    details JSON NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_audit_actor
        FOREIGN KEY (actor_id) REFERENCES accounts(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    INDEX idx_audit_actor (actor_id),
    INDEX idx_audit_created (created_at),
    INDEX idx_audit_entity (entity_type, entity_id)
);

-- Sprint 3
CREATE TABLE IF NOT EXISTS residency_records (
    id CHAR(36) PRIMARY KEY,
    resident_id CHAR(36) NOT NULL,
    type ENUM('temporary', 'absent') NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    reason VARCHAR(1000) NOT NULL,
    created_by CHAR(36) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    request_id CHAR(36) NOT NULL UNIQUE,
    CONSTRAINT fk_residency_resident
        FOREIGN KEY (resident_id) REFERENCES residents(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_residency_account
        FOREIGN KEY (created_by) REFERENCES accounts(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CHECK (end_date > start_date),
    CHECK (CHAR_LENGTH(TRIM(reason)) > 0),
    INDEX idx_residency_person_dates (resident_id, start_date, end_date),
    INDEX idx_residency_type_dates (type, start_date, end_date),
    INDEX idx_residency_created (resident_id, created_at)
);
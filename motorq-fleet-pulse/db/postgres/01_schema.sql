-- PostgreSQL OLTP Schema: Fleet & Vehicle Master Metadata, Alert Rules, and Incident Log
-- Designed for strong transactional consistency, foreign keys, and fast CRUD lookups.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS fleets (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    region          TEXT NOT NULL,
    customer_tier   TEXT NOT NULL DEFAULT 'Enterprise',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicles (
    id              TEXT PRIMARY KEY,
    fleet_id        TEXT NOT NULL REFERENCES fleets(id) ON DELETE CASCADE,
    vin             TEXT NOT NULL UNIQUE,
    name            TEXT NOT NULL,
    make            TEXT NOT NULL,
    model           TEXT NOT NULL,
    model_year      INTEGER NOT NULL,
    powertrain      TEXT NOT NULL CHECK (powertrain IN ('EV', 'ICE', 'Hybrid')),
    driver_name     TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'idle', 'maintenance', 'offline')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vehicles_fleet_id ON vehicles(fleet_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_powertrain ON vehicles(powertrain);
CREATE INDEX IF NOT EXISTS idx_vehicles_status ON vehicles(status);

CREATE TABLE IF NOT EXISTS alert_rules (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    metric          TEXT NOT NULL,
    operator        TEXT NOT NULL CHECK (operator IN ('lt', 'gt', 'eq')),
    threshold       DOUBLE PRECISION NOT NULL,
    severity        TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
    enabled         BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS alerts (
    id              TEXT PRIMARY KEY,
    vehicle_id      TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    rule_id         TEXT REFERENCES alert_rules(id) ON DELETE SET NULL,
    severity        TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
    title           TEXT NOT NULL,
    detail          TEXT NOT NULL,
    metric_value    DOUBLE PRECISION,
    acknowledged    BOOLEAN NOT NULL DEFAULT FALSE,
    acknowledged_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_vehicle_ack ON alerts(vehicle_id, acknowledged);
CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON alerts(created_at DESC);

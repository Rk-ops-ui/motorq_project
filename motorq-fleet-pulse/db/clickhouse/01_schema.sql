-- ClickHouse OLAP Schema: High-throughput Connected Vehicle Time-Series Telemetry
-- Partitioned by month and sorted by (fleet_id, vehicle_id, timestamp) for sub-second range scans.

CREATE DATABASE IF NOT EXISTS motorq_telemetry;

CREATE TABLE IF NOT EXISTS motorq_telemetry.vehicle_telemetry (
    event_ts        DateTime64(3, 'UTC'),
    fleet_id        LowCardinality(String),
    vehicle_id      LowCardinality(String),
    powertrain      LowCardinality(String),
    speed_kmh       Float32,
    battery_soc     Nullable(Float32),
    fuel_pct        Nullable(Float32),
    engine_temp_c   Float32,
    odometer_km     Float64,
    latitude        Float64,
    longitude       Float64,
    dtc_code        LowCardinality(String),
    harsh_braking   UInt8
)
ENGINE = MergeTree()
PARTITION BY toYYYYMM(event_ts)
ORDER BY (fleet_id, vehicle_id, event_ts)
TTL toDateTime(event_ts) + INTERVAL 90 DAY;

-- Materialized hourly rollup table for fast fleet-wide analytics dashboards
CREATE MATERIALIZED VIEW IF NOT EXISTS motorq_telemetry.vehicle_hourly_stats
ENGINE = SummingMergeTree()
PARTITION BY toYYYYMM(hour_bucket)
ORDER BY (fleet_id, vehicle_id, hour_bucket)
AS SELECT
    toStartOfHour(event_ts) AS hour_bucket,
    fleet_id,
    vehicle_id,
    count() AS sample_count,
    sum(speed_kmh) AS sum_speed_kmh,
    max(speed_kmh) AS max_speed_kmh,
    sum(engine_temp_c) AS sum_temp_c,
    sum(harsh_braking) AS harsh_braking_events
FROM motorq_telemetry.vehicle_telemetry
GROUP BY hour_bucket, fleet_id, vehicle_id;

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { createClient } from '@clickhouse/client';
import { config } from '../config.js';
import { generateSeedTelemetry } from './seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../..');

export async function ensurePostgresSeeded() {
  const pool = new pg.Pool(config.pg);
  try {
    const schemaSql = fs.readFileSync(
      path.join(rootDir, 'db/postgres/01_schema.sql'),
      'utf8'
    );
    const seedSql = fs.readFileSync(
      path.join(rootDir, 'db/postgres/02_seed.sql'),
      'utf8'
    );
    await pool.query(schemaSql);
    await pool.query(seedSql);
    console.log('[Bootstrap] PostgreSQL schema & seed data verified.');
  } finally {
    await pool.end();
  }
}

export async function ensureClickHouseSeeded() {
  const adminClient = createClient({
    url: config.clickhouse.url,
    username: config.clickhouse.username,
    password: config.clickhouse.password,
  });

  const targetDb = config.clickhouse.database;

  try {
    let schemaSql = fs.readFileSync(
      path.join(rootDir, 'db/clickhouse/01_schema.sql'),
      'utf8'
    );

    schemaSql = schemaSql
      .replace(/--.*$/gm, '')
      .replace(/motorq_telemetry/g, targetDb);

    const statements = schemaSql
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((s) => !(targetDb === 'default' && /^CREATE\s+DATABASE/i.test(s)));

    for (const stmt of statements) {
      await adminClient.command({ query: stmt });
    }

    const chClient = createClient({
      url: config.clickhouse.url,
      username: config.clickhouse.username,
      password: config.clickhouse.password,
      database: targetDb,
    });

    try {
      const countRes = await chClient.query({
        query: 'SELECT count() AS cnt FROM vehicle_telemetry',
        format: 'JSONEachRow',
      });
      const [{ cnt }] = await countRes.json();

      if (Number(cnt) === 0) {
        const points = generateSeedTelemetry().map((p) => ({
          event_ts: new Date(p.eventTs).toISOString().replace('T', ' ').replace('Z', ''),
          fleet_id: p.fleetId,
          vehicle_id: p.vehicleId,
          powertrain: p.powertrain,
          speed_kmh: p.speedKmh,
          battery_soc: p.batterySoc,
          fuel_pct: p.fuelPct,
          engine_temp_c: p.engineTempC,
          odometer_km: p.odometerKm,
          latitude: p.latitude,
          longitude: p.longitude,
          dtc_code: p.dtcCode,
          harsh_braking: p.harshBraking,
        }));

        await chClient.insert({
          table: 'vehicle_telemetry',
          values: points,
          format: 'JSONEachRow',
        });
        console.log(
          `[Bootstrap] Inserted ${points.length} telemetry points into ClickHouse (${targetDb}).`
        );
      } else {
        console.log(
          `[Bootstrap] ClickHouse (${targetDb}) ready (${cnt} telemetry rows).`
        );
      }
    } finally {
      await chClient.close();
    }
  } finally {
    await adminClient.close();
  }
}

export async function ensureDatabasesInitialized() {
  await ensurePostgresSeeded();
  await ensureClickHouseSeeded();
}

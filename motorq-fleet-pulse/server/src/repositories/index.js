import { config } from '../config.js';
import { MemoryStore } from './memoryStore.js';
import { PostgresRepo } from './postgresRepo.js';
import { ClickHouseRepo } from './clickhouseRepo.js';
import { evaluateTelemetryAlerts } from '../services/alertEvaluator.js';

/**
 * Dual-Database Facade:
 * Abstracts PostgreSQL (OLTP metadata/alerts) + ClickHouse (OLAP telemetry)
 * behind a unified interface that seamlessly runs in zero-setup memory mode
 * or live PostgreSQL + ClickHouse mode.
 */
class DualDatabaseStore {
  constructor(pgRepo, chRepo) {
    this.pg = pgRepo;
    this.ch = chRepo;
  }

  async checkConnectivity() {
    const [postgres, clickhouse] = await Promise.all([
      this.pg.checkHealth(),
      this.ch.checkHealth(),
    ]);
    return { postgres, clickhouse };
  }

  getFleets() {
    return this.pg.getFleets();
  }

  getVehicles(filters) {
    return this.pg.getVehicles(filters);
  }

  getVehicleById(vehicleId) {
    return this.pg.getVehicleById(vehicleId);
  }

  getAlertRules() {
    return this.pg.getAlertRules();
  }

  getAlerts(filters) {
    return this.pg.getAlerts(filters);
  }

  acknowledgeAlert(alertId) {
    return this.pg.acknowledgeAlert(alertId);
  }

  getLatestTelemetryMap(fleetId) {
    return this.ch.getLatestTelemetryMap(fleetId);
  }

  getVehicleTimeSeries(vehicleId, windowHours) {
    return this.ch.getVehicleTimeSeries(vehicleId, windowHours);
  }

  getFleetHourlyAggregations(fleetId, windowHours) {
    return this.ch.getFleetHourlyAggregations(fleetId, windowHours);
  }

  getDtcEvents(fleetId) {
    return this.ch.getDtcEvents(fleetId);
  }

  async ingestTelemetry(point) {
    const normalized = {
      eventTs: point.eventTs || new Date().toISOString(),
      fleetId: point.fleetId,
      vehicleId: point.vehicleId,
      powertrain: point.powertrain,
      speedKmh: Number(point.speedKmh),
      batterySoc:
        point.batterySoc === null || point.batterySoc === undefined
          ? null
          : Number(point.batterySoc),
      fuelPct:
        point.fuelPct === null || point.fuelPct === undefined ? null : Number(point.fuelPct),
      engineTempC: Number(point.engineTempC),
      odometerKm: Number(point.odometerKm),
      latitude: Number(point.latitude),
      longitude: Number(point.longitude),
      dtcCode: point.dtcCode || '',
      harshBraking: point.harshBraking ? 1 : 0,
    };

    await this.ch.insertTelemetry(normalized);
    const [rules, existingAlerts] = await Promise.all([
      this.pg.getAlertRules(),
      this.pg.getAlerts({ vehicleId: normalized.vehicleId, acknowledged: false }),
    ]);

    const triggered = evaluateTelemetryAlerts(normalized, rules, existingAlerts);
    for (const alert of triggered) {
      await this.pg.createAlert(alert);
    }

    return { point: normalized, newAlerts: triggered };
  }
}

export function createDataStore(mode = config.dataMode) {
  if (mode === 'postgres_clickhouse') {
    const pgRepo = new PostgresRepo(config.pg);
    const chRepo = new ClickHouseRepo(config.clickhouse);
    return {
      mode: 'postgres_clickhouse',
      store: new DualDatabaseStore(pgRepo, chRepo),
    };
  }

  return {
    mode: 'memory',
    store: new MemoryStore(),
  };
}

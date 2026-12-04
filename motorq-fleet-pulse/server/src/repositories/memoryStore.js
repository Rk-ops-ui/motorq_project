import {
  INITIAL_ALERT_RULES,
  INITIAL_FLEETS,
  INITIAL_VEHICLES,
  generateSeedTelemetry,
} from '../db/seedData.js';
import { evaluateTelemetryAlerts } from '../services/alertEvaluator.js';

export class MemoryStore {
  constructor() {
    this.fleets = structuredClone(INITIAL_FLEETS);
    this.vehicles = structuredClone(INITIAL_VEHICLES);
    this.alertRules = structuredClone(INITIAL_ALERT_RULES);
    this.telemetry = generateSeedTelemetry();
    this.alerts = [];
    this.latestByVehicle = new Map();

    // Index latest telemetry & evaluate initial alerts from the latest sample per vehicle
    for (const point of this.telemetry) {
      this.latestByVehicle.set(point.vehicleId, point);
    }
    for (const point of this.latestByVehicle.values()) {
      const triggered = evaluateTelemetryAlerts(point, this.alertRules, this.alerts);
      this.alerts.push(...triggered);
    }
  }

  async checkConnectivity() {
    return { postgres: 'simulated (memory)', clickhouse: 'simulated (memory)' };
  }

  async getFleets() {
    return this.fleets;
  }

  async getVehicles({ fleetId, powertrain, status, search } = {}) {
    return this.vehicles.filter((v) => {
      if (fleetId && fleetId !== 'all' && v.fleetId !== fleetId) return false;
      if (powertrain && powertrain !== 'all' && v.powertrain !== powertrain) return false;
      if (status && status !== 'all' && v.status !== status) return false;
      if (search) {
        const q = search.toLowerCase();
        const hay = `${v.name} ${v.vin} ${v.make} ${v.model} ${v.driverName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  async getVehicleById(vehicleId) {
    return this.vehicles.find((v) => v.id === vehicleId) || null;
  }

  async getAlertRules() {
    return this.alertRules;
  }

  async getAlerts({ acknowledged, severity, vehicleId } = {}) {
    return this.alerts
      .filter((a) => {
        if (vehicleId && a.vehicleId !== vehicleId) return false;
        if (severity && severity !== 'all' && a.severity !== severity) return false;
        if (acknowledged === 'true' || acknowledged === true) return a.acknowledged;
        if (acknowledged === 'false' || acknowledged === false) return !a.acknowledged;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  async acknowledgeAlert(alertId) {
    const alert = this.alerts.find((a) => a.id === alertId);
    if (!alert) return null;
    alert.acknowledged = true;
    alert.acknowledgedAt = new Date().toISOString();
    return alert;
  }

  async getLatestTelemetryMap(fleetId) {
    const map = new Map();
    for (const [vehicleId, point] of this.latestByVehicle.entries()) {
      if (!fleetId || fleetId === 'all' || point.fleetId === fleetId) {
        map.set(vehicleId, point);
      }
    }
    return map;
  }

  async getVehicleTimeSeries(vehicleId, windowHours = 24) {
    const cutoff = Date.now() - windowHours * 3600 * 1000;
    return this.telemetry.filter(
      (p) => p.vehicleId === vehicleId && new Date(p.eventTs).getTime() >= cutoff
    );
  }

  async getFleetHourlyAggregations(fleetId, windowHours = 24) {
    const cutoff = Date.now() - windowHours * 3600 * 1000;
    const buckets = new Map();

    for (const p of this.telemetry) {
      if (fleetId && fleetId !== 'all' && p.fleetId !== fleetId) continue;
      const ts = new Date(p.eventTs).getTime();
      if (ts < cutoff) continue;

      const d = new Date(ts);
      d.setMinutes(0, 0, 0);
      const key = d.toISOString();

      if (!buckets.has(key)) {
        buckets.set(key, {
          hourBucket: key,
          sampleCount: 0,
          speedSum: 0,
          tempSum: 0,
          socSum: 0,
          socCount: 0,
          harshBrakingEvents: 0,
        });
      }
      const b = buckets.get(key);
      b.sampleCount += 1;
      b.speedSum += p.speedKmh;
      b.tempSum += p.engineTempC;
      if (p.batterySoc !== null) {
        b.socSum += p.batterySoc;
        b.socCount += 1;
      }
      b.harshBrakingEvents += p.harshBraking || 0;
    }

    return [...buckets.values()]
      .sort((a, b) => new Date(a.hourBucket) - new Date(b.hourBucket))
      .map((b) => ({
        hourBucket: b.hourBucket,
        avgSpeedKmh: Number((b.speedSum / b.sampleCount).toFixed(1)),
        avgTempC: Number((b.tempSum / b.sampleCount).toFixed(1)),
        avgBatterySoc: b.socCount ? Number((b.socSum / b.socCount).toFixed(1)) : null,
        harshBrakingEvents: b.harshBrakingEvents,
        sampleCount: b.sampleCount,
      }));
  }

  async getDtcEvents(fleetId) {
    const events = this.telemetry.filter(
      (p) => p.dtcCode && (!fleetId || fleetId === 'all' || p.fleetId === fleetId)
    );
    return events.slice(-25).reverse();
  }

  async ingestTelemetry(point) {
    const normalized = {
      eventTs: point.eventTs || new Date().toISOString(),
      fleetId: point.fleetId,
      vehicleId: point.vehicleId,
      powertrain: point.powertrain,
      speedKmh: Number(point.speedKmh),
      batterySoc: point.batterySoc === null || point.batterySoc === undefined ? null : Number(point.batterySoc),
      fuelPct: point.fuelPct === null || point.fuelPct === undefined ? null : Number(point.fuelPct),
      engineTempC: Number(point.engineTempC),
      odometerKm: Number(point.odometerKm),
      latitude: Number(point.latitude),
      longitude: Number(point.longitude),
      dtcCode: point.dtcCode || '',
      harshBraking: point.harshBraking ? 1 : 0,
    };

    this.telemetry.push(normalized);
    // Cap memory buffer at 6,000 samples so long-running demos stay lean
    if (this.telemetry.length > 6000) {
      this.telemetry.splice(0, this.telemetry.length - 6000);
    }
    this.latestByVehicle.set(normalized.vehicleId, normalized);

    const newAlerts = evaluateTelemetryAlerts(normalized, this.alertRules, this.alerts);
    if (newAlerts.length > 0) {
      this.alerts.push(...newAlerts);
    }

    return { point: normalized, newAlerts };
  }
}

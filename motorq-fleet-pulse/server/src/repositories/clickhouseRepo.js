import { createClient } from '@clickhouse/client';

/**
 * ClickHouse OLAP Repository:
 * Handles high-throughput telemetry ingestion and columnar time-series aggregations.
 */
export class ClickHouseRepo {
  constructor(chConfig) {
    this.database = chConfig.database;
    this.client = createClient({
      url: chConfig.url,
      username: chConfig.username,
      password: chConfig.password,
      database: chConfig.database,
    });
  }

  async checkHealth() {
    await this.client.ping();
    return 'connected';
  }

  async insertTelemetry(points) {
    const rows = (Array.isArray(points) ? points : [points]).map((p) => ({
      event_ts: new Date(p.eventTs || Date.now()).toISOString().replace('T', ' ').replace('Z', ''),
      fleet_id: p.fleetId,
      vehicle_id: p.vehicleId,
      powertrain: p.powertrain,
      speed_kmh: Number(p.speedKmh),
      battery_soc: p.batterySoc === null || p.batterySoc === undefined ? null : Number(p.batterySoc),
      fuel_pct: p.fuelPct === null || p.fuelPct === undefined ? null : Number(p.fuelPct),
      engine_temp_c: Number(p.engineTempC),
      odometer_km: Number(p.odometerKm),
      latitude: Number(p.latitude),
      longitude: Number(p.longitude),
      dtc_code: p.dtcCode || '',
      harsh_braking: p.harshBraking ? 1 : 0,
    }));

    await this.client.insert({
      table: 'vehicle_telemetry',
      values: rows,
      format: 'JSONEachRow',
    });
  }

  async getLatestTelemetryMap(fleetId) {
    const whereClause =
      fleetId && fleetId !== 'all' ? 'WHERE fleet_id = {fleetId:String}' : '';

    const resultSet = await this.client.query({
      query: `
        SELECT
          vehicle_id AS vehicleId,
          argMax(fleet_id, event_ts) AS fleetId,
          argMax(powertrain, event_ts) AS powertrain,
          max(event_ts) AS eventTs,
          argMax(speed_kmh, event_ts) AS speedKmh,
          argMax(battery_soc, event_ts) AS batterySoc,
          argMax(fuel_pct, event_ts) AS fuelPct,
          argMax(engine_temp_c, event_ts) AS engineTempC,
          argMax(odometer_km, event_ts) AS odometerKm,
          argMax(latitude, event_ts) AS latitude,
          argMax(longitude, event_ts) AS longitude,
          argMax(dtc_code, event_ts) AS dtcCode,
          argMax(harsh_braking, event_ts) AS harshBraking
        FROM vehicle_telemetry
        ${whereClause}
        GROUP BY vehicle_id
      `,
      query_params: { fleetId },
      format: 'JSONEachRow',
    });

    const rows = await resultSet.json();
    const map = new Map();
    for (const row of rows) {
      map.set(row.vehicleId, {
        ...row,
        eventTs: new Date(`${row.eventTs}Z`).toISOString(),
      });
    }
    return map;
  }

  async getVehicleTimeSeries(vehicleId, windowHours = 24) {
    const resultSet = await this.client.query({
      query: `
        SELECT
          event_ts AS eventTs,
          fleet_id AS fleetId,
          vehicle_id AS vehicleId,
          powertrain,
          speed_kmh AS speedKmh,
          battery_soc AS batterySoc,
          fuel_pct AS fuelPct,
          engine_temp_c AS engineTempC,
          odometer_km AS odometerKm,
          latitude,
          longitude,
          dtc_code AS dtcCode,
          harsh_braking AS harshBraking
        FROM vehicle_telemetry
        WHERE vehicle_id = {vehicleId:String}
          AND event_ts >= now64(3) - INTERVAL {windowHours:UInt32} HOUR
        ORDER BY event_ts ASC
      `,
      query_params: { vehicleId, windowHours: Number(windowHours) },
      format: 'JSONEachRow',
    });

    const rows = await resultSet.json();
    return rows.map((row) => ({
      ...row,
      eventTs: new Date(`${row.eventTs}Z`).toISOString(),
    }));
  }

  async getFleetHourlyAggregations(fleetId, windowHours = 24) {
    const fleetFilter =
      fleetId && fleetId !== 'all' ? 'AND fleet_id = {fleetId:String}' : '';

    const resultSet = await this.client.query({
      query: `
        SELECT
          toStartOfHour(event_ts) AS hourBucket,
          round(avg(speed_kmh), 1) AS avgSpeedKmh,
          round(avg(engine_temp_c), 1) AS avgTempC,
          round(avgIf(battery_soc, battery_soc IS NOT NULL), 1) AS avgBatterySoc,
          sum(harsh_braking) AS harshBrakingEvents,
          count() AS sampleCount
        FROM vehicle_telemetry
        WHERE event_ts >= now64(3) - INTERVAL {windowHours:UInt32} HOUR
          ${fleetFilter}
        GROUP BY hourBucket
        ORDER BY hourBucket ASC
      `,
      query_params: { fleetId, windowHours: Number(windowHours) },
      format: 'JSONEachRow',
    });

    const rows = await resultSet.json();
    return rows.map((row) => ({
      ...row,
      hourBucket: new Date(`${row.hourBucket}Z`).toISOString(),
      avgBatterySoc: Number.isNaN(row.avgBatterySoc) ? null : row.avgBatterySoc,
    }));
  }

  async getDtcEvents(fleetId) {
    const fleetFilter =
      fleetId && fleetId !== 'all' ? 'AND fleet_id = {fleetId:String}' : '';

    const resultSet = await this.client.query({
      query: `
        SELECT
          event_ts AS eventTs,
          fleet_id AS fleetId,
          vehicle_id AS vehicleId,
          dtc_code AS dtcCode,
          engine_temp_c AS engineTempC,
          speed_kmh AS speedKmh
        FROM vehicle_telemetry
        WHERE dtc_code != ''
          ${fleetFilter}
        ORDER BY event_ts DESC
        LIMIT 25
      `,
      query_params: { fleetId },
      format: 'JSONEachRow',
    });

    const rows = await resultSet.json();
    return rows.map((row) => ({
      ...row,
      eventTs: new Date(`${row.eventTs}Z`).toISOString(),
    }));
  }

  async close() {
    await this.client.close();
  }
}

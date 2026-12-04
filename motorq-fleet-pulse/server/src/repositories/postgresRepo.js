import pg from 'pg';

const { Pool } = pg;

/**
 * PostgreSQL OLTP Repository:
 * Owns relational fleet/vehicle master metadata, alert rules, and incident alerts.
 */
export class PostgresRepo {
  constructor(pgConfig) {
    this.pool = new Pool(pgConfig);
  }

  async checkHealth() {
    await this.pool.query('SELECT 1');
    return 'connected';
  }

  async getFleets() {
    const { rows } = await this.pool.query(
      'SELECT id, name, region, customer_tier AS "customerTier" FROM fleets ORDER BY name'
    );
    return rows;
  }

  async getVehicles({ fleetId, powertrain, status, search } = {}) {
    const conditions = [];
    const params = [];

    if (fleetId && fleetId !== 'all') {
      params.push(fleetId);
      conditions.push(`fleet_id = $${params.length}`);
    }
    if (powertrain && powertrain !== 'all') {
      params.push(powertrain);
      conditions.push(`powertrain = $${params.length}`);
    }
    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(name ILIKE $${params.length} OR vin ILIKE $${params.length} OR make ILIKE $${params.length} OR model ILIKE $${params.length} OR driver_name ILIKE $${params.length})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await this.pool.query(
      `SELECT id, fleet_id AS "fleetId", vin, name, make, model,
              model_year AS "modelYear", powertrain, driver_name AS "driverName", status
       FROM vehicles ${whereClause}
       ORDER BY name`,
      params
    );
    return rows;
  }

  async getVehicleById(vehicleId) {
    const { rows } = await this.pool.query(
      `SELECT id, fleet_id AS "fleetId", vin, name, make, model,
              model_year AS "modelYear", powertrain, driver_name AS "driverName", status
       FROM vehicles WHERE id = $1`,
      [vehicleId]
    );
    return rows[0] || null;
  }

  async getAlertRules() {
    const { rows } = await this.pool.query(
      'SELECT id, name, metric, operator, threshold, severity, enabled FROM alert_rules'
    );
    return rows.map((r) => ({
      ...r,
      metric:
        r.metric === 'battery_soc'
          ? 'batterySoc'
          : r.metric === 'engine_temp_c'
          ? 'engineTempC'
          : r.metric === 'speed_kmh'
          ? 'speedKmh'
          : r.metric === 'fuel_pct'
          ? 'fuelPct'
          : r.metric,
    }));
  }

  async getAlerts({ acknowledged, severity, vehicleId } = {}) {
    const conditions = [];
    const params = [];

    if (vehicleId) {
      params.push(vehicleId);
      conditions.push(`vehicle_id = $${params.length}`);
    }
    if (severity && severity !== 'all') {
      params.push(severity);
      conditions.push(`severity = $${params.length}`);
    }
    if (acknowledged === 'true' || acknowledged === true) {
      conditions.push('acknowledged = TRUE');
    } else if (acknowledged === 'false' || acknowledged === false) {
      conditions.push('acknowledged = FALSE');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await this.pool.query(
      `SELECT id, vehicle_id AS "vehicleId", rule_id AS "ruleId", severity, title, detail,
              metric_value AS "metricValue", acknowledged, acknowledged_at AS "acknowledgedAt",
              created_at AS "createdAt"
       FROM alerts ${whereClause}
       ORDER BY created_at DESC
       LIMIT 100`,
      params
    );
    return rows;
  }

  async createAlert(alert) {
    await this.pool.query(
      `INSERT INTO alerts (id, vehicle_id, rule_id, severity, title, detail, metric_value, acknowledged, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        alert.id,
        alert.vehicleId,
        alert.ruleId,
        alert.severity,
        alert.title,
        alert.detail,
        alert.metricValue,
        alert.acknowledged,
        alert.createdAt,
      ]
    );
    return alert;
  }

  async acknowledgeAlert(alertId) {
    const { rows } = await this.pool.query(
      `UPDATE alerts
       SET acknowledged = TRUE, acknowledged_at = NOW()
       WHERE id = $1
       RETURNING id, vehicle_id AS "vehicleId", rule_id AS "ruleId", severity, title, detail,
                 metric_value AS "metricValue", acknowledged, acknowledged_at AS "acknowledgedAt",
                 created_at AS "createdAt"`,
      [alertId]
    );
    return rows[0] || null;
  }

  async close() {
    await this.pool.end();
  }
}

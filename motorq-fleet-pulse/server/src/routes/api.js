import { Router } from 'express';
import { handleCopilotQuery } from '../services/aiCopilot.js';
import { describeDtc } from '../services/alertEvaluator.js';

export function createApiRouter({ store, cache, simulator, dataMode }) {
  const router = Router();

  router.get('/health', async (_req, res, next) => {
    try {
      const db = await store.checkConnectivity();
      res.json({
        status: 'ok',
        service: 'motorq-fleet-pulse-api',
        dataMode,
        databases: db,
        cache: cache.getStats(),
        simulator: simulator.getStats(),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/fleets', async (_req, res, next) => {
    try {
      const fleets = await store.getFleets();
      res.json({ fleets });
    } catch (err) {
      next(err);
    }
  });

  router.get('/overview', async (req, res, next) => {
    try {
      const fleetId = req.query.fleetId || 'all';
      const windowHours = Math.min(168, Math.max(1, Number(req.query.windowHours || 24)));
      const cacheKey = `overview:${fleetId}:${windowHours}`;

      const { value, cacheStatus, queryTimeMs } = await cache.getOrSet(cacheKey, async () => {
        const [vehicles, latestMap, alerts, hourlySeries, dtcEvents] = await Promise.all([
          store.getVehicles({ fleetId }),
          store.getLatestTelemetryMap(fleetId),
          store.getAlerts({ acknowledged: false }),
          store.getFleetHourlyAggregations(fleetId, windowHours),
          store.getDtcEvents(fleetId),
        ]);

        const vehicleIdSet = new Set(vehicles.map((v) => v.id));
        const openAlerts = alerts.filter((a) => vehicleIdSet.has(a.vehicleId));

        let activeCount = 0;
        let socSum = 0;
        let socCount = 0;
        let speedSum = 0;
        let speedCount = 0;
        let totalOdometerKm = 0;

        for (const v of vehicles) {
          if (v.status === 'active') activeCount += 1;
          const t = latestMap.get(v.id);
          if (!t) continue;
          totalOdometerKm += t.odometerKm || 0;
          if (v.status === 'active') {
            speedSum += t.speedKmh || 0;
            speedCount += 1;
          }
          if (t.batterySoc !== null && t.batterySoc !== undefined) {
            socSum += t.batterySoc;
            socCount += 1;
          }
        }

        return {
          fleetId,
          windowHours,
          kpis: {
            totalVehicles: vehicles.length,
            activeVehicles: activeCount,
            avgBatterySoc: socCount > 0 ? Number((socSum / socCount).toFixed(1)) : null,
            avgActiveSpeedKmh: speedCount > 0 ? Number((speedSum / speedCount).toFixed(1)) : 0,
            openAlertsCount: openAlerts.length,
            criticalAlertsCount: openAlerts.filter((a) => a.severity === 'critical').length,
            totalOdometerKm: Number(totalOdometerKm.toFixed(0)),
            recentDtcCount: dtcEvents.length,
          },
          hourlySeries,
        };
      });

      res.set('X-Cache', cacheStatus);
      res.set('X-Query-Time-Ms', String(queryTimeMs));
      res.json({
        ...value,
        meta: {
          cacheStatus,
          queryTimeMs,
          dataMode,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/vehicles', async (req, res, next) => {
    try {
      const { fleetId = 'all', powertrain = 'all', status = 'all', search = '' } = req.query;
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));

      const [vehicles, latestMap, openAlerts] = await Promise.all([
        store.getVehicles({ fleetId, powertrain, status, search }),
        store.getLatestTelemetryMap(fleetId),
        store.getAlerts({ acknowledged: false }),
      ]);

      const alertCountByVehicle = new Map();
      for (const a of openAlerts) {
        alertCountByVehicle.set(a.vehicleId, (alertCountByVehicle.get(a.vehicleId) || 0) + 1);
      }

      const enriched = vehicles.map((v) => {
        const latest = latestMap.get(v.id) || null;
        const activeAlertsCount = alertCountByVehicle.get(v.id) || 0;
        const health =
          activeAlertsCount > 0 && openAlerts.some((a) => a.vehicleId === v.id && a.severity === 'critical')
            ? 'critical'
            : activeAlertsCount > 0 || v.status === 'maintenance'
            ? 'warning'
            : 'healthy';

        return {
          ...v,
          health,
          activeAlertsCount,
          latestTelemetry: latest,
        };
      });

      const startIdx = (page - 1) * limit;
      const items = enriched.slice(startIdx, startIdx + limit);

      res.json({
        items,
        pagination: {
          page,
          limit,
          total: enriched.length,
          totalPages: Math.max(1, Math.ceil(enriched.length / limit)),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/vehicles/:id', async (req, res, next) => {
    try {
      const vehicle = await store.getVehicleById(req.params.id);
      if (!vehicle) {
        return res.status(404).json({ error: `Vehicle '${req.params.id}' not found` });
      }

      const [latestMap, alerts, series] = await Promise.all([
        store.getLatestTelemetryMap(vehicle.fleetId),
        store.getAlerts({ vehicleId: vehicle.id }),
        store.getVehicleTimeSeries(vehicle.id, 24),
      ]);

      const latest = latestMap.get(vehicle.id) || null;
      const dtcHistory = series
        .filter((p) => p.dtcCode)
        .slice(-10)
        .reverse()
        .map((p) => ({
          eventTs: p.eventTs,
          dtcCode: p.dtcCode,
          description: describeDtc(p.dtcCode),
          engineTempC: p.engineTempC,
        }));

      res.json({
        vehicle,
        latestTelemetry: latest,
        alerts,
        dtcHistory,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/vehicles/:id/telemetry', async (req, res, next) => {
    try {
      const vehicle = await store.getVehicleById(req.params.id);
      if (!vehicle) {
        return res.status(404).json({ error: `Vehicle '${req.params.id}' not found` });
      }

      const windowParam = req.query.window || '24h';
      const windowHours = windowParam === '7d' ? 168 : windowParam === '72h' ? 72 : 24;
      const points = await store.getVehicleTimeSeries(vehicle.id, windowHours);

      res.json({
        vehicleId: vehicle.id,
        window: windowParam,
        count: points.length,
        points,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/telemetry', async (req, res, next) => {
    try {
      const { vehicleId, speedKmh, engineTempC, odometerKm } = req.body || {};
      if (!vehicleId || speedKmh === undefined || engineTempC === undefined || odometerKm === undefined) {
        return res.status(400).json({
          error: 'vehicleId, speedKmh, engineTempC, and odometerKm are required',
        });
      }

      const vehicle = await store.getVehicleById(vehicleId);
      if (!vehicle) {
        return res.status(404).json({ error: `Vehicle '${vehicleId}' not found` });
      }

      const result = await store.ingestTelemetry({
        ...req.body,
        fleetId: req.body.fleetId || vehicle.fleetId,
        powertrain: req.body.powertrain || vehicle.powertrain,
        latitude: req.body.latitude ?? vehicle.baseLat ?? 12.9716,
        longitude: req.body.longitude ?? vehicle.baseLng ?? 77.5946,
      });

      cache.invalidatePrefix('overview:');
      simulator.broadcast('telemetry', [result.point]);
      if (result.newAlerts.length > 0) {
        simulator.broadcast('alert', result.newAlerts);
      }

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/telemetry/stream', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });

    res.write(
      `event: connected\ndata: ${JSON.stringify({
        message: 'Connected to Motorq FleetPulse telemetry stream',
        timestamp: new Date().toISOString(),
      })}\n\n`
    );

    simulator.addClient(res);

    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 15000);

    req.on('close', () => {
      clearInterval(heartbeat);
    });
  });

  router.get('/alerts', async (req, res, next) => {
    try {
      const { acknowledged = 'all', severity = 'all', vehicleId } = req.query;
      const [alerts, vehicles] = await Promise.all([
        store.getAlerts({ acknowledged, severity, vehicleId }),
        store.getVehicles(),
      ]);

      const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
      const enriched = alerts.map((a) => ({
        ...a,
        vehicleName: vehicleMap.get(a.vehicleId)?.name || a.vehicleId,
        fleetId: vehicleMap.get(a.vehicleId)?.fleetId || null,
      }));

      res.json({ alerts: enriched });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/alerts/:id/acknowledge', async (req, res, next) => {
    try {
      const updated = await store.acknowledgeAlert(req.params.id);
      if (!updated) {
        return res.status(404).json({ error: `Alert '${req.params.id}' not found` });
      }
      cache.invalidatePrefix('overview:');
      res.json({ alert: updated });
    } catch (err) {
      next(err);
    }
  });

  router.get('/diagnostics', async (_req, res, next) => {
    try {
      const [db, rules, dtcEvents] = await Promise.all([
        store.checkConnectivity(),
        store.getAlertRules(),
        store.getDtcEvents('all'),
      ]);

      res.json({
        dataMode,
        databases: db,
        cache: cache.getStats(),
        simulator: simulator.getStats(),
        alertRules: rules,
        recentDtcEvents: dtcEvents.slice(0, 10).map((d) => ({
          ...d,
          description: describeDtc(d.dtcCode),
        })),
        uptimeSeconds: Math.floor(process.uptime()),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/simulator/toggle', (_req, res) => {
    const state = simulator.toggle();
    res.json(state);
  });

  router.post('/simulator/fault', async (req, res, next) => {
    try {
      const { vehicleId = 'veh-101', faultType = 'overheat' } = req.body || {};
      const result = await simulator.injectFault(vehicleId, faultType);
      if (!result) {
        return res.status(404).json({ error: `Vehicle '${vehicleId}' not found` });
      }
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/ai/query', async (req, res, next) => {
    try {
      const { question, fleetId = 'all' } = req.body || {};
      const result = await handleCopilotQuery({ question, fleetId, store });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

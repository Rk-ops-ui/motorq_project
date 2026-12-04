/**
 * Simulates real-time connected vehicle telemetry ingestion and streams updates
 * over Server-Sent Events (SSE) to connected dashboard clients.
 */
export class TelemetrySimulator {
  constructor(store, cache, intervalMs = 4000) {
    this.store = store;
    this.cache = cache;
    this.intervalMs = intervalMs;
    this.clients = new Set();
    this.timer = null;
    this.paused = false;
    this.totalTicks = 0;
    this.totalEventsIngested = 0;
    this.tickCursor = 0;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (!this.paused) {
        this.runTick().catch((err) => {
          console.error('[TelemetrySimulator] tick failed:', err.message);
        });
      }
    }, this.intervalMs);
    // Do not keep Node test/CLI processes alive solely for the simulator
    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  toggle() {
    this.paused = !this.paused;
    return { paused: this.paused };
  }

  addClient(res) {
    this.clients.add(res);
    res.on('close', () => {
      this.clients.delete(res);
    });
  }

  broadcast(event, payload) {
    const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.clients) {
      client.write(frame);
    }
  }

  async runTick() {
    const [vehicles, latestMap] = await Promise.all([
      this.store.getVehicles(),
      this.store.getLatestTelemetryMap(),
    ]);

    if (vehicles.length === 0) return [];

    // Update a rolling batch of 4 vehicles per tick for realistic streaming cadence
    const batch = [];
    for (let i = 0; i < Math.min(4, vehicles.length); i += 1) {
      const idx = (this.tickCursor + i) % vehicles.length;
      batch.push(vehicles[idx]);
    }
    this.tickCursor = (this.tickCursor + 4) % vehicles.length;

    const updates = [];
    for (const vehicle of batch) {
      const prev = latestMap.get(vehicle.id);
      const isMoving = vehicle.status === 'active';
      const deltaSpeed = isMoving ? (Math.random() - 0.45) * 14 : 0;
      const nextSpeed = isMoving
        ? Math.max(8, Math.min(82, (prev?.speedKmh ?? 42) + deltaSpeed))
        : 0;

      const nextSoc =
        vehicle.powertrain === 'ICE'
          ? null
          : Math.max(
              10,
              Math.min(
                98,
                (prev?.batterySoc ?? 65) + (isMoving ? -0.35 : 0.2)
              )
            );

      const nextFuel =
        vehicle.powertrain === 'EV'
          ? null
          : Math.max(10, (prev?.fuelPct ?? 60) - (isMoving ? 0.25 : 0));

      const baseTemp = vehicle.powertrain === 'EV' ? 38 : 82;
      const nextTemp = Math.max(
        28,
        Math.min(
          112,
          (prev?.engineTempC ?? baseTemp) + (Math.random() - 0.48) * 2.2
        )
      );

      const nextOdometer = (prev?.odometerKm ?? 15000) + nextSpeed * (this.intervalMs / 3600000);
      const latJitter = isMoving ? (Math.random() - 0.5) * 0.0018 : 0;
      const lngJitter = isMoving ? (Math.random() - 0.5) * 0.0018 : 0;

      const payload = {
        eventTs: new Date().toISOString(),
        fleetId: vehicle.fleetId,
        vehicleId: vehicle.id,
        powertrain: vehicle.powertrain,
        speedKmh: Number(nextSpeed.toFixed(1)),
        batterySoc: nextSoc === null ? null : Number(nextSoc.toFixed(1)),
        fuelPct: nextFuel === null ? null : Number(nextFuel.toFixed(1)),
        engineTempC: Number(nextTemp.toFixed(1)),
        odometerKm: Number(nextOdometer.toFixed(2)),
        latitude: Number(((prev?.latitude ?? vehicle.baseLat ?? 12.9716) + latJitter).toFixed(5)),
        longitude: Number(((prev?.longitude ?? vehicle.baseLng ?? 77.5946) + lngJitter).toFixed(5)),
        dtcCode: '',
        harshBraking: isMoving && Math.random() > 0.96 ? 1 : 0,
      };

      const result = await this.store.ingestTelemetry(payload);
      this.totalEventsIngested += 1;
      updates.push(result.point);

      if (result.newAlerts.length > 0) {
        this.broadcast('alert', result.newAlerts);
      }
    }

    this.totalTicks += 1;
    this.cache.invalidatePrefix('overview:');
    this.broadcast('telemetry', updates);
    return updates;
  }

  async injectFault(vehicleId, faultType = 'overheat') {
    const [vehicle, latestMap] = await Promise.all([
      this.store.getVehicleById(vehicleId),
      this.store.getLatestTelemetryMap(),
    ]);
    if (!vehicle) return null;

    const prev = latestMap.get(vehicle.id);
    const point = {
      eventTs: new Date().toISOString(),
      fleetId: vehicle.fleetId,
      vehicleId: vehicle.id,
      powertrain: vehicle.powertrain,
      speedKmh: prev?.speedKmh ?? 52,
      batterySoc:
        vehicle.powertrain === 'ICE'
          ? null
          : faultType === 'low_battery'
          ? 12.5
          : prev?.batterySoc ?? 58,
      fuelPct:
        vehicle.powertrain === 'EV'
          ? null
          : faultType === 'low_fuel'
          ? 9.5
          : prev?.fuelPct ?? 54,
      engineTempC: faultType === 'overheat' ? 109.6 : prev?.engineTempC ?? 78,
      odometerKm: (prev?.odometerKm ?? 15000) + 0.4,
      latitude: prev?.latitude ?? vehicle.baseLat ?? 12.9716,
      longitude: prev?.longitude ?? vehicle.baseLng ?? 77.5946,
      dtcCode: faultType === 'dtc_fault' ? 'U0100' : faultType === 'overheat' ? 'P0217' : '',
      harshBraking: faultType === 'harsh_braking' ? 1 : 0,
    };

    const result = await this.store.ingestTelemetry(point);
    this.totalEventsIngested += 1;
    this.cache.invalidatePrefix('overview:');
    this.broadcast('telemetry', [result.point]);
    if (result.newAlerts.length > 0) {
      this.broadcast('alert', result.newAlerts);
    }
    return result;
  }

  getStats() {
    return {
      paused: this.paused,
      intervalMs: this.intervalMs,
      sseClients: this.clients.size,
      totalTicks: this.totalTicks,
      totalEventsIngested: this.totalEventsIngested,
    };
  }
}

import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

describe('Motorq FleetPulse API Integration', () => {
  let server;
  let baseUrl;
  let appBundle;

  before(async () => {
    appBundle = createApp({ dataMode: 'memory', cacheTtlMs: 5000 });
    await new Promise((resolve) => {
      server = appBundle.app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}/api`;
        resolve();
      });
    });
  });

  after(async () => {
    appBundle.simulator.stop();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('returns healthy status on GET /api/health', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.dataMode, 'memory');
  });

  it('caches GET /api/overview responses and returns KPIs', async () => {
    const res1 = await fetch(`${baseUrl}/overview?fleetId=all&windowHours=24`);
    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get('x-cache'), 'MISS');
    const body1 = await res1.json();
    assert.equal(body1.kpis.totalVehicles, 12);
    assert.ok(Array.isArray(body1.hourlySeries));
    assert.ok(body1.hourlySeries.length > 0);

    const res2 = await fetch(`${baseUrl}/overview?fleetId=all&windowHours=24`);
    assert.equal(res2.status, 200);
    assert.equal(res2.headers.get('x-cache'), 'HIT');
  });

  it('filters vehicles by powertrain and search query', async () => {
    const res = await fetch(`${baseUrl}/vehicles?powertrain=EV&search=BLR`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.items.length >= 5);
    for (const v of body.items) {
      assert.equal(v.powertrain, 'EV');
      assert.ok(v.name.includes('BLR'));
    }
  });

  it('returns 404 for unknown vehicle id', async () => {
    const res = await fetch(`${baseUrl}/vehicles/veh-does-not-exist`);
    assert.equal(res.status, 404);
  });

  it('ingests telemetry, triggers threshold alert, and allows acknowledgment', async () => {
    const ingestRes = await fetch(`${baseUrl}/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehicleId: 'veh-101',
        speedKmh: 62,
        batterySoc: 74,
        engineTempC: 108.5,
        odometerKm: 19200,
      }),
    });
    assert.equal(ingestRes.status, 201);
    const ingested = await ingestRes.json();
    assert.ok(ingested.newAlerts.length >= 1);
    const createdAlertId = ingested.newAlerts[0].id;

    const ackRes = await fetch(`${baseUrl}/alerts/${createdAlertId}/acknowledge`, {
      method: 'PATCH',
    });
    assert.equal(ackRes.status, 200);
    const ackBody = await ackRes.json();
    assert.equal(ackBody.alert.acknowledged, true);
  });

  it('answers natural-language fleet queries via AI Copilot with SQL preview', async () => {
    const res = await fetch(`${baseUrl}/ai/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: 'Which EVs have battery below 25%?',
        fleetId: 'all',
      }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.intent, 'ev_battery_check');
    assert.equal(body.sqlTarget, 'ClickHouse');
    assert.ok(body.generatedSql.includes('SELECT'));
    assert.ok(body.answer.length > 10);
    assert.ok(Array.isArray(body.referencedVehicles));
  });
});

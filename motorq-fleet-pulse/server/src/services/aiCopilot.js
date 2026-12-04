import { config } from '../config.js';
import { describeDtc } from './alertEvaluator.js';

/**
 * AI Fleet Copilot Service:
 * - Translates natural-language enterprise fleet questions into live queries
 *   against PostgreSQL (metadata/alerts) + ClickHouse (telemetry/DTCs).
 * - Returns both the actionable answer AND the equivalent SQL query so engineers
 *   can inspect how conversational queries map to the dual-database layer.
 * - Optionally uses OpenAI-compatible LLM synthesis when OPENAI_API_KEY is set,
 *   while remaining 100% functional offline via the built-in intent engine.
 */
export async function handleCopilotQuery({ question, fleetId = 'all', store }) {
  const cleanQuestion = String(question || '').trim();
  if (!cleanQuestion) {
    return {
      answer: 'Ask me about vehicle battery health, active fault codes, thermal anomalies, speed trends, or fleet summaries.',
      intent: 'help',
      sqlTarget: 'PostgreSQL + ClickHouse',
      generatedSql: '-- Waiting for natural-language fleet question',
      referencedVehicles: [],
      provider: 'built-in-copilot',
    };
  }

  const q = cleanQuestion.toLowerCase();
  const [fleets, vehicles, latestMap, alerts, dtcEvents, hourlyAggs] = await Promise.all([
    store.getFleets(),
    store.getVehicles({ fleetId }),
    store.getLatestTelemetryMap(fleetId),
    store.getAlerts({ acknowledged: false }),
    store.getDtcEvents(fleetId),
    store.getFleetHourlyAggregations(fleetId, 24),
  ]);

  const fleetVehicleIds = new Set(vehicles.map((v) => v.id));
  const fleetAlerts = alerts.filter((a) => fleetVehicleIds.has(a.vehicleId));
  const enriched = vehicles.map((v) => ({
    ...v,
    telemetry: latestMap.get(v.id) || null,
    activeAlerts: fleetAlerts.filter((a) => a.vehicleId === v.id),
  }));

  let structuredResult;

  // 1. Specific vehicle mention check (e.g., BLR-EV-05 or veh-105 or driver name)
  const matchedVehicle = enriched.find(
    (v) =>
      q.includes(v.name.toLowerCase()) ||
      q.includes(v.id.toLowerCase()) ||
      q.includes(v.vin.toLowerCase()) ||
      q.includes(v.driverName.toLowerCase())
  );

  if (matchedVehicle) {
    const t = matchedVehicle.telemetry;
    const alertNote =
      matchedVehicle.activeAlerts.length > 0
        ? `Active alerts (${matchedVehicle.activeAlerts.length}): ${matchedVehicle.activeAlerts.map((a) => a.title).join(', ')}.`
        : 'No unacknowledged alerts.';
    const energyStr =
      matchedVehicle.powertrain === 'ICE'
        ? `Fuel ${t?.fuelPct ?? 'N/A'}%`
        : `Battery SoC ${t?.batterySoc ?? 'N/A'}%`;

    structuredResult = {
      intent: 'vehicle_lookup',
      sqlTarget: 'PostgreSQL + ClickHouse',
      generatedSql: `SELECT v.*, t.speed_kmh, t.battery_soc, t.engine_temp_c, t.dtc_code\nFROM pg.vehicles v\nJOIN ch.vehicle_telemetry t ON v.id = t.vehicle_id\nWHERE v.id = '${matchedVehicle.id}'\nORDER BY t.event_ts DESC LIMIT 1;`,
      answer: `${matchedVehicle.name} (${matchedVehicle.make} ${matchedVehicle.model}, ${matchedVehicle.powertrain}) driven by ${matchedVehicle.driverName} is currently **${matchedVehicle.status}**. Latest telemetry: speed ${t?.speedKmh ?? 0} km/h, ${energyStr}, temperature ${t?.engineTempC ?? 'N/A'}°C, odometer ${t?.odometerKm ?? 'N/A'} km. ${alertNote}`,
      referencedVehicles: [formatVehicleRef(matchedVehicle)],
    };
  } else if (/(battery|soc|charge|ev|range)/.test(q)) {
    const thresholdMatch = q.match(/(\d{1,2})\s*%/);
    const threshold = thresholdMatch ? Number(thresholdMatch[1]) : 30;
    const evs = enriched.filter((v) => v.batterySoc !== null || v.telemetry?.batterySoc !== null && v.telemetry?.batterySoc !== undefined);
    const lowEvs = evs
      .filter((v) => (v.telemetry?.batterySoc ?? 100) < threshold)
      .sort((a, b) => (a.telemetry?.batterySoc ?? 100) - (b.telemetry?.batterySoc ?? 100));

    const avgSoc =
      evs.length > 0
        ? (
            evs.reduce((sum, v) => sum + (v.telemetry?.batterySoc ?? 0), 0) / evs.length
          ).toFixed(1)
        : 'N/A';

    structuredResult = {
      intent: 'ev_battery_check',
      sqlTarget: 'ClickHouse',
      generatedSql: `SELECT vehicle_id, argMax(battery_soc, event_ts) AS latest_soc\nFROM motorq_telemetry.vehicle_telemetry\nWHERE battery_soc IS NOT NULL${fleetId !== 'all' ? ` AND fleet_id = '${fleetId}'` : ''}\nGROUP BY vehicle_id\nHAVING latest_soc < ${threshold}\nORDER BY latest_soc ASC;`,
      answer:
        lowEvs.length > 0
          ? `Found **${lowEvs.length} vehicle(s)** below ${threshold}% Battery SoC (fleet EV average: ${avgSoc}%): ${lowEvs
              .map((v) => `${v.name} at ${v.telemetry?.batterySoc}%`)
              .join(', ')}. Recommend routing them to the nearest depot charger.`
          : `All ${evs.length} EV/Hybrid vehicles are healthy above ${threshold}% SoC (fleet average: **${avgSoc}%**).`,
      referencedVehicles: (lowEvs.length > 0 ? lowEvs : evs.slice(0, 4)).map(formatVehicleRef),
    };
  } else if (/(dtc|fault|alert|critical|error|issue|problem|maintenance)/.test(q)) {
    const affectedIds = new Set([
      ...fleetAlerts.map((a) => a.vehicleId),
      ...dtcEvents.map((d) => d.vehicleId),
    ]);
    const affected = enriched.filter((v) => affectedIds.has(v.id));

    const dtcSummary = dtcEvents
      .slice(0, 4)
      .map((d) => `${d.vehicleId}: ${d.dtcCode} (${describeDtc(d.dtcCode)})`)
      .join('; ');

    structuredResult = {
      intent: 'faults_and_alerts',
      sqlTarget: 'PostgreSQL + ClickHouse',
      generatedSql: `SELECT a.vehicle_id, a.severity, a.title, d.dtc_code\nFROM pg.alerts a\nLEFT JOIN ch.vehicle_telemetry d ON a.vehicle_id = d.vehicle_id AND d.dtc_code != ''\nWHERE a.acknowledged = FALSE\nORDER BY a.created_at DESC;`,
      answer:
        affected.length > 0
          ? `There are **${fleetAlerts.length} unacknowledged alert(s)** across **${affected.length} vehicle(s)**. ${
              dtcSummary ? `Recent DTCs: ${dtcSummary}.` : ''
            } Prioritize inspecting ${affected.map((v) => v.name).join(', ')}.`
          : 'No unacknowledged alerts or active DTC fault codes detected in the selected fleet.',
      referencedVehicles: affected.map(formatVehicleRef),
    };
  } else if (/(temp|overheat|thermal|hot|coolant)/.test(q)) {
    const hotVehicles = enriched
      .filter((v) => (v.telemetry?.engineTempC ?? 0) >= 95)
      .sort((a, b) => (b.telemetry?.engineTempC ?? 0) - (a.telemetry?.engineTempC ?? 0));
    const warmest = [...enriched]
      .sort((a, b) => (b.telemetry?.engineTempC ?? 0) - (a.telemetry?.engineTempC ?? 0))
      .slice(0, 3);

    structuredResult = {
      intent: 'thermal_diagnostics',
      sqlTarget: 'ClickHouse',
      generatedSql: `SELECT vehicle_id, max(engine_temp_c) AS peak_temp_c\nFROM motorq_telemetry.vehicle_telemetry\nWHERE event_ts >= now64(3) - INTERVAL 24 HOUR\nGROUP BY vehicle_id\nORDER BY peak_temp_c DESC\nLIMIT 5;`,
      answer:
        hotVehicles.length > 0
          ? `Thermal warning: **${hotVehicles.length} vehicle(s)** are running hot (>=95°C): ${hotVehicles
              .map((v) => `${v.name} (${v.telemetry?.engineTempC}°C)`)
              .join(', ')}.`
          : `All vehicles are within normal thermal limits. Highest current temperatures: ${warmest
              .map((v) => `${v.name} at ${v.telemetry?.engineTempC ?? 'N/A'}°C`)
              .join(', ')}.`,
      referencedVehicles: (hotVehicles.length > 0 ? hotVehicles : warmest).map(formatVehicleRef),
    };
  } else {
    // General fleet performance / speed / overview summary
    const activeCount = enriched.filter((v) => v.status === 'active').length;
    const avgSpeed =
      hourlyAggs.length > 0
        ? (
            hourlyAggs.reduce((s, h) => s + h.avgSpeedKmh, 0) / hourlyAggs.length
          ).toFixed(1)
        : '0.0';
    const harshEvents = hourlyAggs.reduce((s, h) => s + h.harshBrakingEvents, 0);
    const fleetLabel =
      fleetId === 'all'
        ? `all ${fleets.length} enterprise fleets`
        : fleets.find((f) => f.id === fleetId)?.name || fleetId;

    structuredResult = {
      intent: 'fleet_overview',
      sqlTarget: 'PostgreSQL + ClickHouse',
      generatedSql: `SELECT toStartOfHour(event_ts) AS hour_bucket,\n       round(avg(speed_kmh), 1) AS avg_speed,\n       sum(harsh_braking) AS harsh_events\nFROM motorq_telemetry.vehicle_telemetry\nWHERE event_ts >= now64(3) - INTERVAL 24 HOUR\nGROUP BY hour_bucket ORDER BY hour_bucket;`,
      answer: `Summary for **${fleetLabel}**: **${activeCount}/${enriched.length}** vehicles are active, 24h average speed is **${avgSpeed} km/h**, with **${harshEvents} harsh braking events** and **${fleetAlerts.length} open alerts**.`,
      referencedVehicles: enriched
        .filter((v) => v.activeAlerts.length > 0 || v.status === 'active')
        .slice(0, 4)
        .map(formatVehicleRef),
    };
  }

  // Optional OpenAI synthesis upgrade when OPENAI_API_KEY is provided
  if (config.openai.apiKey) {
    try {
      const llmAnswer = await synthesizeWithOpenAI({
        question: cleanQuestion,
        structuredResult,
      });
      if (llmAnswer) {
        return {
          ...structuredResult,
          answer: llmAnswer,
          provider: `openai:${config.openai.model}`,
        };
      }
    } catch (err) {
      // Gracefully fall back to deterministic engine on API errors
      console.warn('[AI Copilot] OpenAI fallback triggered:', err.message);
    }
  }

  return {
    ...structuredResult,
    provider: 'built-in-copilot',
  };
}

function formatVehicleRef(vehicle) {
  return {
    id: vehicle.id,
    name: vehicle.name,
    powertrain: vehicle.powertrain,
    status: vehicle.status,
    speedKmh: vehicle.telemetry?.speedKmh ?? null,
    batterySoc: vehicle.telemetry?.batterySoc ?? null,
    fuelPct: vehicle.telemetry?.fuelPct ?? null,
    engineTempC: vehicle.telemetry?.engineTempC ?? null,
    dtcCode: vehicle.telemetry?.dtcCode || null,
  };
}

async function synthesizeWithOpenAI({ question, structuredResult }) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.openai.apiKey}`,
    },
    body: JSON.stringify({
      model: config.openai.model,
      temperature: 0.2,
      max_tokens: 220,
      messages: [
        {
          role: 'system',
          content:
            'You are Motorq FleetPulse AI Copilot. Summarize connected-vehicle telemetry concisely and accurately using only the provided JSON facts.',
        },
        {
          role: 'user',
          content: `Question: ${question}\nFacts: ${JSON.stringify({
            baselineAnswer: structuredResult.answer,
            vehicles: structuredResult.referencedVehicles,
          })}`,
        },
      ],
    }),
  });

  if (!response.ok) return null;
  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || null;
}

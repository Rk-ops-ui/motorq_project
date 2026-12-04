const DTC_CATALOG = {
  P0A7F: 'Hybrid/EV Battery Pack Deterioration',
  P0301: 'Cylinder 1 Misfire Detected',
  U0100: 'Lost Communication With ECM/PCM',
  P0217: 'Engine Coolant Over-Temperature Condition',
  C0035: 'Left Front Wheel Speed Sensor Malfunction',
};

export function describeDtc(code) {
  if (!code) return null;
  return DTC_CATALOG[code] || `Diagnostic Trouble Code ${code}`;
}

/**
 * Evaluates a telemetry sample against active alert rules and DTC fault codes.
 * Returns any newly triggered alerts (deduplicated against unacknowledged alerts).
 */
export function evaluateTelemetryAlerts(point, rules, existingAlerts) {
  const triggered = [];
  const hasActiveAlert = (ruleId, title) =>
    existingAlerts.some(
      (a) =>
        !a.acknowledged &&
        a.vehicleId === point.vehicleId &&
        ((ruleId && a.ruleId === ruleId) || (!ruleId && a.title === title))
    );

  for (const rule of rules) {
    if (!rule.enabled) continue;
    const metricValue = point[rule.metric];
    if (metricValue === null || metricValue === undefined) continue;

    let breached = false;
    if (rule.operator === 'lt' && metricValue < rule.threshold) breached = true;
    if (rule.operator === 'gt' && metricValue > rule.threshold) breached = true;
    if (rule.operator === 'eq' && metricValue === rule.threshold) breached = true;

    if (breached && !hasActiveAlert(rule.id, rule.name)) {
      triggered.push({
        id: `alt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        vehicleId: point.vehicleId,
        ruleId: rule.id,
        severity: rule.severity,
        title: rule.name,
        detail: `${rule.metric} reported ${Number(metricValue).toFixed(1)} (threshold ${rule.operator === 'lt' ? '<' : '>'} ${rule.threshold})`,
        metricValue: Number(metricValue),
        acknowledged: false,
        acknowledgedAt: null,
        createdAt: point.eventTs || new Date().toISOString(),
      });
    }
  }

  if (point.dtcCode && point.dtcCode.trim() !== '') {
    const title = `DTC Fault: ${point.dtcCode}`;
    if (!hasActiveAlert(null, title)) {
      triggered.push({
        id: `alt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        vehicleId: point.vehicleId,
        ruleId: null,
        severity: 'critical',
        title,
        detail: describeDtc(point.dtcCode),
        metricValue: null,
        acknowledged: false,
        acknowledgedAt: null,
        createdAt: point.eventTs || new Date().toISOString(),
      });
    }
  }

  return triggered;
}

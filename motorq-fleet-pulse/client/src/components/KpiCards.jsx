import { Activity, AlertTriangle, BatteryCharging, Gauge, Route, Zap } from 'lucide-react';

export function KpiCards({ kpis, meta }) {
  if (!kpis) return null;

  const cards = [
    {
      label: 'Active Fleet',
      value: `${kpis.activeVehicles} / ${kpis.totalVehicles}`,
      sub: 'Vehicles transmitting live',
      icon: <Activity size={16} color="#14b8a6" />,
    },
    {
      label: 'Avg EV Battery SoC',
      value: kpis.avgBatterySoc !== null ? `${kpis.avgBatterySoc}%` : 'N/A',
      sub: 'Across EV & Hybrid units',
      icon: <BatteryCharging size={16} color="#22c55e" />,
    },
    {
      label: 'Avg Active Speed',
      value: `${kpis.avgActiveSpeedKmh} km/h`,
      sub: 'Moving vehicles telemetry',
      icon: <Gauge size={16} color="#6366f1" />,
    },
    {
      label: 'Open Alerts',
      value: String(kpis.openAlertsCount),
      sub: `${kpis.criticalAlertsCount} critical · ${kpis.recentDtcCount} DTC logs`,
      icon: (
        <AlertTriangle
          size={16}
          color={kpis.criticalAlertsCount > 0 ? '#ef4444' : '#f59e0b'}
        />
      ),
    },
    {
      label: 'Total Fleet Odometer',
      value: `${Number(kpis.totalOdometerKm).toLocaleString()} km`,
      sub: meta
        ? `Query ${meta.queryTimeMs}ms · Cache ${meta.cacheStatus}`
        : 'Aggregated telemetry',
      icon: <Route size={16} color="#38bdf8" />,
      badge: meta ? (
        <span
          className={`pill ${meta.cacheStatus === 'HIT' ? 'pill-live' : 'pill-neutral'}`}
          style={{ marginTop: 6 }}
        >
          <Zap size={11} /> {meta.cacheStatus} ({meta.queryTimeMs}ms)
        </span>
      ) : null,
    },
  ];

  return (
    <div className="kpi-grid">
      {cards.map((card) => (
        <div className="card" key={card.label}>
          <div className="kpi-label">
            <span>{card.label}</span>
            {card.icon}
          </div>
          <div className="kpi-value">{card.value}</div>
          <div className="kpi-sub">{card.sub}</div>
          {card.badge}
        </div>
      ))}
    </div>
  );
}

import { CheckCircle2, Database, Pause, Play, RefreshCw, ShieldAlert } from 'lucide-react';

export function AlertsAndDiagnostics({
  alerts = [],
  diagnostics,
  onAcknowledge,
  onToggleSimulator,
  onSelectVehicle,
  onRefreshDiagnostics,
}) {
  const severityBadge = (sev) => {
    if (sev === 'critical') return <span className="pill pill-danger">Critical</span>;
    if (sev === 'warning') return <span className="pill pill-warn">Warning</span>;
    return <span className="pill pill-neutral">Info</span>;
  };

  return (
    <div className="two-col">
      <div className="card">
        <div className="section-header">
          <div>
            <h2>Active & Historical Fleet Alerts</h2>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Rule engine triggered from ClickHouse stream & stored in PostgreSQL
            </span>
          </div>
          <span className="pill pill-neutral">{alerts.filter((a) => !a.acknowledged).length} open</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 460, overflowY: 'auto' }}>
          {alerts.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', padding: '24px 0', textAlign: 'center' }}>
              No alerts recorded.
            </div>
          ) : (
            alerts.map((alert) => (
              <div
                key={alert.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  opacity: alert.acknowledged ? 0.65 : 1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {severityBadge(alert.severity)}
                    <strong>{alert.title}</strong>
                    <button
                      className="btn btn-sm mono"
                      onClick={() => onSelectVehicle(alert.vehicleId)}
                    >
                      {alert.vehicleName || alert.vehicleId}
                    </button>
                  </div>

                  {!alert.acknowledged ? (
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => onAcknowledge(alert.id)}
                    >
                      <CheckCircle2 size={13} /> Acknowledge
                    </button>
                  ) : (
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Acknowledged
                    </span>
                  )}
                </div>

                <div style={{ marginTop: 6, fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                  {alert.detail}
                </div>
                <div className="mono" style={{ marginTop: 4, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {new Date(alert.createdAt).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="card">
        <div className="section-header">
          <div>
            <h2>Internal Operations & System Diagnostics</h2>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Query cache observability, DB health, and telemetry simulator
            </span>
          </div>
          <button className="btn btn-sm" onClick={onRefreshDiagnostics}>
            <RefreshCw size={13} /> Refresh
          </button>
        </div>

        {diagnostics ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="metric-mini-grid">
              <div className="metric-mini">
                <span>Cache Hit Rate</span>
                <strong className="mono">{diagnostics.cache.hitRatePct}%</strong>
              </div>
              <div className="metric-mini">
                <span>p95 Query Latency</span>
                <strong className="mono">{diagnostics.cache.p95LatencyMs} ms</strong>
              </div>
              <div className="metric-mini">
                <span>SSE Subscribers</span>
                <strong className="mono">{diagnostics.simulator.sseClients}</strong>
              </div>
            </div>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                fontSize: '0.83rem',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <Database size={14} color="#14b8a6" /> Dual-Database Layer ({diagnostics.dataMode})
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>PostgreSQL (OLTP)</span>
                <span className="mono">{diagnostics.databases.postgres}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>ClickHouse (OLAP)</span>
                <span className="mono">{diagnostics.databases.clickhouse}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Telemetry Events Ingested</span>
                <span className="mono">{diagnostics.simulator.totalEventsIngested}</span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                Live Telemetry Simulator ({diagnostics.simulator.intervalMs / 1000}s cadence)
              </span>
              <button className="btn btn-sm" onClick={onToggleSimulator}>
                {diagnostics.simulator.paused ? (
                  <>
                    <Play size={13} color="#22c55e" /> Resume Stream
                  </>
                ) : (
                  <>
                    <Pause size={13} color="#f59e0b" /> Pause Stream
                  </>
                )}
              </button>
            </div>

            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                <ShieldAlert size={14} color="#ef4444" /> Recent DTC Fault Events
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {diagnostics.recentDtcEvents.slice(0, 5).map((d, i) => (
                  <div
                    key={`${d.vehicleId}-${d.eventTs}-${i}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.79rem',
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <span>
                      <strong className="mono">{d.vehicleId}</strong> · {d.dtcCode} ({d.description})
                    </span>
                    <span className="mono" style={{ color: 'var(--text-muted)' }}>
                      {d.engineTempC}°C
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ color: 'var(--text-muted)' }}>Loading diagnostics...</div>
        )}
      </div>
    </div>
  );
}

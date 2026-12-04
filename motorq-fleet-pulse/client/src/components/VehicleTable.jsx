import { ChevronLeft, ChevronRight, Search } from 'lucide-react';

export function VehicleTable({
  vehicles,
  pagination,
  filters,
  onFilterChange,
  onPageChange,
  onSelectVehicle,
}) {
  const healthBadge = (health) => {
    if (health === 'critical') return <span className="pill pill-danger">Critical</span>;
    if (health === 'warning') return <span className="pill pill-warn">Warning</span>;
    return <span className="pill pill-live">Healthy</span>;
  };

  return (
    <div className="card">
      <div className="section-header">
        <div>
          <h2>Connected Vehicle Registry & Live Telemetry</h2>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Click any vehicle row to inspect ClickHouse time-series & DTC diagnostics
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }}
            />
            <input
              className="text-input"
              style={{ paddingLeft: 30, width: 210 }}
              placeholder="Search name, VIN, driver..."
              value={filters.search}
              onChange={(e) => onFilterChange({ search: e.target.value, page: 1 })}
            />
          </div>

          <select
            className="select-input"
            value={filters.powertrain}
            onChange={(e) => onFilterChange({ powertrain: e.target.value, page: 1 })}
          >
            <option value="all">All Powertrains</option>
            <option value="EV">EV</option>
            <option value="Hybrid">Hybrid</option>
            <option value="ICE">ICE</option>
          </select>

          <select
            className="select-input"
            value={filters.status}
            onChange={(e) => onFilterChange({ status: e.target.value, page: 1 })}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="idle">Idle</option>
            <option value="maintenance">Maintenance</option>
          </select>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Vehicle</th>
              <th>Powertrain</th>
              <th>Driver</th>
              <th>Status</th>
              <th>Health</th>
              <th>Speed</th>
              <th>Energy (SoC / Fuel)</th>
              <th>Temp</th>
              <th>Odometer</th>
            </tr>
          </thead>
          <tbody>
            {vehicles.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                  No vehicles match the active filters.
                </td>
              </tr>
            ) : (
              vehicles.map((v) => {
                const t = v.latestTelemetry;
                const energy =
                  v.powertrain === 'ICE'
                    ? `${t?.fuelPct ?? '--'}% Fuel`
                    : `${t?.batterySoc ?? '--'}% SoC`;

                return (
                  <tr
                    key={v.id}
                    className="clickable-row"
                    onClick={() => onSelectVehicle(v.id)}
                  >
                    <td>
                      <div style={{ fontWeight: 600 }}>{v.name}</div>
                      <div className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.73rem' }}>
                        {v.make} {v.model}
                      </div>
                    </td>
                    <td>
                      <span className="pill pill-neutral">{v.powertrain}</span>
                    </td>
                    <td>{v.driverName}</td>
                    <td style={{ textTransform: 'capitalize' }}>{v.status}</td>
                    <td>{healthBadge(v.health)}</td>
                    <td className="mono">{t ? `${t.speedKmh} km/h` : '--'}</td>
                    <td className="mono">{energy}</td>
                    <td
                      className="mono"
                      style={{
                        color: (t?.engineTempC ?? 0) > 100 ? 'var(--danger)' : 'inherit',
                      }}
                    >
                      {t ? `${t.engineTempC}°C` : '--'}
                    </td>
                    <td className="mono">
                      {t ? `${Number(t.odometerKm).toLocaleString()} km` : '--'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 14,
            fontSize: '0.8rem',
            color: 'var(--text-muted)',
          }}
        >
          <span>
            Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} vehicles)
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn btn-sm"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <button
              className="btn btn-sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { AlertOctagon, Flame, BatteryWarning, Cpu, X } from 'lucide-react';
import { api } from '../api.js';
import { TelemetryChart } from './TelemetryChart.jsx';

export function VehicleDrawer({ vehicleId, onClose, onDataMutated }) {
  const [detail, setDetail] = useState(null);
  const [series, setSeries] = useState([]);
  const [windowRange, setWindowRange] = useState('24h');
  const [loading, setLoading] = useState(true);
  const [injecting, setInjecting] = useState(false);

  const loadVehicle = async (win = windowRange) => {
    setLoading(true);
    try {
      const [detailRes, tsRes] = await Promise.all([
        api.getVehicleDetail(vehicleId),
        api.getVehicleTelemetry(vehicleId, win),
      ]);
      setDetail(detailRes);
      setSeries(tsRes.points || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (vehicleId) loadVehicle(windowRange);
  }, [vehicleId, windowRange]);

  if (!vehicleId) return null;

  const handleInjectFault = async (faultType) => {
    setInjecting(true);
    try {
      await api.injectFault(vehicleId, faultType);
      await loadVehicle(windowRange);
      onDataMutated?.();
    } finally {
      setInjecting(false);
    }
  };

  const v = detail?.vehicle;
  const t = detail?.latestTelemetry;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h2 style={{ margin: 0 }}>{v ? v.name : 'Loading vehicle...'}</h2>
            {v && (
              <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {v.make} {v.model} ({v.modelYear}) · VIN <span className="mono">{v.vin}</span>
              </p>
            )}
          </div>
          <button className="btn btn-sm" onClick={onClose} aria-label="Close inspector">
            <X size={16} />
          </button>
        </div>

        {loading && !detail ? (
          <div style={{ color: 'var(--text-muted)' }}>Loading telemetry from repository...</div>
        ) : (
          <>
            <div className="metric-mini-grid">
              <div className="metric-mini">
                <span>Speed</span>
                <strong className="mono">{t ? `${t.speedKmh} km/h` : '--'}</strong>
              </div>
              <div className="metric-mini">
                <span>{v?.powertrain === 'ICE' ? 'Fuel Level' : 'Battery SoC'}</span>
                <strong className="mono">
                  {v?.powertrain === 'ICE'
                    ? `${t?.fuelPct ?? '--'}%`
                    : `${t?.batterySoc ?? '--'}%`}
                </strong>
              </div>
              <div className="metric-mini">
                <span>Thermal</span>
                <strong
                  className="mono"
                  style={{ color: (t?.engineTempC ?? 0) > 100 ? 'var(--danger)' : 'inherit' }}
                >
                  {t ? `${t.engineTempC}°C` : '--'}
                </strong>
              </div>
              <div className="metric-mini">
                <span>Odometer</span>
                <strong className="mono">{t ? `${Number(t.odometerKm).toLocaleString()} km` : '--'}</strong>
              </div>
              <div className="metric-mini">
                <span>Driver</span>
                <strong>{v?.driverName}</strong>
              </div>
              <div className="metric-mini">
                <span>GPS Coordinates</span>
                <strong className="mono" style={{ fontSize: '0.82rem' }}>
                  {t ? `${t.latitude}, ${t.longitude}` : '--'}
                </strong>
              </div>
            </div>

            <div className="card" style={{ padding: 14 }}>
              <div className="section-header" style={{ marginBottom: 8 }}>
                <h3>ClickHouse Time-Series Telemetry</h3>
                <div style={{ display: 'flex', gap: 6 }}>
                  {['24h', '72h', '7d'].map((w) => (
                    <button
                      key={w}
                      className={`btn btn-sm ${windowRange === w ? 'btn-primary' : ''}`}
                      onClick={() => setWindowRange(w)}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
              <TelemetryChart
                data={series}
                xKey="eventTs"
                primaryKey="speedKmh"
                primaryLabel="Speed (km/h)"
                secondaryKey={v?.powertrain === 'ICE' ? 'engineTempC' : 'batterySoc'}
                secondaryLabel={v?.powertrain === 'ICE' ? 'Engine Temp (°C)' : 'Battery SoC (%)'}
                secondaryColor={v?.powertrain === 'ICE' ? '#f59e0b' : '#22c55e'}
                height={190}
              />
            </div>

            <div className="card" style={{ padding: 14 }}>
              <div className="section-header" style={{ marginBottom: 10 }}>
                <h3>Fault Injection Simulator (QA / RCA Demo)</h3>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-sm"
                  disabled={injecting}
                  onClick={() => handleInjectFault('overheat')}
                >
                  <Flame size={14} color="#ef4444" /> Trigger Overheat
                </button>
                {v?.powertrain !== 'ICE' && (
                  <button
                    className="btn btn-sm"
                    disabled={injecting}
                    onClick={() => handleInjectFault('low_battery')}
                  >
                    <BatteryWarning size={14} color="#f59e0b" /> Trigger Low SoC
                  </button>
                )}
                <button
                  className="btn btn-sm"
                  disabled={injecting}
                  onClick={() => handleInjectFault('dtc_fault')}
                >
                  <Cpu size={14} color="#6366f1" /> Inject DTC U0100
                </button>
              </div>
            </div>

            <div className="card" style={{ padding: 14 }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem' }}>
                DTC Fault History & Alerts ({detail?.alerts?.length || 0})
              </h3>
              {detail?.dtcHistory?.length === 0 && detail?.alerts?.length === 0 ? (
                <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                  No diagnostic faults or alerts recorded for this vehicle.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {detail?.dtcHistory?.map((d, i) => (
                    <div
                      key={`${d.eventTs}-${i}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border)',
                        fontSize: '0.82rem',
                      }}
                    >
                      <div>
                        <span className="pill pill-danger" style={{ marginRight: 8 }}>
                          <AlertOctagon size={11} /> {d.dtcCode}
                        </span>
                        {d.description}
                      </div>
                      <span className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.73rem' }}>
                        {new Date(d.eventTs).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                  {detail?.alerts?.map((a) => (
                    <div
                      key={a.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border)',
                        fontSize: '0.82rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>{a.title}</strong>
                        <span className={`pill ${a.acknowledged ? 'pill-neutral' : 'pill-warn'}`}>
                          {a.acknowledged ? 'Acknowledged' : a.severity}
                        </span>
                      </div>
                      <div style={{ color: 'var(--text-muted)', marginTop: 3 }}>{a.detail}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

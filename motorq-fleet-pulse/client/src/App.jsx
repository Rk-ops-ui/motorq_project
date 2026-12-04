import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Car,
  LayoutDashboard,
  Radio,
} from 'lucide-react';
import { api, subscribeTelemetryStream } from './api.js';
import { KpiCards } from './components/KpiCards.jsx';
import { TelemetryChart } from './components/TelemetryChart.jsx';
import { VehicleTable } from './components/VehicleTable.jsx';
import { VehicleDrawer } from './components/VehicleDrawer.jsx';
import { AlertsAndDiagnostics } from './components/AlertsAndDiagnostics.jsx';
import { AiCopilotPanel } from './components/AiCopilotPanel.jsx';

export function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [fleets, setFleets] = useState([]);
  const [selectedFleet, setSelectedFleet] = useState('all');
  const [windowHours, setWindowHours] = useState(24);
  const [overview, setOverview] = useState(null);
  const [vehiclesData, setVehiclesData] = useState({ items: [], pagination: null });
  const [filters, setFilters] = useState({
    powertrain: 'all',
    status: 'all',
    search: '',
    page: 1,
  });
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [alerts, setAlerts] = useState([]);
  const [diagnostics, setDiagnostics] = useState(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState(null);
  const [streamStatus, setStreamStatus] = useState('connecting');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filters.search), 220);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const loadFleets = useCallback(async () => {
    const res = await api.getFleets();
    setFleets(res.fleets || []);
  }, []);

  const loadOverview = useCallback(async () => {
    const res = await api.getOverview(selectedFleet, windowHours);
    setOverview(res);
  }, [selectedFleet, windowHours]);

  const loadVehicles = useCallback(async () => {
    const res = await api.getVehicles({
      fleetId: selectedFleet,
      powertrain: filters.powertrain,
      status: filters.status,
      search: debouncedSearch,
      page: filters.page,
      limit: 8,
    });
    setVehiclesData(res);
  }, [selectedFleet, filters.powertrain, filters.status, debouncedSearch, filters.page]);

  const loadAlerts = useCallback(async () => {
    const res = await api.getAlerts('all');
    setAlerts(res.alerts || []);
  }, []);

  const loadDiagnostics = useCallback(async () => {
    const res = await api.getDiagnostics();
    setDiagnostics(res);
  }, []);

  useEffect(() => {
    loadFleets();
  }, [loadFleets]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadVehicles();
  }, [loadVehicles]);

  useEffect(() => {
    loadAlerts();
    loadDiagnostics();
  }, [loadAlerts, loadDiagnostics]);

  // Live SSE updates: patch vehicle rows in-place without flashing or full re-fetches
  useEffect(() => {
    const unsubscribe = subscribeTelemetryStream({
      onStatus: setStreamStatus,
      onTelemetry: (updates) => {
        const byId = new Map(updates.map((u) => [u.vehicleId, u]));
        setVehiclesData((prev) => ({
          ...prev,
          items: prev.items.map((v) =>
            byId.has(v.id) ? { ...v, latestTelemetry: byId.get(v.id) } : v
          ),
        }));
      },
      onAlert: () => {
        loadAlerts();
        loadOverview();
      },
    });
    return unsubscribe;
  }, [loadAlerts, loadOverview]);

  const handleAcknowledge = async (alertId) => {
    await api.acknowledgeAlert(alertId);
    await Promise.all([loadAlerts(), loadOverview(), loadVehicles()]);
  };

  const handleToggleSimulator = async () => {
    await api.toggleSimulator();
    await loadDiagnostics();
  };

  const openAlertsCount = alerts.filter((a) => !a.acknowledged).length;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Car size={20} />
          </div>
          <div>
            <h1>Motorq FleetPulse</h1>
            <p>Connected Vehicle Analytics & AI Copilot · React + Express + PostgreSQL + ClickHouse</p>
          </div>
        </div>

        <div className="topbar-controls">
          <select
            className="select-input"
            value={selectedFleet}
            onChange={(e) => {
              setSelectedFleet(e.target.value);
              setFilters((f) => ({ ...f, page: 1 }));
            }}
          >
            <option value="all">All Enterprise Fleets</option>
            {fleets.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <select
            className="select-input"
            value={windowHours}
            onChange={(e) => setWindowHours(Number(e.target.value))}
          >
            <option value={24}>Last 24h</option>
            <option value={72}>Last 72h</option>
          </select>

          <span className={`pill ${streamStatus === 'live' ? 'pill-live' : 'pill-warn'}`}>
            <span className="pulse-dot" />
            <Radio size={12} />
            {streamStatus === 'live' ? 'SSE Live Stream' : 'Connecting...'}
          </span>
        </div>
      </header>

      <main className="main-content">
        <nav className="tabs">
          <button
            className={`tab-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <LayoutDashboard size={15} /> Fleet Overview
          </button>
          <button
            className={`tab-btn ${activeTab === 'operations' ? 'active' : ''}`}
            onClick={() => setActiveTab('operations')}
          >
            <AlertTriangle size={15} /> Alerts & Diagnostics
            {openAlertsCount > 0 && (
              <span className="pill pill-danger" style={{ padding: '2px 7px', fontSize: '0.7rem' }}>
                {openAlertsCount}
              </span>
            )}
          </button>
          <button
            className={`tab-btn ${activeTab === 'copilot' ? 'active' : ''}`}
            onClick={() => setActiveTab('copilot')}
          >
            <Bot size={15} /> AI Fleet Copilot
          </button>
        </nav>

        <KpiCards kpis={overview?.kpis} meta={overview?.meta} />

        {activeTab === 'dashboard' && (
          <>
            <div className="card">
              <div className="section-header">
                <div>
                  <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Activity size={17} color="#14b8a6" /> Fleet Telemetry Rollup (Hourly ClickHouse Aggregation)
                  </h2>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Hover chart points to inspect fleet speed & thermal trends
                  </span>
                </div>
              </div>
              <TelemetryChart
                data={overview?.hourlySeries || []}
                xKey="hourBucket"
                primaryKey="avgSpeedKmh"
                primaryLabel="Avg Fleet Speed (km/h)"
                secondaryKey="avgTempC"
                secondaryLabel="Avg Thermal (°C)"
              />
            </div>

            <VehicleTable
              vehicles={vehiclesData.items}
              pagination={vehiclesData.pagination}
              filters={filters}
              onFilterChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
              onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))}
              onSelectVehicle={setSelectedVehicleId}
            />
          </>
        )}

        {activeTab === 'operations' && (
          <AlertsAndDiagnostics
            alerts={alerts}
            diagnostics={diagnostics}
            onAcknowledge={handleAcknowledge}
            onToggleSimulator={handleToggleSimulator}
            onSelectVehicle={setSelectedVehicleId}
            onRefreshDiagnostics={loadDiagnostics}
          />
        )}

        {activeTab === 'copilot' && (
          <AiCopilotPanel
            fleetId={selectedFleet}
            onSelectVehicle={setSelectedVehicleId}
          />
        )}
      </main>

      <VehicleDrawer
        vehicleId={selectedVehicleId}
        onClose={() => setSelectedVehicleId(null)}
        onDataMutated={() => {
          loadAlerts();
          loadOverview();
          loadVehicles();
          loadDiagnostics();
        }}
      />
    </div>
  );
}

export default App;

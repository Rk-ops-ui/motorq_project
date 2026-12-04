const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getFleets: () => request('/fleets'),
  getOverview: (fleetId = 'all', windowHours = 24) =>
    request(`/overview?fleetId=${encodeURIComponent(fleetId)}&windowHours=${windowHours}`),
  getVehicles: ({ fleetId = 'all', powertrain = 'all', status = 'all', search = '', page = 1, limit = 8 } = {}) => {
    const params = new URLSearchParams({
      fleetId,
      powertrain,
      status,
      search,
      page: String(page),
      limit: String(limit),
    });
    return request(`/vehicles?${params.toString()}`);
  },
  getVehicleDetail: (id) => request(`/vehicles/${encodeURIComponent(id)}`),
  getVehicleTelemetry: (id, window = '24h') =>
    request(`/vehicles/${encodeURIComponent(id)}/telemetry?window=${encodeURIComponent(window)}`),
  getAlerts: (acknowledged = 'all') =>
    request(`/alerts?acknowledged=${encodeURIComponent(acknowledged)}`),
  acknowledgeAlert: (id) =>
    request(`/alerts/${encodeURIComponent(id)}/acknowledge`, { method: 'PATCH' }),
  getDiagnostics: () => request('/diagnostics'),
  toggleSimulator: () => request('/simulator/toggle', { method: 'POST' }),
  injectFault: (vehicleId, faultType) =>
    request('/simulator/fault', {
      method: 'POST',
      body: JSON.stringify({ vehicleId, faultType }),
    }),
  askCopilot: (question, fleetId = 'all') =>
    request('/ai/query', {
      method: 'POST',
      body: JSON.stringify({ question, fleetId }),
    }),
};

export function subscribeTelemetryStream({ onTelemetry, onAlert, onStatus }) {
  const source = new EventSource(`${API_BASE}/telemetry/stream`);
  source.addEventListener('connected', () => onStatus?.('live'));
  source.addEventListener('telemetry', (e) => {
    try {
      onTelemetry?.(JSON.parse(e.data));
    } catch {
      // ignore malformed frame
    }
  });
  source.addEventListener('alert', (e) => {
    try {
      onAlert?.(JSON.parse(e.data));
    } catch {
      // ignore malformed frame
    }
  });
  source.onerror = () => onStatus?.('reconnecting');
  return () => source.close();
}

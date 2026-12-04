export const INITIAL_FLEETS = [
  {
    id: 'fleet-blr-ev',
    name: 'Bengaluru Metro EV Logistics',
    region: 'ap-south-1 (Bengaluru)',
    customerTier: 'Enterprise',
  },
  {
    id: 'fleet-del-cargo',
    name: 'North Express Cargo Fleet',
    region: 'ap-south-1 (Delhi NCR)',
    customerTier: 'Enterprise',
  },
];

export const INITIAL_VEHICLES = [
  { id: 'veh-101', fleetId: 'fleet-blr-ev', vin: '1M8GDM9AXKP042101', name: 'BLR-EV-01', make: 'Tata', model: 'Ace EV', modelYear: 2025, powertrain: 'EV', driverName: 'Aarav Sharma', status: 'active', baseLat: 12.9716, baseLng: 77.5946 },
  { id: 'veh-102', fleetId: 'fleet-blr-ev', vin: '1M8GDM9AXKP042102', name: 'BLR-EV-02', make: 'Tata', model: 'Ace EV', modelYear: 2025, powertrain: 'EV', driverName: 'Diya Nair', status: 'active', baseLat: 12.9352, baseLng: 77.6245 },
  { id: 'veh-103', fleetId: 'fleet-blr-ev', vin: '1M8GDM9AXKP042103', name: 'BLR-EV-03', make: 'Mahindra', model: 'Treo Zor', modelYear: 2024, powertrain: 'EV', driverName: 'Rohan Verma', status: 'active', baseLat: 12.9698, baseLng: 77.7499 },
  { id: 'veh-104', fleetId: 'fleet-blr-ev', vin: '1M8GDM9AXKP042104', name: 'BLR-EV-04', make: 'BYD', model: 'T3 Cargo', modelYear: 2025, powertrain: 'EV', driverName: 'Priya Menon', status: 'idle', baseLat: 13.0285, baseLng: 77.5409 },
  { id: 'veh-105', fleetId: 'fleet-blr-ev', vin: '1M8GDM9AXKP042105', name: 'BLR-EV-05', make: 'BYD', model: 'T3 Cargo', modelYear: 2025, powertrain: 'EV', driverName: 'Vikram Rao', status: 'maintenance', baseLat: 12.9141, baseLng: 77.6412 },
  { id: 'veh-106', fleetId: 'fleet-blr-ev', vin: '1M8GDM9AXKP042106', name: 'BLR-EV-06', make: 'Hyundai', model: 'Ioniq 5 Fleet', modelYear: 2025, powertrain: 'EV', driverName: 'Sneha Kulkarni', status: 'active', baseLat: 12.9912, baseLng: 77.6621 },
  { id: 'veh-201', fleetId: 'fleet-del-cargo', vin: '2T2BZMCA8KC189201', name: 'DEL-HYB-01', make: 'Toyota', model: 'Hilux Hybrid', modelYear: 2025, powertrain: 'Hybrid', driverName: 'Kabir Singh', status: 'active', baseLat: 28.6139, baseLng: 77.209 },
  { id: 'veh-202', fleetId: 'fleet-del-cargo', vin: '2T2BZMCA8KC189202', name: 'DEL-ICE-02', make: 'Ashok Leyland', model: 'Dost+', modelYear: 2024, powertrain: 'ICE', driverName: 'Manoj Tiwari', status: 'active', baseLat: 28.5355, baseLng: 77.391 },
  { id: 'veh-203', fleetId: 'fleet-del-cargo', vin: '2T2BZMCA8KC189203', name: 'DEL-ICE-03', make: 'Eicher', model: 'Pro 2049', modelYear: 2024, powertrain: 'ICE', driverName: 'Suresh Yadav', status: 'active', baseLat: 28.4595, baseLng: 77.0266 },
  { id: 'veh-204', fleetId: 'fleet-del-cargo', vin: '2T2BZMCA8KC189204', name: 'DEL-HYB-04', make: 'Toyota', model: 'Innova HyCross', modelYear: 2025, powertrain: 'Hybrid', driverName: 'Ananya Gupta', status: 'idle', baseLat: 28.6692, baseLng: 77.4538 },
  { id: 'veh-205', fleetId: 'fleet-del-cargo', vin: '2T2BZMCA8KC189205', name: 'DEL-EV-05', make: 'Switch', model: 'IeV4', modelYear: 2025, powertrain: 'EV', driverName: 'Karan Malhotra', status: 'active', baseLat: 28.5672, baseLng: 77.3219 },
  { id: 'veh-206', fleetId: 'fleet-del-cargo', vin: '2T2BZMCA8KC189206', name: 'DEL-ICE-06', make: 'Eicher', model: 'Pro 2049', modelYear: 2023, powertrain: 'ICE', driverName: 'Deepak Joshi', status: 'maintenance', baseLat: 28.7041, baseLng: 77.1025 },
];

export const INITIAL_ALERT_RULES = [
  { id: 'rule-low-soc', name: 'Low Battery SoC', metric: 'batterySoc', operator: 'lt', threshold: 20, severity: 'critical', enabled: true },
  { id: 'rule-high-temp', name: 'High Thermal Reading', metric: 'engineTempC', operator: 'gt', threshold: 102, severity: 'critical', enabled: true },
  { id: 'rule-overspeed', name: 'Fleet Speed Limit Exceeded', metric: 'speedKmh', operator: 'gt', threshold: 85, severity: 'warning', enabled: true },
  { id: 'rule-low-fuel', name: 'Low Fuel Level', metric: 'fuelPct', operator: 'lt', threshold: 15, severity: 'warning', enabled: true },
];

function seededNoise(seed) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates 72 hours of 30-minute telemetry points per vehicle (144 points * 12 = 1,728 rows)
 * so ClickHouse-style aggregations & time-series charts render rich historical data immediately.
 */
export function generateSeedTelemetry(nowMs = Date.now()) {
  const points = [];
  const stepMs = 30 * 60 * 1000;
  const totalSteps = 144; // 72 hours

  INITIAL_VEHICLES.forEach((vehicle, vIdx) => {
    let odometer = 14200 + vIdx * 3450;
    let soc = vehicle.powertrain === 'ICE' ? null : 78 - (vIdx % 4) * 11;
    let fuel = vehicle.powertrain === 'EV' ? null : 82 - (vIdx % 3) * 14;

    for (let step = totalSteps - 1; step >= 0; step -= 1) {
      const tsMs = nowMs - step * stepMs;
      const date = new Date(tsMs);
      const hour = date.getHours();
      const noise = seededNoise(vIdx * 500 + step);
      const isDaytime = hour >= 7 && hour <= 21;

      let speed = 0;
      if (vehicle.status === 'active') {
        speed = isDaytime ? 28 + noise * 42 : noise > 0.7 ? 18 + noise * 22 : 0;
      } else if (vehicle.status === 'idle' && step > 6) {
        speed = isDaytime && noise > 0.55 ? 20 + noise * 25 : 0;
      }

      // Latest readings showcase realistic actionable fleet conditions
      if (step === 0 && vehicle.id === 'veh-103') {
        soc = 16.4; // Triggers Low Battery SoC critical alert
      } else if (soc !== null) {
        if (speed > 0) {
          soc = Math.max(14, soc - (speed * 0.045));
        } else if (hour >= 22 || hour <= 5) {
          soc = Math.min(96, soc + 6.5);
        }
      }

      if (fuel !== null) {
        if (speed > 0) {
          fuel = Math.max(12, fuel - speed * 0.032);
        } else if (fuel < 22 && noise > 0.6) {
          fuel = 88;
        }
      }

      odometer += speed * 0.5;

      let engineTempC =
        vehicle.powertrain === 'EV'
          ? 34 + speed * 0.28 + noise * 6
          : 76 + speed * 0.25 + noise * 8;

      let dtcCode = '';
      if (vehicle.id === 'veh-105' && step <= 3) {
        dtcCode = 'P0A7F';
        engineTempC = 61.5;
      } else if (vehicle.id === 'veh-206' && step <= 2) {
        dtcCode = 'P0217';
        engineTempC = 107.4;
      } else if (vehicle.id === 'veh-202' && step === 0) {
        speed = 89.2; // Slight overspeed warning
      }

      const harshBraking = speed > 55 && noise > 0.91 ? 1 : 0;

      points.push({
        eventTs: date.toISOString(),
        fleetId: vehicle.fleetId,
        vehicleId: vehicle.id,
        powertrain: vehicle.powertrain,
        speedKmh: Number(speed.toFixed(1)),
        batterySoc: soc === null ? null : Number(soc.toFixed(1)),
        fuelPct: fuel === null ? null : Number(fuel.toFixed(1)),
        engineTempC: Number(engineTempC.toFixed(1)),
        odometerKm: Number(odometer.toFixed(1)),
        latitude: Number((vehicle.baseLat + (noise - 0.5) * 0.04).toFixed(5)),
        longitude: Number((vehicle.baseLng + (seededNoise(step + vIdx) - 0.5) * 0.04).toFixed(5)),
        dtcCode,
        harshBraking,
      });
    }
  });

  return points.sort((a, b) => new Date(a.eventTs) - new Date(b.eventTs));
}

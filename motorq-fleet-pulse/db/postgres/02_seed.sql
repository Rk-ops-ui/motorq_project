-- Seed Fleets, Vehicles, and Alert Rules for PostgreSQL

INSERT INTO fleets (id, name, region, customer_tier) VALUES
    ('fleet-blr-ev', 'Bengaluru Metro EV Logistics', 'ap-south-1 (Bengaluru)', 'Enterprise'),
    ('fleet-del-cargo', 'North Express Cargo Fleet', 'ap-south-1 (Delhi NCR)', 'Enterprise')
ON CONFLICT (id) DO NOTHING;

INSERT INTO vehicles (id, fleet_id, vin, name, make, model, model_year, powertrain, driver_name, status) VALUES
    ('veh-101', 'fleet-blr-ev', '1M8GDM9AXKP042101', 'BLR-EV-01', 'Tata', 'Ace EV', 2025, 'EV', 'Aarav Sharma', 'active'),
    ('veh-102', 'fleet-blr-ev', '1M8GDM9AXKP042102', 'BLR-EV-02', 'Tata', 'Ace EV', 2025, 'EV', 'Diya Nair', 'active'),
    ('veh-103', 'fleet-blr-ev', '1M8GDM9AXKP042103', 'BLR-EV-03', 'Mahindra', 'Treo Zor', 2024, 'EV', 'Rohan Verma', 'active'),
    ('veh-104', 'fleet-blr-ev', '1M8GDM9AXKP042104', 'BLR-EV-04', 'BYD', 'T3 Cargo', 2025, 'EV', 'Priya Menon', 'idle'),
    ('veh-105', 'fleet-blr-ev', '1M8GDM9AXKP042105', 'BLR-EV-05', 'BYD', 'T3 Cargo', 2025, 'EV', 'Vikram Rao', 'maintenance'),
    ('veh-106', 'fleet-blr-ev', '1M8GDM9AXKP042106', 'BLR-EV-06', 'Hyundai', 'Ioniq 5 Fleet', 2025, 'EV', 'Sneha Kulkarni', 'active'),
    ('veh-201', 'fleet-del-cargo', '2T2BZMCA8KC189201', 'DEL-HYB-01', 'Toyota', 'Hilux Hybrid', 2025, 'Hybrid', 'Kabir Singh', 'active'),
    ('veh-202', 'fleet-del-cargo', '2T2BZMCA8KC189202', 'DEL-ICE-02', 'Ashok Leyland', 'Dost+', 2024, 'ICE', 'Manoj Tiwari', 'active'),
    ('veh-203', 'fleet-del-cargo', '2T2BZMCA8KC189203', 'DEL-ICE-03', 'Eicher', 'Pro 2049', 2024, 'ICE', 'Suresh Yadav', 'active'),
    ('veh-204', 'fleet-del-cargo', '2T2BZMCA8KC189204', 'DEL-HYB-04', 'Toyota', 'Innova HyCross', 2025, 'Hybrid', 'Ananya Gupta', 'idle'),
    ('veh-205', 'fleet-del-cargo', '2T2BZMCA8KC189205', 'DEL-EV-05', 'Switch', 'IeV4', 2025, 'EV', 'Karan Malhotra', 'active'),
    ('veh-206', 'fleet-del-cargo', '2T2BZMCA8KC189206', 'DEL-ICE-06', 'Eicher', 'Pro 2049', 2023, 'ICE', 'Deepak Joshi', 'maintenance')
ON CONFLICT (id) DO NOTHING;

INSERT INTO alert_rules (id, name, metric, operator, threshold, severity, enabled) VALUES
    ('rule-low-soc', 'Low Battery SoC', 'battery_soc', 'lt', 20, 'critical', TRUE),
    ('rule-high-temp', 'High Thermal Reading', 'engine_temp_c', 'gt', 102, 'critical', TRUE),
    ('rule-overspeed', 'Fleet Speed Limit Exceeded', 'speed_kmh', 'gt', 85, 'warning', TRUE),
    ('rule-low-fuel', 'Low Fuel Level', 'fuel_pct', 'lt', 15, 'warning', TRUE)
ON CONFLICT (id) DO NOTHING;

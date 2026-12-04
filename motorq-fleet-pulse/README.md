# Motorq FleetPulse — Connected Vehicle Analytics & AI Copilot

A full-stack connected-vehicle fleet intelligence platform built with **JavaScript (ES6+), React, Node.js, Express, PostgreSQL, and ClickHouse**, tailored to enterprise mobility workflows.

---

## Architecture Overview

```mermaid
flowchart LR
    UI["React + Vite Dashboard"] -->|"REST + SSE (/api/*)"| API["Express API + TTL Cache"]
    API -->|"OLTP: Fleets, Vehicles, Alerts"| PG["PostgreSQL 16"]
    API -->|"OLAP: Time-Series Telemetry & DTCs"| CH["ClickHouse (MergeTree + Rollups)"]
    API -->|"Natural Language -> SQL + Insights"| AI["AI Fleet Copilot"]
    SIM["Telemetry Simulator / Ingestion"] -->|"Stream & Alert Evaluation"| API
```

### Why PostgreSQL + ClickHouse?
- **PostgreSQL (OLTP)** stores relational fleet metadata, vehicle registry (VINs, drivers, powertrain, status), alert thresholds, and alert acknowledgment state where transactional integrity and foreign keys matter.
- **ClickHouse (OLAP)** stores append-only time-series telemetry (`MergeTree` partitioned by month, ordered by `(fleet_id, vehicle_id, event_ts)`) plus a `SummingMergeTree` materialized view for sub-second fleet-wide hourly aggregations.
- **Dual-Mode Repository Pattern**: Runs immediately in zero-setup `memory` mode (`DATA_MODE=memory`) with 12 seeded vehicles, 72 hours of telemetry, and live Server-Sent Events (SSE) ticks—or switches seamlessly to live `postgres_clickhouse` mode via Docker Compose.

---

## Key Features Mapped to Connected-Vehicle Workflows

1. **Fleet Overview & Time-Series Analytics (Customer-Facing UI)**
   - Live KPIs (Active Fleet, Avg EV Battery SoC, Avg Active Speed, Open Alerts, Total Odometer)
   - Interactive hourly telemetry rollup chart and searchable, filterable, paginated vehicle registry (`EV` / `Hybrid` / `ICE`).
2. **System Optimization & Observability**
   - In-memory TTL query cache (`X-Cache: HIT|MISS`, `X-Query-Time-Ms`) with automatic prefix invalidation on telemetry ingestion or alert acknowledgment.
   - Live Server-Sent Events (`/api/telemetry/stream`) patching vehicle telemetry rows in place without full-table re-fetches, plus debounced search.
3. **Internal Tooling, Alerting & Root-Cause Diagnostics**
   - Automated rule evaluation (`Low Battery SoC < 20%`, `Thermal > 102°C`, `Overspeed > 85 km/h`, `DTC Fault Codes`).
   - Vehicle Telemetry Inspector drawer with `24h / 72h / 7d` history, DTC catalog decoding (`P0A7F`, `P0217`, `U0100`), and a **Fault Injection Simulator** to test alerting end-to-end.
   - Internal Diagnostics panel tracking cache hit rate, p95 latency, SSE subscribers, and database connectivity.
4. **AI Fleet Copilot (Modern AI Integration)**
   - Conversational assistant answering questions like *"Which EVs have battery below 25%?"* or *"Show active fault codes"*.
   - Displays the generated **ClickHouse / PostgreSQL SQL preview** and clickable vehicle citations. Works offline out-of-the-box and optionally upgrades response synthesis with `OPENAI_API_KEY`.

---

## Quick Start (Zero External Dependencies)

```bash
# 1. Install dependencies
npm install

# 2. Run automated unit & API integration tests
npm test

# 3. Start Express API (port 4000) + React Vite UI (port 5173)
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## Running with Live PostgreSQL + ClickHouse (Docker)

```bash
# 1. Start PostgreSQL and ClickHouse
docker compose up -d

# 2. Copy env file and set DATA_MODE=postgres_clickhouse
cp .env.example .env

# 3. Seed PostgreSQL + ClickHouse schemas and 72h telemetry history
npm run seed --workspace=server

# 4. Start the app
npm run dev
```

---

## API Reference

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health, DB connectivity, cache & simulator status |
| `GET` | `/api/fleets` | List fleet organizations |
| `GET` | `/api/overview` | Cached KPI summary & hourly ClickHouse rollup series |
| `GET` | `/api/vehicles` | Filtered, paginated vehicle list enriched with latest telemetry |
| `GET` | `/api/vehicles/:id` | Vehicle metadata, alerts, and decoded DTC history |
| `GET` | `/api/vehicles/:id/telemetry` | Vehicle time-series (`24h`, `72h`, `7d`) |
| `POST` | `/api/telemetry` | Ingest telemetry event, evaluate alerts, broadcast SSE |
| `GET` | `/api/telemetry/stream` | Server-Sent Events real-time telemetry & alert stream |
| `GET` | `/api/alerts` | List active/acknowledged alerts |
| `PATCH` | `/api/alerts/:id/acknowledge` | Acknowledge an alert |
| `GET` | `/api/diagnostics` | Internal cache hit-rate, p95 latency, and DTC logs |
| `POST` | `/api/simulator/toggle` | Pause/resume live telemetry simulator |
| `POST` | `/api/simulator/fault` | Inject synthetic overheat, low SoC, or DTC anomaly |
| `POST` | `/api/ai/query` | Natural-language Fleet Copilot with SQL preview |

---

## Project Structure

```text
motorq-fleet-pulse/
├── client/                  # React + Vite frontend
│   └── src/
│       ├── api.js           # REST client + SSE stream subscriber
│       ├── App.jsx          # Main dashboard shell & live state sync
│       └── components/      # KpiCards, TelemetryChart, VehicleTable, VehicleDrawer, AlertsAndDiagnostics, AiCopilotPanel
├── server/                  # Node.js + Express backend
│   ├── src/
│   │   ├── db/              # Seed fleet/vehicle/72h telemetry generator
│   │   ├── repositories/    # MemoryStore, PostgresRepo, ClickHouseRepo, DualDatabaseStore facade
│   │   ├── routes/          # REST + SSE Express router
│   │   ├── services/        # Alert evaluator, Telemetry simulator, AI Copilot
│   │   └── utils/           # TTL query cache with latency metrics
│   └── tests/               # Node test runner unit & HTTP integration tests
├── db/
│   ├── postgres/            # OLTP schema & seed SQL
│   └── clickhouse/          # MergeTree telemetry schema & SummingMergeTree rollup view
└── docker-compose.yml       # PostgreSQL 16 + ClickHouse 24.8 local stack
```

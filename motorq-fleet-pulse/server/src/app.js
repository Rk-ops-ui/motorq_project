import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { createDataStore } from './repositories/index.js';
import { TtlCache } from './utils/ttlCache.js';
import { TelemetrySimulator } from './services/telemetrySimulator.js';
import { createApiRouter } from './routes/api.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(options = {}) {
  const dataMode = options.dataMode || config.dataMode;
  const { store, mode } = createDataStore(dataMode);
  const cache = new TtlCache(options.cacheTtlMs ?? config.cacheTtlMs);
  const simulator = new TelemetrySimulator(
    store,
    cache,
    options.simulatorIntervalMs ?? config.simulatorIntervalMs
  );

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createApiRouter({ store, cache, simulator, dataMode: mode }));

  // Serve built React app in production if present
  const clientDist = path.resolve(__dirname, '../../client/dist');
  app.use(express.static(clientDist));

  app.use((err, _req, res, _next) => {
    console.error('[API Error]', err);
    res.status(err.status || 500).json({
      error: err.message || 'Internal Server Error',
    });
  });

  return { app, store, cache, simulator, dataMode: mode };
}

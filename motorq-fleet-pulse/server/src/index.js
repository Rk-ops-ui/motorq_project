import { config } from './config.js';
import { createApp } from './app.js';
import { ensureDatabasesInitialized } from './db/bootstrapDatabases.js';

async function startServer() {
  if (config.dataMode === 'postgres_clickhouse') {
    await ensureDatabasesInitialized();
  }

  const { app, simulator, dataMode } = createApp();
  simulator.start();

  app.listen(config.port, () => {
    console.log(
      `[Motorq FleetPulse API] listening on http://localhost:${config.port} (dataMode=${dataMode})`
    );
  });
}

startServer().catch((err) => {
  console.error('[Motorq FleetPulse API] Startup failed:', err);
  process.exit(1);
});

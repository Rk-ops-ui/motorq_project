import { config } from './config.js';
import { createApp } from './app.js';

const { app, simulator, dataMode } = createApp();

simulator.start();

app.listen(config.port, () => {
  console.log(
    `[Motorq FleetPulse API] listening on http://localhost:${config.port} (dataMode=${dataMode})`
  );
});

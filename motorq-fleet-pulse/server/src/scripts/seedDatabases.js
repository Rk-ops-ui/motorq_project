import { ensureDatabasesInitialized } from '../db/bootstrapDatabases.js';

ensureDatabasesInitialized().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});

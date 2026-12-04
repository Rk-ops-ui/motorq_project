import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const pgConnectionString = process.env.DATABASE_URL || process.env.PG_CONNECTION_STRING || '';
const usePgSsl =
  process.env.PG_SSL === 'true' ||
  pgConnectionString.includes('sslmode=require') ||
  pgConnectionString.includes('neon.tech') ||
  pgConnectionString.includes('supabase.co');

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  dataMode: process.env.DATA_MODE || 'memory', // 'memory' | 'postgres_clickhouse'
  pg: pgConnectionString
    ? {
        connectionString: pgConnectionString,
        ssl: usePgSsl ? { rejectUnauthorized: false } : false,
      }
    : {
        host: process.env.PG_HOST || 'localhost',
        port: Number(process.env.PG_PORT || 5432),
        user: process.env.PG_USER || 'motorq',
        password: process.env.PG_PASSWORD || 'motorq_secret',
        database: process.env.PG_DATABASE || 'motorq_fleet',
        ssl: usePgSsl ? { rejectUnauthorized: false } : false,
      },
  clickhouse: {
    url: process.env.CH_URL || 'http://localhost:8123',
    username: process.env.CH_USER || 'default',
    password: process.env.CH_PASSWORD || '',
    database: process.env.CH_DATABASE || 'motorq_telemetry',
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  },
  simulatorIntervalMs: Number(process.env.SIMULATOR_INTERVAL_MS || 4000),
  cacheTtlMs: Number(process.env.CACHE_TTL_MS || 5000),
};

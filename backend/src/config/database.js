import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import pg from 'pg';
import { observePostgresQuery } from '../observability/systemRuntimeMetrics.js';

dotenv.config();

const connectionString = process.env.DATABASE_URL;
const databasePool = new pg.Pool({
  connectionString,
  // Bound connection establishment and waiting for a pool slot, not running transactions.
  connectionTimeoutMillis: 4_000,
});
databasePool.on('error', (error) => {
  console.error('Idle database connection lost', error.code);
});
const adapter = new PrismaPg(databasePool, { disposeExternalPool: true });
const observeQueries = process.env.GRAFANA_METRICS_ENABLED === 'true';

const prisma = new PrismaClient({
  adapter,
  log: ['error', 'warn', ...(observeQueries ? [{ emit: 'event', level: 'query' }] : [])],
});
if (observeQueries) {
  prisma.$on('query', ({ duration }) => observePostgresQuery(duration));
}

let pendingReadiness;

export function databaseReady() {
  // Concurrent readiness probes share one pool request while PostgreSQL is slow.
  pendingReadiness ??= databasePool.query({ text: 'SELECT 1', query_timeout: 1_500 })
    .then(() => true, () => false)
    .finally(() => { pendingReadiness = null; });
  let timeout;
  return Promise.race([
    pendingReadiness,
    new Promise((resolve) => { timeout = setTimeout(resolve, 2_000, false); }),
  ]).finally(() => clearTimeout(timeout));
}

// Test database connection
const connectDatabase = async () => {
  try {
    await prisma.$connect();
    console.log('✅ Database connected successfully');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    process.exit(1);
  }
};

// Graceful shutdown
process.on('beforeExit', async () => {
  await prisma.$disconnect();
});

export { prisma, databasePool, connectDatabase };

import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb } from './client.js';

// Run from the container entrypoint before the HTTP server queries players.
// The runtime needs only the checked-in SQL and drizzle-orm, not drizzle-kit.
if (!/^postgres(?:ql)?:\/\//i.test(process.env.DATABASE_URL ?? '')) {
  throw new Error('DATABASE_URL must be a PostgreSQL connection URL');
}

const { db, pool } = createDb();
try {
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle/', import.meta.url)) });
  console.log('[afl] PostgreSQL migrations complete');
} catch (error) {
  // Avoid dumping a connection string or migration SQL to deployment logs.
  const code = error.cause?.code ?? error.code ?? 'unknown';
  const hint = code === 'ENOTFOUND' || code === 'EAI_AGAIN'
    ? 'Database host lookup failed. Check the PostgreSQL Internal Host in DATABASE_URL and the network shared by app and PostgreSQL (dokploy-network on Dokploy).'
    : 'Check DATABASE_URL, network and schema permissions.';
  console.error(`[afl] PostgreSQL migration failed (${code}). ${hint}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}

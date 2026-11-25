// Waits until PostgreSQL accepts connections with the credentials in api/.env, so the queue worker,
// scheduler and API never start while the database is still booting.
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const env = Object.fromEntries(
  readFileSync(resolve(import.meta.dirname, '../api/.env'), 'utf8')
    .split(/\r?\n/)
    .map((line) => line.match(/^([A-Z_]+)=(.*)$/))
    .filter(Boolean)
    .map(([, key, value]) => [key, value.replace(/^"(.*)"$/, '$1')]),
);

const config = {
  host: env.DB_HOST || '127.0.0.1',
  port: Number(env.DB_PORT || 5436),
  user: env.DB_USERNAME,
  password: env.DB_PASSWORD,
  database: env.DB_DATABASE,
  connectionTimeoutMillis: 2000,
};

const deadline = Date.now() + 90_000;

while (true) {
  const client = new pg.Client(config);
  try {
    await client.connect();
    await client.query('select 1');
    await client.end();
    process.exit(0);
  } catch {
    await client.end().catch(() => {});
    if (Date.now() > deadline) {
      console.error(`Database at ${config.host}:${config.port} did not become ready within 90 seconds.`);
      process.exit(1);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

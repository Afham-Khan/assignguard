// Local PostgreSQL for development (no Docker, no system install).
// First run: creates ./.pgdata, a random password, the dev + test databases,
// and writes the DB_* values into api/.env. Later runs just start the server.
// If a previous run left PostgreSQL alive (Windows force-kills node on Ctrl+C / terminal close),
// a healthy server is reused and a dead one's leftover processes are cleaned up first.
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dataDir = resolve(root, '.pgdata');
const envPath = resolve(root, 'api/.env');
const port = 5436;
const user = 'assignguard';
const databases = ['assignguard', 'assignguard_test'];

const readEnv = () => (existsSync(envPath) ? readFileSync(envPath, 'utf8') : '');

function setEnv(text, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^#?\\s*${key}=.*$`, 'm');
  return re.test(text) ? text.replace(re, line) : `${text.trimEnd()}\n${line}\n`;
}

const keepAlive = () => setInterval(() => {}, 1 << 30);

async function canConnect(password) {
  const client = new pg.Client({ host: '127.0.0.1', port, user, password, database: 'postgres', connectionTimeoutMillis: 2000 });
  try {
    await client.connect();
    await client.end();
    return true;
  } catch {
    return false;
  }
}

/** Kill PostgreSQL processes started from this project's embedded binaries (leftovers of a force-killed run). */
function killLeftovers() {
  if (process.platform !== 'win32') return;
  const marker = resolve(root, 'node_modules/@embedded-postgres').replace(/\\/g, '/').toLowerCase();
  try {
    const script = "Get-CimInstance Win32_Process -Filter \"Name='postgres.exe'\" | ForEach-Object { '{0}|{1}' -f $_.ProcessId, $_.CommandLine }";
    const out = execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' });
    for (const line of out.split(/\r?\n/)) {
      const [pid, cmd = ''] = line.split('|');
      if (pid && cmd.replace(/\\/g, '/').toLowerCase().includes(marker)) {
        try { execFileSync('taskkill', ['/PID', pid, '/F'], { stdio: 'ignore' }); } catch { /* already gone */ }
      }
    }
  } catch { /* PowerShell unavailable: fall through, start will report the problem */ }
  rmSync(resolve(dataDir, 'postmaster.pid'), { force: true });
}

const firstRun = !existsSync(dataDir);
let password = readEnv().match(/^DB_PASSWORD=(.*)$/m)?.[1]?.trim();

if (firstRun) {
  password = randomBytes(18).toString('hex');
  let env = readEnv();
  for (const [k, v] of Object.entries({
    DB_CONNECTION: 'pgsql',
    DB_HOST: '127.0.0.1',
    DB_PORT: port,
    DB_DATABASE: databases[0],
    DB_USERNAME: user,
    DB_PASSWORD: password,
  })) env = setEnv(env, k, v);
  writeFileSync(envPath, env);
} else if (!password) {
  console.error('api/.env has no DB_PASSWORD but .pgdata exists. Restore api/.env (it holds the only password).');
  process.exit(1);
}

if (!firstRun && (await canConnect(password))) {
  console.log(`PostgreSQL is already running on 127.0.0.1:${port}; reusing it.`);
  keepAlive();
} else {
  if (!firstRun) killLeftovers();

  const server = new EmbeddedPostgres({ databaseDir: dataDir, user, password, port, persistent: true, onLog: () => {} });

  try {
    if (firstRun) await server.initialise();
    await server.start();

    const client = server.getPgClient();
    await client.connect();
    for (const name of databases) {
      const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [name]);
      if (!rowCount) await server.createDatabase(name);
    }
    await client.end();
  } catch (error) {
    console.error(`PostgreSQL could not start on port ${port}: ${error?.message ?? error ?? 'unknown error'}`);
    console.error(`Is something else using port ${port}? Check with: netstat -ano | findstr :${port}`);
    process.exit(1);
  }

  console.log(`PostgreSQL ready on 127.0.0.1:${port} (user ${user}, databases: ${databases.join(', ')}). Ctrl+C stops it.`);

  const stop = async () => {
    await server.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

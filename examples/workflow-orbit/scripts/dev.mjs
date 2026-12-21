#!/usr/bin/env node
// `npm run dev`: Orbit CRM's two processes on one Postgres database.
//
// With DATABASE_URL set, it uses that database. Without it, it starts a
// throwaway one from your local PostgreSQL install (initdb and pg_ctl from
// KW_PG_BIN, Homebrew's postgresql@16 or pg_config), listening only on a
// unix socket in a temp directory, and deletes it on exit. Then it builds
// the processes and starts the web process and one worker.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { buildOrbit } from './build.mjs';

const run = promisify(execFile);

function findBin() {
  const candidates = [process.env.KW_PG_BIN, '/opt/homebrew/opt/postgresql@16/bin', '/usr/local/opt/postgresql@16/bin'];
  try {
    candidates.push(execFileSync('pg_config', ['--bindir'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
  } catch {
    // Not on PATH.
  }
  return candidates.find((d) => d && existsSync(join(d, 'initdb')) && existsSync(join(d, 'pg_ctl')));
}

/** Starts a throwaway cluster; returns the PG* variables that reach it and how to stop it. */
async function throwawayPostgres(bin) {
  // A unix socket path is capped at 103 bytes on macOS.
  const dir = mkdtempSync(join(tmpdir().length > 60 && existsSync('/tmp') ? '/tmp' : tmpdir(), 'orbit-pg-'));
  const data = join(dir, 'data');
  const env = { ...process.env, LC_ALL: 'C' };
  await run(join(bin, 'initdb'), ['-D', data, '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--no-locale', '--no-sync'], { env });
  try {
    // No TCP listener, and no fsync: the data is thrown away anyway.
    await run(join(bin, 'pg_ctl'), ['-D', data, '-l', join(dir, 'log'), '-w', '-o', `-p 5432 -k '${dir}' -c listen_addresses='' -c fsync=off`, 'start'], { env });
  } catch (e) {
    throw new Error(`Couldn’t start a throwaway Postgres: ${existsSync(join(dir, 'log')) ? readFileSync(join(dir, 'log'), 'utf8') : String(e)}`);
  }
  return {
    env: { PGHOST: dir, PGPORT: '5432', PGUSER: 'postgres', PGDATABASE: 'postgres' },
    stop: () => {
      try {
        execFileSync(join(bin, 'pg_ctl'), ['-D', data, '-m', 'fast', '-w', 'stop'], { env, stdio: 'ignore' });
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}

let db = { env: {}, stop: () => {} };
if (!process.env.DATABASE_URL) {
  const bin = findBin();
  if (!bin) {
    console.error(
      'Orbit needs Postgres. Set DATABASE_URL, for example:\n\n  docker run -d --name orbit-pg -e POSTGRES_PASSWORD=dev -p 5432:5432 postgres:16\n  DATABASE_URL=postgres://postgres:dev@localhost:5432/postgres npm run dev\n\nor install PostgreSQL 16 so a throwaway database can be started.'
    );
    process.exit(1);
  }
  db = await throwawayPostgres(bin);
  console.log(`[dev] Throwaway Postgres in ${db.env.PGHOST}, deleted on exit`);
}

const out = await buildOrbit();
const children = [];
const start = (name, file) => {
  const child = spawn(process.execPath, ['--enable-source-maps', file], { env: { ...process.env, ...db.env }, stdio: 'inherit' });
  child.on('exit', (code) => {
    if (code && !stopping) console.error(`[dev] ${name} exited with ${code}`);
  });
  children.push(child);
  return child;
};

let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  const exited = (c) => c.exitCode !== null || c.signalCode !== null;
  await Promise.all(children.map((c) => new Promise((done) => (exited(c) ? done() : (c.once('exit', done), c.kill('SIGTERM'))))));
  db.stop();
  process.exit(0);
};
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());

// Both migrate on start, taking turns; the worker starts once the web process
// answers, so on a new database it finds the schema already there.
const host = start('host', out.host);
const port = Number(process.env.PORT ?? 4192);
while (host.exitCode === null && !stopping) {
  const up = await fetch(`http://localhost:${port}/`).then(
    () => true,
    () => false
  );
  if (up) break;
  await new Promise((resolve) => setTimeout(resolve, 250));
}
if (host.exitCode === null && !stopping) start('worker', out.worker);

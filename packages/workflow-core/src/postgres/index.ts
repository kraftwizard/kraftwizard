/**
 * Postgres reference adapters: storage and a fair queue on one
 * Postgres database, passing the same conformance suite as the in-memory
 * ones. `pg` is never imported here: pass a `pg.Pool` (or anything with the
 * same `query` and `connect`), so the driver stays an optional peer.
 *
 *   import { Pool } from 'pg';
 *   const pool = new Pool({ connectionString: process.env.DATABASE_URL });
 *   await migrate(pool);
 *   const runtime = createRuntime({ ...postgresAdapters(pool), … });
 *
 * `postgresAdapters` links the two, so a save and the jobs it queues commit
 * in one transaction (the outbox). With an injected clock every time
 * the adapters compare or record comes from it, so a fake clock works;
 * without one, queue leases use the database's clock, so workers on hosts
 * whose clocks disagree still agree on who holds a job.
 */
import { systemClock, waitsDueAt, type Clock } from '../runtime/memory';
import { FINAL_STATUSES, PRIORITY_PLACES } from '../runtime/types';
import { pendingWaits } from '../runtime/branches';
import type { InboundLimit, PerMinute } from '../runtime/inbound';
import type {
  Activation,
  DequeueOptions,
  Job,
  JobKind,
  LeasedJob,
  OutboxWrite,
  CreateRunHook,
  Page,
  QueueAdapter,
  RunEvent,
  RunFilter,
  RunRecord,
  RunState,
  ScheduleRecord,
  StorageAdapter,
  StoredRun,
  TenantData,
  WaitRecord,
} from '../runtime/types';
import type { WorkflowDefinition } from '../format/types';

/* ------------------------------ driver shape ------------------------------- */

/** What the adapters read of a `pg` query result: its rows and row count. */
export interface PgResult {
  rows: unknown[];
  rowCount: number | null;
}

/** What the adapters need of a connection: `pg`'s `query(text, values)`. */
export interface PgQueryable {
  query(text: string, values?: unknown[]): Promise<PgResult>;
}

/** A pooled connection, given back with `release`. */
export interface PgClient extends PgQueryable {
  release(err?: Error | boolean): void;
}

/**
 * A `pg.Pool`, typed by shape. Without `connect`, transactions run on the
 * object itself, so it must then be one dedicated connection.
 */
export interface PgPool extends PgQueryable {
  connect?(): Promise<PgClient>;
}

/**
 * Options for {@link postgresStorage} and {@link postgresQueue}: the clock,
 * and the schema holding the tables.
 */
export interface PostgresAdapterOptions {
  /** The time source; without one, queue leases use the database's clock. */
  clock?: Clock;
  /** The schema holding the tables; `kraftwizard` by default. */
  schema?: string;
  /**
   * Row-level security: every query runs in a transaction that tells
   * the database whose rows it may touch, and policies that `migrate(pool,
   * { rowLevelSecurity: true })` adds refuse any other tenant's. A
   * tenant-scoped query that strayed would find nothing rather than another
   * tenant's data. Scans across tenants (the scheduler, the sweeper, the
   * queue) say so, and need a role in `migrate`'s `systemRole`: they fail
   * for any other. Costs a transaction per query. Connect as a role that
   * isn't a superuser: superusers bypass row-level security.
   */
  rowLevelSecurity?: boolean;
}

/* --------------------------------- schema ---------------------------------- */

const DEFAULT_SCHEMA = 'kraftwizard';
// 2: inbound_counts (TRU-11). 3: parallel waits, flow counters, priority. 4: the sweeper's columns (G-02).
// 5: delayed jobs in their own table (G-12). 6: runs' data subjects, for erasure.
const SCHEMA_VERSION = 6;

function schemaName(schema = DEFAULT_SCHEMA): string {
  // Interpolated into SQL, so only plain identifiers.
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(schema)) throw new Error(`Invalid Postgres schema name: ${schema}`);
  return schema;
}

/** Version 4: when a run was last saved and when its first wait ends, for the sweeper. */
const V4_COLUMNS = (s: string) => `
ALTER TABLE ${s}.runs ADD COLUMN IF NOT EXISTS saved_ms bigint, ADD COLUMN IF NOT EXISTS wake_ms bigint;
`;
/** Indexes added since version 3 on tables in use: built `CONCURRENTLY` on an upgrade. */
const INDEXES = (s: string) => [
  ['runs_quiet', `${s}.runs (saved_ms) WHERE status IN ('queued', 'running')`],
  ['runs_wake', `${s}.runs (wake_ms) WHERE wake_ms IS NOT NULL`],
  ['jobs_run', `${s}.jobs (tenant_id, run_id)`],
  // Version 5: open runs by status, across tenants, for runtime.observe() (G-25).
  ['runs_open', `${s}.runs (status) WHERE status IN ('queued', 'running', 'waiting', 'paused')`],
  // Version 6: runs by data subject; each tenant's highest rank, which an enqueue reads (no row to lock).
  ['runs_subjects', `${s}.runs USING gin (subjects) WHERE subjects IS NOT NULL`],
  ['jobs_tenant_rank', `${s}.jobs (tenant_id, rank DESC)`],
] as const;

/**
 * Version 5: jobs not yet due wait in `timers`, so a dequeue reads
 * only due jobs however many are delayed; each one moves to `jobs`, and
 * takes its fair rank, when it comes due. Moves the delayed jobs there.
 */
const V5_SQL = (s: string) => `
ALTER TABLE ${s}.schedules ADD COLUMN IF NOT EXISTS claimed_until bigint;
-- Waiting runs' event matches beside their types, for runs already waiting.
UPDATE ${s}.runs r SET wait_events = r.wait_events || m.matches FROM (
  SELECT tenant_id, id, array_agg(DISTINCT (w -> 'event' ->> 'type') || chr(1) || (w -> 'event' ->> 'matchKey') || chr(1) || (w -> 'event' ->> 'matchValue')) AS matches
  FROM ${s}.runs, jsonb_array_elements(CASE WHEN jsonb_typeof(run -> 'waits') = 'array' THEN run -> 'waits' ELSE jsonb_build_array(run -> 'waiting') END) w
  WHERE wait_events IS NOT NULL AND w ->> 'kind' = 'event' GROUP BY tenant_id, id
) m WHERE r.tenant_id = m.tenant_id AND r.id = m.id AND NOT (r.wait_events && m.matches);
CREATE TABLE IF NOT EXISTS ${s}.timers (
  id           text     PRIMARY KEY,
  kind         text     NOT NULL,
  tenant_id    text     NOT NULL,
  run_id       text     NOT NULL,
  wait_id      text,
  workflow_key text,
  workflow_cap integer,
  priority     smallint NOT NULL DEFAULT 0,
  run_at       bigint   NOT NULL,
  deliveries   integer  NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS timers_run_at ON ${s}.timers (run_at);
CREATE INDEX IF NOT EXISTS timers_run ON ${s}.timers (tenant_id, run_id);
WITH moved AS (
  DELETE FROM ${s}.jobs WHERE lease IS NULL AND run_at > ${DB_NOW}
  RETURNING id, kind, tenant_id, run_id, wait_id, workflow_key, workflow_cap, priority, run_at, deliveries
)
INSERT INTO ${s}.timers SELECT * FROM moved ON CONFLICT (id) DO NOTHING;
`;

/** Version 6: the keys of a run's data subjects, so a person's or a submission's runs can be deleted together. */
const V6_SQL = (s: string) => `
ALTER TABLE ${s}.runs ADD COLUMN IF NOT EXISTS subjects text[];
`;

/**
 * The tables and indexes of the current version, idempotent: what
 * {@link migrate} runs on an empty schema. Queue tables are small and kept
 * apart from run history and the event log; hot tables are keyed by
 * bigint sequences or time-ordered IDs, never random UUIDs.
 */
export function SCHEMA_SQL(schema: string = DEFAULT_SCHEMA): string {
  const s = `"${schemaName(schema)}"`;
  return `${BASE_SQL(s)}${V4_COLUMNS(s)}${V5_SQL(s)}${V6_SQL(s)}${INDEXES(s)
    .map(([name, on]) => `CREATE INDEX IF NOT EXISTS ${name} ON ${on};\n`)
    .join('')}INSERT INTO ${s}.migrations (version) VALUES (4), (5), (${SCHEMA_VERSION}) ON CONFLICT (version) DO NOTHING;
`;
}

/** Versions 1 to 3, idempotent. */
function BASE_SQL(s: string): string {
  return `
CREATE SCHEMA IF NOT EXISTS ${s};

CREATE TABLE IF NOT EXISTS ${s}.migrations (
  version integer PRIMARY KEY
);

-- Definition snapshots by content hash; trigger_event is the trigger.event step's event, for findEventListeners.
CREATE TABLE IF NOT EXISTS ${s}.definitions (
  tenant_id     text  NOT NULL,
  hash          text  NOT NULL,
  trigger_event text,
  definition    jsonb NOT NULL,
  PRIMARY KEY (tenant_id, hash)
);

-- One row per run: the record and the runtime's state as jsonb, with the columns
-- the filters need copied out. rev is the optimistic-concurrency version.
CREATE TABLE IF NOT EXISTS ${s}.runs (
  seq             bigint GENERATED ALWAYS AS IDENTITY,
  tenant_id       text        NOT NULL,
  id              text        NOT NULL,
  workflow_id     text        NOT NULL,
  version         integer,
  status          text        NOT NULL,
  mode            text        NOT NULL,
  queued_at       timestamptz NOT NULL,
  idempotency_key text,
  wait_event      text,
  rev             integer     NOT NULL DEFAULT 1,
  run             jsonb       NOT NULL,
  state           jsonb       NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS runs_tenant_seq   ON ${s}.runs (tenant_id, seq DESC);
CREATE INDEX IF NOT EXISTS runs_workflow_seq ON ${s}.runs (tenant_id, workflow_id, seq DESC);
CREATE INDEX IF NOT EXISTS runs_status_seq   ON ${s}.runs (tenant_id, status, seq DESC);
CREATE INDEX IF NOT EXISTS runs_mode_seq     ON ${s}.runs (tenant_id, mode, seq DESC);
CREATE INDEX IF NOT EXISTS runs_queued_at    ON ${s}.runs (tenant_id, queued_at);
CREATE INDEX IF NOT EXISTS runs_idempotency  ON ${s}.runs (tenant_id, workflow_id, idempotency_key, queued_at) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS runs_event_waits  ON ${s}.runs (tenant_id, wait_event) WHERE wait_event IS NOT NULL;

-- Version 3: every event a run waits for, parallel branches' included. wait_event is no longer written.
ALTER TABLE ${s}.runs ADD COLUMN IF NOT EXISTS wait_events text[];
UPDATE ${s}.runs SET wait_events = ARRAY[wait_event], wait_event = NULL WHERE wait_event IS NOT NULL;
CREATE INDEX IF NOT EXISTS runs_event_waits_all ON ${s}.runs USING gin (wait_events) WHERE wait_events IS NOT NULL;

-- Version 3: counters for throttles and debounce; until_ms is clock milliseconds.
CREATE TABLE IF NOT EXISTS ${s}.flow_counters (
  key      text   PRIMARY KEY,
  n        bigint NOT NULL,
  until_ms bigint NOT NULL
);

-- The event log, append-only and separate from the run rows.
CREATE TABLE IF NOT EXISTS ${s}.run_events (
  seq       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id text  NOT NULL,
  run_id    text  NOT NULL,
  event     jsonb NOT NULL,
  FOREIGN KEY (tenant_id, run_id) REFERENCES ${s}.runs (tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS run_events_run ON ${s}.run_events (tenant_id, run_id, seq);

-- Resume-token hashes of the current wait, so a link finds its run without a tenant.
CREATE TABLE IF NOT EXISTS ${s}.wait_tokens (
  token_hash text PRIMARY KEY,
  tenant_id  text NOT NULL,
  run_id     text NOT NULL,
  FOREIGN KEY (tenant_id, run_id) REFERENCES ${s}.runs (tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS wait_tokens_run ON ${s}.wait_tokens (tenant_id, run_id);

-- Large step outputs stored by reference. No foreign key: a blob can be written before its run is.
CREATE TABLE IF NOT EXISTS ${s}.blobs (
  tenant_id text NOT NULL,
  ref       text NOT NULL,
  run_id    text NOT NULL,
  data      text NOT NULL,
  PRIMARY KEY (tenant_id, ref)
);
CREATE INDEX IF NOT EXISTS blobs_run ON ${s}.blobs (tenant_id, run_id);

CREATE TABLE IF NOT EXISTS ${s}.activations (
  tenant_id       text  NOT NULL,
  workflow_id     text  NOT NULL,
  definition_hash text  NOT NULL,
  activation      jsonb NOT NULL,
  PRIMARY KEY (tenant_id, workflow_id)
);

CREATE TABLE IF NOT EXISTS ${s}.schedules (
  tenant_id   text        NOT NULL,
  workflow_id text        NOT NULL,
  next_at     timestamptz NOT NULL,
  schedule    jsonb       NOT NULL,
  PRIMARY KEY (tenant_id, workflow_id)
);
CREATE INDEX IF NOT EXISTS schedules_next_at ON ${s}.schedules (next_at);

-- claimOnce keys; until_ms is clock milliseconds.
CREATE TABLE IF NOT EXISTS ${s}.claims (
  claim_key text   PRIMARY KEY,
  until_ms  bigint NOT NULL
);

-- The queue: IDs only, no payload. Times are clock milliseconds. rank is the fair
-- position and seq breaks ties in enqueue order.
CREATE TABLE IF NOT EXISTS ${s}.jobs (
  id           text    PRIMARY KEY,
  seq          bigint  GENERATED BY DEFAULT AS IDENTITY,
  kind         text    NOT NULL,
  tenant_id    text    NOT NULL,
  run_id       text    NOT NULL,
  wait_id      text,
  workflow_key text,
  workflow_cap integer,
  run_at       bigint  NOT NULL,
  rank         bigint  NOT NULL,
  lease        text,
  lease_until  bigint,
  deliveries   integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS jobs_order           ON ${s}.jobs (rank, seq);
CREATE INDEX IF NOT EXISTS jobs_leased_tenant   ON ${s}.jobs (tenant_id, lease_until) WHERE lease IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobs_leased_workflow ON ${s}.jobs (workflow_key, lease_until) WHERE lease IS NOT NULL AND workflow_key IS NOT NULL;

-- Each tenant's next fair rank, and the highest rank dequeued so far.
CREATE TABLE IF NOT EXISTS ${s}.queue_tenants (
  tenant_id text   PRIMARY KEY,
  next_rank bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS ${s}.queue_meta (
  id         integer PRIMARY KEY CHECK (id = 1),
  rank_floor bigint  NOT NULL
);
INSERT INTO ${s}.queue_meta (id, rank_floor) VALUES (1, 0) ON CONFLICT (id) DO NOTHING;

-- Inbound rate limits: requests per tenant and kind, in one-minute windows.
CREATE TABLE IF NOT EXISTS ${s}.inbound_counts (
  key    text    NOT NULL,
  win    bigint  NOT NULL,
  n      integer NOT NULL,
  PRIMARY KEY (key, win)
);

-- Version 3: a job's priority moves it a bounded number of places in the fair line.
ALTER TABLE ${s}.jobs ADD COLUMN IF NOT EXISTS priority smallint NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS jobs_order_priority ON ${s}.jobs ((rank - priority * ${PRIORITY_PLACES}), seq);

INSERT INTO ${s}.migrations (version) VALUES (3) ON CONFLICT (version) DO NOTHING;
`;
}

/** The schema's version: 0 when it has no tables yet. */
async function schemaVersion(c: PgQueryable, schema: string): Promise<number> {
  const { rows } = await c.query('SELECT to_regclass($1) IS NOT NULL AS ok', [`"${schema}".migrations`]);
  if (!(rows[0] as { ok: boolean }).ok) return 0;
  const { rows: v } = await c.query(`SELECT coalesce(max(version), 0)::int AS v FROM "${schema}".migrations`);
  return (v[0] as { v: number }).v;
}

/**
 * Creates the schema, tables and indexes, or brings an older schema up to
 * date. Safe to run on every start: when the schema is current it only
 * reads its version, so it takes no lock that would hold up the runs and jobs
 * tables. An upgrade waits at most `lockTimeoutMs` (default 10 s) for a lock
 * and fails rather than queue every reader behind it; indexes on tables in
 * use are built `CONCURRENTLY`, outside the transaction.
 */
export async function migrate(pool: PgPool, options: MigrateOptions = {}): Promise<void> {
  const schema = schemaName(options.schema);
  await upgrade(pool, schema, options);
  if (options.rowLevelSecurity) await enableRowLevelSecurity(pool, schema, options.systemRole);
}

/** Options for {@link migrate}. */
export interface MigrateOptions {
  /** The schema holding the tables; `kraftwizard` by default. */
  schema?: string;
  /** How long an upgrade waits for a table lock before it fails; 10 s by default. */
  lockTimeoutMs?: number;
  /** Adds the row-level security policies. */
  rowLevelSecurity?: boolean;
  /**
   * With row-level security, the role whose members may scan across tenants
   * (`kraftwizard.scope = 'all'`): connect the runtime as a member, and keep
   * your app's own roles out of it. It must exist. Without it, the role named
   * before is kept, and a first migration takes the role running it.
   */
  systemRole?: string;
}

/** The tables that hold a tenant's rows, each with its `tenant_id`, which row-level security guards. */
const TENANT_TABLES = ['definitions', 'runs', 'run_events', 'wait_tokens', 'blobs', 'activations', 'schedules', 'jobs', 'timers', 'queue_tenants'];

/** The body of `kw_is_system()`: whether the connection's role is a member of the system role. */
const isSystemSql = (role: string) => `SELECT pg_has_role(current_user, '${role.replace(/'/g, "''")}', 'MEMBER')`;

/**
 * Row-level security: on every tenant table, a policy lets a
 * transaction touch only the rows of the tenant it named with
 * `kraftwizard.tenant_id`, or every row when it said `kraftwizard.scope =
 * all` (the scheduler, the sweeper, the queue) and its role is a member of
 * the system role, which `kw_is_system()` checks. Forced, so the tables'
 * owner is held to it too. Idempotent.
 */
async function enableRowLevelSecurity(pool: PgPool, schema: string, systemRole?: string): Promise<void> {
  const s = `"${schema}"`;
  // Any role could once say scope = 'all': the rule now also asks kw_is_system(), once per query.
  const rule = `(tenant_id = current_setting('kraftwizard.tenant_id', true) OR (current_setting('kraftwizard.scope', true) = 'all' AND (SELECT ${s}.kw_is_system())))`;
  if (systemRole !== undefined) {
    const { rowCount } = await pool.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [systemRole]);
    if (!rowCount) throw new Error(`migrate: the system role ${systemRole} doesn't exist; create it first`);
  }
  const { rows: fn } = await pool.query(
    `SELECT p.prosrc AS src FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = $1 AND p.proname = 'kw_is_system'`,
    [schema],
  );
  const current = (fn[0] as { src: string } | undefined)?.src;
  const role = systemRole ?? (current === undefined ? ((await pool.query('SELECT current_user AS r')).rows[0] as { r: string }).r : undefined);
  const body = role === undefined ? current! : isSystemSql(role);
  // Already in place: nothing to lock.
  const { rows } = await pool.query(
    `SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = $1 AND c.relname = ANY($2::text[]) AND c.relrowsecurity AND c.relforcerowsecurity
       AND EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = $1 AND p.tablename = c.relname AND p.policyname = 'kw_tenant' AND p.qual LIKE '%kw_is_system%')`,
    [schema, TENANT_TABLES],
  );
  if ((rows[0] as { n: number }).n === TENANT_TABLES.length && current === body) return;
  await transaction(pool, async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`kraftwizard:migrate:${schema}`]);
    await c.query(`CREATE OR REPLACE FUNCTION ${s}.kw_is_system() RETURNS boolean LANGUAGE sql STABLE AS $kw$${body}$kw$`);
    for (const t of TENANT_TABLES) {
      await c.query(`ALTER TABLE ${s}.${t} ENABLE ROW LEVEL SECURITY; ALTER TABLE ${s}.${t} FORCE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS kw_tenant ON ${s}.${t};
        CREATE POLICY kw_tenant ON ${s}.${t} USING ${rule} WITH CHECK ${rule};`);
    }
  });
}

async function upgrade(pool: PgPool, schema: string, options: { lockTimeoutMs?: number }, again = true): Promise<void> {
  const s = `"${schema}"`;
  if ((await schemaVersion(pool, schema)) >= SCHEMA_VERSION) return;
  const lockTimeout = Math.max(1, Math.round(options.lockTimeoutMs ?? 10_000));
  const lock = `kraftwizard:migrate:${schema}`;
  // Concurrent starts take turns; the version is read again once this one has the lock. Waiting
  // for a turn isn't under lock_timeout, which bounds the migration's own table locks: the second
  // of two first starts waits as long as the first one's migration takes.
  // Something that doesn't take the turn — an older runtime, the host's own CREATE SCHEMA — may make
  // the schema at the same moment: read the version again and carry on from there, once.
  const racing = (e: unknown) => again && ['23505', '42P06', '42P07'].includes(String((e as { code?: unknown }).code));
  let concurrent: boolean;
  try {
    concurrent = await transaction(pool, async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [lock]);
      await c.query(`SET LOCAL lock_timeout = ${lockTimeout}`);
      const v = await schemaVersion(c, schema);
      if (v >= SCHEMA_VERSION) return false;
      // A new schema's tables are empty, so its indexes are built here, at once.
      if (v === 0) return void (await c.query(SCHEMA_SQL(schema))), false;
      if (v < 3) await c.query(BASE_SQL(s));
      if (v < 4) await c.query(V4_COLUMNS(s));
      // A new table, so its indexes are built with it.
      if (v < 5) await c.query(V5_SQL(s));
      if (v < 6) await c.query(V6_SQL(s));
      return true;
    });
  } catch (e) {
    if (racing(e)) return upgrade(pool, schema, options, false);
    throw e;
  }
  if (!concurrent) return;
  const client = pool.connect ? await pool.connect() : undefined;
  const c: PgQueryable = client ?? pool;
  try {
    await c.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [lock]);
    try {
      if ((await schemaVersion(c, schema)) >= SCHEMA_VERSION) return;
      await c.query(`SET lock_timeout = ${lockTimeout}`);
      for (const [name, on] of INDEXES(s)) {
        // A build that failed part-way leaves an invalid index behind: drop it and build again.
        const { rows } = await c.query(
          `SELECT i.indisvalid AS valid FROM pg_index i JOIN pg_class x ON x.oid = i.indexrelid JOIN pg_namespace n ON n.oid = x.relnamespace WHERE n.nspname = $1 AND x.relname = $2`,
          [schema, name],
        );
        const found = rows[0] as { valid: boolean } | undefined;
        if (found?.valid) continue;
        if (found) await c.query(`DROP INDEX CONCURRENTLY IF EXISTS ${s}.${name}`);
        await c.query(`CREATE INDEX CONCURRENTLY IF NOT EXISTS ${name} ON ${on}`);
      }
      await c.query(`INSERT INTO ${s}.migrations (version) VALUES (4), (5), (${SCHEMA_VERSION}) ON CONFLICT (version) DO NOTHING`);
    } finally {
      await c.query('RESET lock_timeout').catch(() => undefined);
      await c.query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [lock]).catch(() => undefined);
    }
  } finally {
    client?.release();
  }
}

/* --------------------------------- helpers --------------------------------- */

/** A tenant to scope a query to for row-level security, or `all` for a scan across tenants. */
type Scope = { tenantId: string } | 'all';
/** A pool whose transactions first say whose rows they may touch (row-level security). */
interface ScopedPool extends PgPool {
  readonly kwScope?: Scope;
  /** The schema, quoted, whose `kw_is_system()` a scan across tenants asks. */
  readonly kwSchema?: string;
}

/**
 * Tells row-level security whose rows this transaction may touch. A scan
 * across tenants by a role outside the system role fails here, rather than
 * finding nothing.
 */
async function applyScope(c: PgQueryable, scope: Scope, s: string): Promise<void> {
  const all = scope === 'all';
  const { rows } = await c.query(
    `SELECT set_config('kraftwizard.tenant_id', $1, true), set_config('kraftwizard.scope', $2, true)${all ? `, ${s}.kw_is_system() AS system` : ''}`,
    [all ? '' : scope.tenantId, all ? 'all' : ''],
  );
  if (all && (rows[0] as { system?: boolean } | undefined)?.system !== true) {
    throw new Error('Row-level security: a scan across tenants needs a role in the system role migrate() was given (systemRole), and this connection’s role isn’t one');
  }
}

/** The pool itself, or, with row-level security, one whose every query runs scoped in its own transaction. */
function scoped(pool: PgPool, rls: boolean, scope: Scope, s: string): ScopedPool {
  if (!rls) return pool;
  const handle: ScopedPool = {
    kwScope: scope,
    kwSchema: s,
    query: (text, values) => transaction(handle, (c) => c.query(text, values)),
    ...(pool.connect ? { connect: () => pool.connect!() } : {}),
  };
  return handle;
}

async function transaction<T>(pool: ScopedPool, fn: (c: PgQueryable) => Promise<T>): Promise<T> {
  const client = pool.connect ? await pool.connect() : undefined;
  const c: PgQueryable = client ?? pool;
  let broken: Error | undefined;
  try {
    await c.query('BEGIN');
    if (pool.kwScope) await applyScope(c, pool.kwScope, pool.kwSchema!);
    const result = await fn(c);
    await c.query('COMMIT');
    return result;
  } catch (err) {
    // A connection that can't roll back is discarded rather than reused mid-transaction.
    await c.query('ROLLBACK').catch((e: unknown) => {
      broken = e instanceof Error ? e : new Error(String(e));
    });
    throw err;
  } finally {
    client?.release(broken);
  }
}

/** jsonb comes back parsed from `pg`; other drivers may hand back text. */
const json = <T>(v: unknown): T => (typeof v === 'string' ? (JSON.parse(v) as T) : (v as T));
/**
 * JSON for a jsonb column. Postgres refuses U+0000 in jsonb and text, so a
 * run whose data held one could never be saved and its job would retry for
 * ever; it is stored as U+FFFD instead.
 */
const NUL = String.fromCharCode(0);
const noNul = (text: string) => (text.includes(NUL) ? text.split(NUL).join('\uFFFD') : text);
/**
 * jsonb also refuses a lone UTF-16 surrogate, which JSON.stringify writes as
 * a `\udXXX` escape: it is stored as U+FFFD too.
 */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const wellFormed = (text: string) => noNul(text.replace(LONE_SURROGATE, '\uFFFD'));
const toJson = (v: unknown): string => JSON.stringify(v ?? null, (_k, x) => (typeof x === 'string' ? wellFormed(x) : x));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/** How far the queue's rank floor may lag the ranks being leased before a dequeue moves it. */
const FLOOR_LAG = 64;
/** The database's clock in milliseconds, for leases when no clock is injected. */
const DB_NOW = `(extract(epoch from clock_timestamp()) * 1000)::bigint`;

/*
 * Postgres text can't hold NUL, which a host's own keys might contain, so keys
 * are escaped reversibly on the way in.
 */
const encodeKey = (k: string): string => k.replace(/\\/g, '\\\\').split(NUL).join('\\0');
const decodeKey = (k: string): string => k.replace(/\\(\\|0)/g, (_, c: string) => (c === '0' ? NUL : '\\'));

let idSeq = 0;
const newId = (prefix: string, now: number) => `${prefix}_${now.toString(36)}${(++idSeq % 1_679_616).toString(36).padStart(4, '0')}${Math.random().toString(36).slice(2, 8)}`;

const UNIQUE_VIOLATION = '23505';
const isUniqueViolation = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: unknown }).code === UNIQUE_VIOLATION;

/** A wait's match in `runs.wait_events`. */
const matchEntry = (type: string, key: string, value: string) => [type, key, value].join('\u0001');

/** The run's columns besides the record itself, in the order the queries use. */
function runColumns(run: RunRecord) {
  // Every pending wait, so parallel branches can wait at once.
  const waits = FINAL_STATUSES.includes(run.status) ? [] : pendingWaits(run);
  // Each event type a wait is for, and — for emit() to find it without reading every run waiting for the type
  // — the type, its match key and value, joined by U+0001.
  const events = [...new Set(waits.flatMap((w) => (w.kind === 'event' && w.event?.type ? [w.event.type, matchEntry(w.event.type, w.event.matchKey, w.event.matchValue)] : [])))];
  return {
    workflowId: run.workflowId,
    version: run.version ?? null,
    status: run.status,
    mode: run.mode,
    queuedAt: run.queuedAt,
    idempotencyKey: run.idempotencyKey ?? null,
    waitEvents: events.length ? events : null,
    tokenHashes: waits.flatMap((w) => w.tokenHashes ?? []),
    wakeMs: waitsDueAt(run),
  };
}

/** Appends a filter's conditions; `params` gains their values. */
function filterSql(tenantId: string, f: RunFilter, params: unknown[]): string {
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  const where = [`tenant_id = ${p(tenantId)}`];
  if (f.workflowId) where.push(`workflow_id = ${p(f.workflowId)}`);
  if (f.status) where.push(`status = ANY(${p(Array.isArray(f.status) ? f.status : [f.status])}::text[])`);
  if (f.mode) where.push(`mode = ${p(f.mode)}`);
  if (f.version !== undefined) where.push(`version IS NOT DISTINCT FROM ${p(f.version)}::integer`);
  if (f.trigger) where.push(`run -> 'trigger' ->> 'type' = ${p(f.trigger)}`);
  if (f.from) where.push(`queued_at >= ${p(f.from)}::timestamptz`);
  if (f.to) where.push(`queued_at <= ${p(f.to)}::timestamptz`);
  if (f.ids) where.push(`id = ANY(${p([...f.ids])}::text[])`);
  if (f.subject !== undefined) where.push(`subjects @> ARRAY[${p(f.subject)}]::text[]`);
  if (f.replays === false) where.push(`NOT (run ? 'replayOf' OR run ? 'rerunOf')`);
  return where.join(' AND ');
}

/* --------------------------------- storage --------------------------------- */

interface RunRow {
  run: unknown;
  state: unknown;
  rev: number;
}

class PostgresStorage implements StorageAdapter {
  private readonly s: string;
  private readonly schema: string;
  /** The queue whose jobs saves write in their own transaction. */
  readonly outbox?: PostgresQueue;

  constructor(
    private readonly pool: PgPool,
    private readonly clock: Clock,
    schema: string,
    queue?: QueueAdapter,
    private readonly rls = false,
    private readonly onCreateRun?: CreateRunHook<PgQueryable>,
  ) {
    this.schema = schemaName(schema);
    this.s = `"${this.schema}"`;
    if (queue) {
      if (!(queue instanceof PostgresQueue) || queue.schemaName !== this.schema) throw new Error('postgresStorage’s queue must be a postgresQueue on the same schema');
      this.outbox = queue;
    }
  }

  /** The pool, scoped to a tenant — or to every tenant — when row-level security is on. */
  private db(tenantId: string | null): ScopedPool {
    return scoped(this.pool, this.rls, tenantId === null ? 'all' : { tenantId }, this.s);
  }

  /** Writes a save's jobs, and acks the job it records, on the save's transaction. */
  private async writeJobs(c: PgQueryable, jobs?: OutboxWrite): Promise<void> {
    if (!jobs || !this.outbox) return;
    if (jobs.ack) await this.outbox.ackOn(c, jobs.ack);
    for (const j of jobs.enqueue) await this.outbox.insertJob(c, j.job, j.runAt);
  }

  async putDefinition(tenantId: string, hash: string, definition: WorkflowDefinition): Promise<void> {
    const trigger = definition.nodes.find((n) => n.type === 'trigger.event');
    const event = trigger?.settings?.event;
    await this.db(tenantId).query(
      `INSERT INTO ${this.s}.definitions (tenant_id, hash, trigger_event, definition) VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (tenant_id, hash) DO NOTHING`,
      [tenantId, hash, typeof event === 'string' ? event : null, toJson(definition)],
    );
  }

  async getDefinition(tenantId: string, hash: string): Promise<WorkflowDefinition | null> {
    const { rows } = await this.db(tenantId).query(`SELECT definition FROM ${this.s}.definitions WHERE tenant_id = $1 AND hash = $2`, [tenantId, hash]);
    const row = rows[0] as { definition: unknown } | undefined;
    return row ? json<WorkflowDefinition>(row.definition) : null;
  }

  async createRun(run: RunRecord, state: RunState, events: RunEvent[], dedupeMs: number, jobs?: OutboxWrite): Promise<{ run: RunRecord; created: boolean }> {
    const outbox = !!this.outbox && !!jobs && (jobs.enqueue.length > 0 || !!jobs.ack);
    const insert = async (c: PgQueryable) => {
      const col = runColumns(run);
      try {
        await c.query(
          `WITH r AS (
             INSERT INTO ${this.s}.runs (tenant_id, id, workflow_id, version, status, mode, queued_at, idempotency_key, wait_events, rev, run, state, saved_ms, wake_ms, subjects)
             VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz, $8, $9::text[], 1, $10::jsonb, $11::jsonb, $14, $15, $16::text[])
             RETURNING tenant_id, id
           ), e AS (
             INSERT INTO ${this.s}.run_events (tenant_id, run_id, event)
             SELECT r.tenant_id, r.id, x.e FROM r, jsonb_array_elements($12::jsonb) WITH ORDINALITY AS x(e, i) ORDER BY x.i
           ), t AS (
             INSERT INTO ${this.s}.wait_tokens (token_hash, tenant_id, run_id)
             SELECT h, r.tenant_id, r.id FROM r, unnest($13::text[]) AS h
             ON CONFLICT (token_hash) DO NOTHING
           )
           SELECT 1 FROM r`,
          [run.tenantId, run.id, col.workflowId, col.version, col.status, col.mode, col.queuedAt, col.idempotencyKey, col.waitEvents, toJson(run), toJson(state), toJson(events), col.tokenHashes, this.clock.now(), col.wakeMs, run.subjects?.length ? run.subjects.map(noNul) : null],
        );
      } catch (e) {
        if (isUniqueViolation(e)) throw new Error(`Run ${run.id} already exists`);
        throw e;
      }
      await this.onCreateRun?.({ run: clone(run), events: clone(events) }, c);
      await this.writeJobs(c, jobs);
      return { run: clone(run), created: true };
    };
    if (!run.idempotencyKey) return outbox || this.onCreateRun ? transaction(this.db(run.tenantId), insert) : insert(this.db(run.tenantId));

    return transaction(this.db(run.tenantId), async (c) => {
      // Two deliveries with one key arriving together: the second waits, then finds the first.
      await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
        `${this.schema}\u0001idem\u0001${run.tenantId}\u0001${run.workflowId}\u0001${run.idempotencyKey}`,
      ]);
      const since = new Date(this.clock.now() - dedupeMs).toISOString();
      const { rows } = await c.query(
        `SELECT run FROM ${this.s}.runs
         WHERE tenant_id = $1 AND workflow_id = $2 AND idempotency_key = $3 AND queued_at >= $4::timestamptz
         ORDER BY seq DESC LIMIT 1`,
        [run.tenantId, run.workflowId, run.idempotencyKey, since],
      );
      const found = rows[0] as { run: unknown } | undefined;
      if (found) return { run: json<RunRecord>(found.run), created: false };
      return insert(c);
    });
  }

  async getRun(tenantId: string, runId: string): Promise<StoredRun | null> {
    const { rows } = await this.db(tenantId).query(`SELECT run, state, rev FROM ${this.s}.runs WHERE tenant_id = $1 AND id = $2`, [tenantId, runId]);
    const row = rows[0] as RunRow | undefined;
    return row ? { run: json<RunRecord>(row.run), state: json<RunState>(row.state), rev: Number(row.rev) } : null;
  }

  async saveRun(stored: StoredRun, events: RunEvent[], jobs?: OutboxWrite): Promise<boolean> {
    if (this.outbox && jobs && (jobs.enqueue.length || jobs.ack)) {
      // The save, its jobs and the ack in one transaction; a save that loses writes no job.
      return transaction(this.db(stored.run.tenantId), async (c) => {
        if (!(await this.update(c, stored, events))) return false;
        await this.writeJobs(c, jobs);
        return true;
      });
    }
    return this.update(this.db(stored.run.tenantId), stored, events);
  }

  private async update(c: PgQueryable, stored: StoredRun, events: RunEvent[]): Promise<boolean> {
    const { run, state, rev } = stored;
    const col = runColumns(run);
    // One statement, so the run, its events and its tokens change together or not at all.
    const { rows } = await c.query(
      `WITH u AS (
         UPDATE ${this.s}.runs
         SET run = $4::jsonb, state = $5::jsonb, rev = rev + 1, workflow_id = $6, version = $7, status = $8, mode = $9,
             queued_at = $10::timestamptz, idempotency_key = $11, wait_events = $12::text[], saved_ms = $15, wake_ms = $16
         WHERE tenant_id = $1 AND id = $2 AND rev = $3
         RETURNING tenant_id, id
       ), e AS (
         INSERT INTO ${this.s}.run_events (tenant_id, run_id, event)
         SELECT u.tenant_id, u.id, x.e FROM u, jsonb_array_elements($13::jsonb) WITH ORDINALITY AS x(e, i) ORDER BY x.i
       ), d AS (
         DELETE FROM ${this.s}.wait_tokens w USING u
         WHERE w.tenant_id = u.tenant_id AND w.run_id = u.id AND NOT (w.token_hash = ANY($14::text[]))
       ), t AS (
         INSERT INTO ${this.s}.wait_tokens (token_hash, tenant_id, run_id)
         SELECT h, u.tenant_id, u.id FROM u, unnest($14::text[]) AS h
         ON CONFLICT (token_hash) DO NOTHING
       )
       SELECT count(*)::int AS n FROM u`,
      [
        run.tenantId,
        run.id,
        rev,
        toJson(run),
        toJson(state),
        col.workflowId,
        col.version,
        col.status,
        col.mode,
        col.queuedAt,
        col.idempotencyKey,
        col.waitEvents,
        toJson(events),
        col.tokenHashes,
        this.clock.now(),
        col.wakeMs,
      ],
    );
    return (rows[0] as { n: number }).n === 1;
  }

  async prune(o: { now: string; limit: number }): Promise<{ counters: number; claims: number; blobs: number }> {
    const now = Date.parse(o.now);
    const { rows } = await this.db(null).query(
      `WITH c AS (DELETE FROM ${this.s}.flow_counters WHERE key IN (SELECT key FROM ${this.s}.flow_counters WHERE until_ms <= $1 LIMIT $2) RETURNING 1),
            k AS (DELETE FROM ${this.s}.claims WHERE claim_key IN (SELECT claim_key FROM ${this.s}.claims WHERE until_ms <= $1 LIMIT $2) RETURNING 1)
       SELECT (SELECT count(*) FROM c)::int AS counters, (SELECT count(*) FROM k)::int AS claims`,
      [now, o.limit],
    );
    // A finished run's blobs that neither its record nor its state still names: replaced, or written by a save that lost.
    const { rowCount } = await this.db(null).query(
      `DELETE FROM ${this.s}.blobs x USING (
         SELECT b.tenant_id, b.ref FROM ${this.s}.blobs b JOIN ${this.s}.runs r ON r.tenant_id = b.tenant_id AND r.id = b.run_id
         WHERE r.status = ANY($2::text[]) AND strpos(r.run::text || r.state::text, b.ref) = 0 LIMIT $1
       ) d WHERE x.tenant_id = d.tenant_id AND x.ref = d.ref`,
      [o.limit, [...FINAL_STATUSES]],
    );
    const r = rows[0] as { counters: number; claims: number };
    return { counters: r.counters, claims: r.claims, blobs: rowCount ?? 0 };
  }

  async pruneRuns(o: { before: string; tenantId?: string; limit: number }): Promise<Record<string, number>> {
    // Oldest first, through runs_queued_at for one tenant; across tenants, a scan bounded by the limit.
    const { rows } = await this.db(o.tenantId ?? null).query(
      `WITH d AS (
         DELETE FROM ${this.s}.runs WHERE (tenant_id, id) IN (
           SELECT tenant_id, id FROM ${this.s}.runs
           WHERE status = ANY($2::text[]) AND queued_at < $1::timestamptz AND ($4::text IS NULL OR tenant_id = $4)
           ORDER BY queued_at LIMIT $3)
         RETURNING tenant_id, id),
       b AS (DELETE FROM ${this.s}.blobs x USING d WHERE x.tenant_id = d.tenant_id AND x.run_id = d.id)
       SELECT tenant_id, count(*)::int AS n FROM d GROUP BY tenant_id`,
      [o.before, [...FINAL_STATUSES], o.limit, o.tenantId ?? null],
    );
    return Object.fromEntries((rows as Array<{ tenant_id: string; n: number }>).map((r) => [r.tenant_id, r.n]));
  }

  async openRuns(): Promise<Partial<Record<'queued' | 'running' | 'waiting' | 'paused', number>>> {
    // Across tenants, through the runs_open partial index: finished runs aren't read.
    const { rows } = await this.db(null).query(`SELECT status, count(*)::int AS n FROM ${this.s}.runs WHERE status IN ('queued', 'running', 'waiting', 'paused') GROUP BY status`);
    return Object.fromEntries((rows as Array<{ status: string; n: number }>).map((r) => [r.status, r.n]));
  }

  async stuckRuns(o: { quietBefore: string; limit: number }): Promise<Array<{ tenantId: string; runId: string }>> {
    // Across tenants by design, like dueSchedules: the sweeper looks after every tenant's runs.
    const before = Date.parse(o.quietBefore);
    const { rows } = await this.db(null).query(
      `SELECT tenant_id, id FROM ${this.s}.runs
       WHERE (status IN ('queued', 'running') AND coalesce(saved_ms, 0) < $1) OR wake_ms < $1
       LIMIT $2`,
      [before, o.limit],
    );
    return (rows as Array<{ tenant_id: string; id: string }>).map((r) => ({ tenantId: r.tenant_id, runId: r.id }));
  }

  async listRuns(tenantId: string, filter: RunFilter, page: { cursor?: string; limit: number }): Promise<Page<RunRecord>> {
    const params: unknown[] = [];
    let where = filterSql(tenantId, filter, params);
    // Keyset paging on seq: stable while new runs arrive, and no OFFSET scan.
    if (page.cursor) {
      params.push(page.cursor);
      where += ` AND seq < $${params.length}::bigint`;
    }
    params.push(page.limit + 1);
    const { rows } = await this.db(tenantId).query(`SELECT seq, run FROM ${this.s}.runs WHERE ${where} ORDER BY seq DESC LIMIT $${params.length}`, params);
    const list = rows as Array<{ seq: string | number; run: unknown }>;
    const items = list.slice(0, page.limit);
    return {
      items: items.map((r) => json<RunRecord>(r.run)),
      cursor: list.length > page.limit ? String(items[items.length - 1].seq) : undefined,
    };
  }

  async countRuns(tenantId: string, filter: RunFilter): Promise<number> {
    const params: unknown[] = [];
    const { rows } = await this.db(tenantId).query(`SELECT count(*)::int AS n FROM ${this.s}.runs WHERE ${filterSql(tenantId, filter, params)}`, params);
    return (rows[0] as { n: number }).n;
  }

  async listEvents(tenantId: string, runId: string): Promise<RunEvent[]> {
    const { rows } = await this.db(tenantId).query(`SELECT event FROM ${this.s}.run_events WHERE tenant_id = $1 AND run_id = $2 ORDER BY seq`, [tenantId, runId]);
    return (rows as Array<{ event: unknown }>).map((r) => json<RunEvent>(r.event));
  }

  /** Finds waits in `run.waits` too, so parallel branches can wait at once. */
  readonly multipleWaits = true;

  async findEventWaits(tenantId: string, eventType: string, payload?: Record<string, unknown>): Promise<Array<{ runId: string; wait: WaitRecord }>> {
    // With the payload, only the runs whose wait it can match, through the same index.
    const matches = payload ? Object.entries(payload).map(([k, v]) => matchEntry(eventType, k, String(v))) : null;
    const { rows } = await this.db(tenantId).query(
      matches
        ? `SELECT id, run -> 'waiting' AS waiting, run -> 'waits' AS waits FROM ${this.s}.runs WHERE tenant_id = $1 AND wait_events && $2::text[] ORDER BY seq`
        : `SELECT id, run -> 'waiting' AS waiting, run -> 'waits' AS waits FROM ${this.s}.runs WHERE tenant_id = $1 AND wait_events @> ARRAY[$2]::text[] ORDER BY seq`,
      [tenantId, matches ? matches.map(noNul) : eventType],
    );
    return (rows as Array<{ id: string; waiting: unknown; waits: unknown }>).flatMap((r) =>
      pendingWaits({ waiting: json<WaitRecord | null>(r.waiting) ?? undefined, waits: json<WaitRecord[] | null>(r.waits) ?? undefined } as RunRecord)
        .filter((w) => w.kind === 'event' && w.event?.type === eventType)
        .map((wait) => ({ runId: r.id, wait })),
    );
  }

  async findTokenWait(tokenHash: string): Promise<{ tenantId: string; runId: string } | null> {
    // The one lookup without a tenant: the token itself says whose run it is.
    const { rows } = await this.db(null).query(`SELECT tenant_id, run_id FROM ${this.s}.wait_tokens WHERE token_hash = $1`, [tokenHash]);
    const row = rows[0] as { tenant_id: string; run_id: string } | undefined;
    return row ? { tenantId: row.tenant_id, runId: row.run_id } : null;
  }

  async deleteRuns(tenantId: string, filter: RunFilter): Promise<number> {
    const params: unknown[] = [];
    let where = filterSql(tenantId, filter, params);
    // Unfinished runs are only deleted when the filter names their status.
    if (!filter.status) {
      params.push([...FINAL_STATUSES]);
      where += ` AND status = ANY($${params.length}::text[])`;
    }
    // Events and tokens go with the run by cascade; blobs have no foreign key, so they go here.
    const { rows } = await this.db(tenantId).query(
      `WITH d AS (DELETE FROM ${this.s}.runs WHERE ${where} RETURNING tenant_id, id),
            b AS (DELETE FROM ${this.s}.blobs x USING d WHERE x.tenant_id = d.tenant_id AND x.run_id = d.id)
       SELECT count(*)::int AS n FROM d`,
      params,
    );
    return (rows[0] as { n: number }).n;
  }

  async putBlob(tenantId: string, runId: string, data: string): Promise<string> {
    const ref = `${runId}/${newId('blob', this.clock.now())}`;
    await this.db(tenantId).query(`INSERT INTO ${this.s}.blobs (tenant_id, ref, run_id, data) VALUES ($1, $2, $3, $4)`, [tenantId, ref, runId, noNul(data)]);
    return ref;
  }

  async getBlob(tenantId: string, ref: string): Promise<string | null> {
    const { rows } = await this.db(tenantId).query(`SELECT data FROM ${this.s}.blobs WHERE tenant_id = $1 AND ref = $2`, [tenantId, ref]);
    const row = rows[0] as { data: string } | undefined;
    return row ? row.data : null;
  }

  async exportTenant(tenantId: string): Promise<TenantData> {
    const q = async <T>(sql: string) => (await this.db(tenantId).query(sql, [tenantId])).rows as T[];
    const [definitions, activations, schedules, runs, events, blobs] = await Promise.all([
      q<{ hash: string; definition: unknown }>(`SELECT hash, definition FROM ${this.s}.definitions WHERE tenant_id = $1 ORDER BY hash`),
      q<{ activation: unknown }>(`SELECT activation FROM ${this.s}.activations WHERE tenant_id = $1 ORDER BY workflow_id`),
      q<{ schedule: unknown }>(`SELECT schedule FROM ${this.s}.schedules WHERE tenant_id = $1 ORDER BY workflow_id`),
      q<{ run: unknown; state: unknown }>(`SELECT run, state FROM ${this.s}.runs WHERE tenant_id = $1 ORDER BY seq`),
      q<{ run_id: string; event: unknown }>(`SELECT run_id, event FROM ${this.s}.run_events WHERE tenant_id = $1 ORDER BY seq`),
      q<{ run_id: string; ref: string; data: string }>(`SELECT run_id, ref, data FROM ${this.s}.blobs WHERE tenant_id = $1 ORDER BY ref`),
    ]);
    return {
      definitions: definitions.map((r) => ({ hash: r.hash, definition: json<WorkflowDefinition>(r.definition) })),
      activations: activations.map((r) => json<Activation>(r.activation)),
      schedules: schedules.map((r) => json<ScheduleRecord>(r.schedule)),
      runs: runs.map((r) => {
        const run = json<RunRecord>(r.run);
        return {
          run,
          state: json<RunState>(r.state),
          events: events.filter((e) => e.run_id === run.id).map((e) => json<RunEvent>(e.event)),
          blobs: Object.fromEntries(blobs.filter((b) => b.run_id === run.id).map((b) => [b.ref, b.data])),
        };
      }),
    };
  }

  async deleteTenant(tenantId: string): Promise<void> {
    await transaction(this.db(tenantId), async (c) => {
      // Events and wait tokens go with their runs (ON DELETE CASCADE).
      for (const table of ['runs', 'blobs', 'definitions', 'activations', 'schedules']) {
        await c.query(`DELETE FROM ${this.s}.${table} WHERE tenant_id = $1`, [tenantId]);
      }
      // The inbound limiter's counters and flow control's, keyed by tenant.
      await c.query(`DELETE FROM ${this.s}.inbound_counts WHERE left(key, length($1) + 1) = $1 || chr(1)`, [tenantId]);
      await c.query(`DELETE FROM ${this.s}.flow_counters WHERE left(key, length($1) + 1) = $1 || chr(1)`, [encodeKey(tenantId)]);
    });
  }

  async deleteBlob(tenantId: string, ref: string): Promise<void> {
    await this.db(tenantId).query(`DELETE FROM ${this.s}.blobs WHERE tenant_id = $1 AND ref = $2`, [tenantId, ref]);
  }

  async setActivation(a: Activation | { tenantId: string; workflowId: string; definitionHash: null }): Promise<void> {
    if (a.definitionHash === null) {
      await this.db(a.tenantId).query(`DELETE FROM ${this.s}.activations WHERE tenant_id = $1 AND workflow_id = $2`, [a.tenantId, a.workflowId]);
      return;
    }
    await this.db(a.tenantId).query(
      `INSERT INTO ${this.s}.activations (tenant_id, workflow_id, definition_hash, activation) VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (tenant_id, workflow_id) DO UPDATE SET definition_hash = EXCLUDED.definition_hash, activation = EXCLUDED.activation`,
      [a.tenantId, a.workflowId, a.definitionHash, toJson(a)],
    );
  }

  async getActivation(tenantId: string, workflowId: string): Promise<Activation | null> {
    const { rows } = await this.db(tenantId).query(`SELECT activation FROM ${this.s}.activations WHERE tenant_id = $1 AND workflow_id = $2`, [tenantId, workflowId]);
    const row = rows[0] as { activation: unknown } | undefined;
    return row ? json<Activation>(row.activation) : null;
  }

  async findEventListeners(tenantId: string, eventType: string): Promise<Activation[]> {
    // An App event trigger's event, or the one its activation records — a custom trigger's.
    const { rows } = await this.db(tenantId).query(
      `SELECT a.activation FROM ${this.s}.activations a
       JOIN ${this.s}.definitions d ON d.tenant_id = a.tenant_id AND d.hash = a.definition_hash
       WHERE a.tenant_id = $1 AND (d.trigger_event = $2 OR a.activation->>'event' = $2)
       ORDER BY a.workflow_id`,
      [tenantId, eventType],
    );
    return (rows as Array<{ activation: unknown }>).map((r) => json<Activation>(r.activation));
  }

  async putSchedule(schedule: ScheduleRecord): Promise<void> {
    await this.db(schedule.tenantId).query(
      `INSERT INTO ${this.s}.schedules (tenant_id, workflow_id, next_at, schedule) VALUES ($1, $2, $3::timestamptz, $4::jsonb)
       ON CONFLICT (tenant_id, workflow_id) DO UPDATE SET next_at = EXCLUDED.next_at, schedule = EXCLUDED.schedule`,
      [schedule.tenantId, schedule.workflowId, schedule.nextAt, toJson(schedule)],
    );
  }

  async deleteSchedule(tenantId: string, workflowId: string): Promise<void> {
    await this.db(tenantId).query(`DELETE FROM ${this.s}.schedules WHERE tenant_id = $1 AND workflow_id = $2`, [tenantId, workflowId]);
  }

  async dueSchedules(now: string, limit: number): Promise<ScheduleRecord[]> {
    // Across tenants by design: the scheduler polls for every tenant's ticks.
    const { rows } = await this.db(null).query(`SELECT schedule FROM ${this.s}.schedules WHERE next_at <= $1::timestamptz ORDER BY next_at LIMIT $2`, [now, limit]);
    return (rows as Array<{ schedule: unknown }>).map((r) => json<ScheduleRecord>(r.schedule));
  }

  async advanceSchedule(tenantId: string, workflowId: string, fromNextAt: string, toNextAt: string): Promise<boolean> {
    // Compares the stored string, as the in-memory adapter does, so only the worker holding that exact tick wins.
    const { rowCount } = await this.db(tenantId).query(
      `UPDATE ${this.s}.schedules SET next_at = $4::timestamptz, schedule = jsonb_set(schedule, '{nextAt}', to_jsonb($4::text)), claimed_until = NULL
       WHERE tenant_id = $1 AND workflow_id = $2 AND schedule ->> 'nextAt' = $3`,
      [tenantId, workflowId, fromNextAt, toNextAt],
    );
    return rowCount === 1;
  }

  async claimSchedules(now: string, limit: number, leaseMs: number): Promise<ScheduleRecord[]> {
    // Workers running the scheduler at once each take different due schedules.
    const t = this.clock.now();
    const { rows } = await this.db(null).query(
      `UPDATE ${this.s}.schedules s SET claimed_until = $3
       FROM (SELECT tenant_id, workflow_id FROM ${this.s}.schedules
             WHERE next_at <= $1::timestamptz AND (claimed_until IS NULL OR claimed_until <= $4)
             ORDER BY next_at LIMIT $2 FOR UPDATE SKIP LOCKED) d
       WHERE s.tenant_id = d.tenant_id AND s.workflow_id = d.workflow_id
       RETURNING s.schedule`,
      [now, limit, t + leaseMs, t],
    );
    return (rows as Array<{ schedule: unknown }>).map((r) => json<ScheduleRecord>(r.schedule)).sort((a, b) => a.nextAt.localeCompare(b.nextAt));
  }

  async claimOnce(key: string, ttlMs: number): Promise<boolean> {
    const now = this.clock.now();
    // Claims and counters have no tenant column, so any role may use them: no scan across tenants.
    const { rowCount } = await this.pool.query(
      `INSERT INTO ${this.s}.claims (claim_key, until_ms) VALUES ($1, $2)
       ON CONFLICT (claim_key) DO UPDATE SET until_ms = EXCLUDED.until_ms WHERE claims.until_ms <= $3
       RETURNING 1`,
      [encodeKey(key), now + ttlMs, now],
    );
    return rowCount === 1;
  }

  async releaseClaim(key: string): Promise<void> {
    await this.pool.query(`DELETE FROM ${this.s}.claims WHERE claim_key = $1`, [encodeKey(key)]);
  }

  /** Counters for throttles and debounce: one statement, so concurrent bumps all count. */
  async bump(key: string, by: number, ttlMs: number): Promise<number> {
    const now = this.clock.now();
    const { rows } = await this.pool.query(
      `INSERT INTO ${this.s}.flow_counters AS f (key, n, until_ms) VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET
         n = CASE WHEN f.until_ms <= $4 THEN $2 ELSE f.n + $2 END,
         until_ms = CASE WHEN f.until_ms <= $4 THEN $3 ELSE GREATEST(f.until_ms, $3) END
       RETURNING n`,
      [encodeKey(key), by, now + ttlMs, now],
    );
    return Number((rows[0] as { n: string | number }).n);
  }
}

/**
 * Storage on Postgres. Run `migrate` first. With `queue` —
 * a {@link postgresQueue} on the same schema — saves queue their jobs in
 * their own transaction; {@link postgresAdapters} builds both so.
 */
export function postgresStorage(pool: PgPool, options: PostgresStorageOptions & { queue?: QueueAdapter } = {}): StorageAdapter {
  return new PostgresStorage(pool, options.clock ?? systemClock, options.schema ?? DEFAULT_SCHEMA, options.queue, !!options.rowLevelSecurity, options.onCreateRun);
}

/** Options for {@link postgresStorage} and {@link postgresAdapters}: the adapters' own, and a host's write with each run created. */
export interface PostgresStorageOptions extends PostgresAdapterOptions {
  /**
   * A host's own write in the transaction that creates each run, such as
   * counting it against a plan by its `hostRef`: `tx` is that transaction's
   * connection, so what it writes commits with the run or not at all, and a
   * crash can't keep one without the other. Throw to refuse the run. With
   * row-level security, `tx` is scoped to the run's tenant; set your own
   * tables' settings on it with `set_config(…, true)`.
   */
  onCreateRun?: CreateRunHook<PgQueryable>;
}

/**
 * Storage and a queue on one Postgres database, linked so that a save and
 * the jobs it queues commit together (the outbox). Pass both to
 * `createRuntime`. Run `migrate` first.
 */
export function postgresAdapters(pool: PgPool, options: PostgresStorageOptions = {}): { storage: StorageAdapter; queue: QueueAdapter } {
  const queue = postgresQueue(pool, options);
  return { storage: postgresStorage(pool, { ...options, queue }), queue };
}

/* ---------------------------------- queue ---------------------------------- */

interface JobRow {
  id: string;
  kind: JobKind;
  tenant_id: string;
  run_id: string;
  wait_id: string | null;
  workflow_key: string | null;
  workflow_cap: number | null;
  rank: string | number;
  seq: string | number;
  deliveries: number;
  priority: number;
  place: string | number;
}

/**
 * A fair queue on Postgres, with the in-memory queue's ordering: each
 * tenant's jobs get increasing ranks from the point it joined (never behind
 * the highest rank dequeued), and workers lease in (rank, seq) order with
 * `FOR UPDATE SKIP LOCKED`, so a large backlog can't starve a small tenant.
 */
class PostgresQueue implements QueueAdapter {
  /** Honours `tenants` in dequeue. */
  readonly tenantFilter = true;

  private readonly s: string;
  private readonly schema: string;

  constructor(
    private readonly pool: PgPool,
    private readonly clock: Clock | null,
    schema: string,
    private readonly rls = false,
  ) {
    this.schema = schemaName(schema);
    this.s = `"${this.schema}"`;
  }

  /** The pool, scoped to a tenant — or to every tenant — when row-level security is on. */
  private db(tenantId: string | null): ScopedPool {
    return scoped(this.pool, this.rls, tenantId === null ? 'all' : { tenantId }, this.s);
  }

  /** @internal The schema, so a storage can check it shares it. */
  get schemaName(): string {
    return this.schema;
  }

  /** Now in ms: the injected clock's, or the database's. */
  private async now(c: PgQueryable): Promise<number> {
    if (this.clock) return this.clock.now();
    const { rows } = await c.query(`SELECT ${DB_NOW} AS now`);
    return Number((rows[0] as { now: string | number }).now);
  }

  async enqueue(job: Omit<Job, 'id'> & { id?: string }, runAt?: number): Promise<void> {
    await this.insertJob(this.db(job.tenantId), job, runAt);
  }

  /**
   * @internal Adds a job on `c`, which may be a storage save's transaction
   *. One not due yet goes to `timers`, and into the fair line
   * when it comes due.
   */
  async insertJob(c: PgQueryable, job: Omit<Job, 'id'> & { id?: string }, runAt?: number, deliveries = 0): Promise<void> {
    const id = job.id ?? newId('job', Date.now());
    if (runAt !== undefined && runAt > (await this.now(c))) {
      await c.query(
        `WITH gone AS (DELETE FROM ${this.s}.jobs WHERE id = $1 AND $11::boolean)
         INSERT INTO ${this.s}.timers (id, kind, tenant_id, run_id, wait_id, workflow_key, workflow_cap, priority, run_at, deliveries)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO UPDATE SET kind = EXCLUDED.kind, tenant_id = EXCLUDED.tenant_id, run_id = EXCLUDED.run_id, wait_id = EXCLUDED.wait_id,
           workflow_key = EXCLUDED.workflow_key, workflow_cap = EXCLUDED.workflow_cap, priority = EXCLUDED.priority, run_at = EXCLUDED.run_at, deliveries = EXCLUDED.deliveries`,
        [
          id,
          job.kind,
          job.tenantId,
          job.runId,
          job.waitId ?? null,
          job.workflowKey === undefined ? null : encodeKey(job.workflowKey),
          job.workflowCap ?? null,
          Math.max(-1, Math.min(1, Math.round(job.priority ?? 0))),
          runAt,
          deliveries,
          job.id !== undefined,
        ],
      );
      return;
    }
    if (job.id !== undefined) await c.query(`DELETE FROM ${this.s}.timers WHERE id = $1`, [job.id]);
    const at = runAt ?? this.clock?.now() ?? null;
    // The tenant's rank and the job in one statement: one past the tenant's
    // highest rank still queued, and never behind the floor, so a tenant
    // rejoining after its queue drained starts at the floor, not ahead of
    // everyone. The rank is read, not counted in a row of its own: enqueues
    // never wait on each other (wave 4). Two at once may share a rank, and
    // enqueue order breaks the tie.
    await c.query(
      `WITH f AS (SELECT rank_floor FROM ${this.s}.queue_meta WHERE id = 1),
       m AS (SELECT max(rank) AS top FROM ${this.s}.jobs WHERE tenant_id = $2),
       r AS (SELECT GREATEST(f.rank_floor, coalesce(m.top, f.rank_floor)) + 1 AS rank FROM f, m)
       INSERT INTO ${this.s}.jobs (id, kind, tenant_id, run_id, wait_id, workflow_key, workflow_cap, run_at, rank, deliveries, priority)
       SELECT $1, $3, $2, $4, $5, $6, $7, coalesce($8::bigint, ${DB_NOW}), r.rank, $10, $9 FROM r
       ON CONFLICT (id) DO UPDATE SET
         kind = EXCLUDED.kind, tenant_id = EXCLUDED.tenant_id, run_id = EXCLUDED.run_id, wait_id = EXCLUDED.wait_id,
         workflow_key = EXCLUDED.workflow_key, workflow_cap = EXCLUDED.workflow_cap, run_at = EXCLUDED.run_at, priority = EXCLUDED.priority,
         rank = EXCLUDED.rank, seq = EXCLUDED.seq, lease = NULL, lease_until = NULL, deliveries = EXCLUDED.deliveries`,
      [
        id,
        job.tenantId,
        job.kind,
        job.runId,
        job.waitId ?? null,
        job.workflowKey === undefined ? null : encodeKey(job.workflowKey),
        job.workflowCap ?? null,
        at,
        Math.max(-1, Math.min(1, Math.round(job.priority ?? 0))),
        deliveries,
      ],
    );
  }

  /** Moves timers that have come due into the fair line, at most `limit` at once. */
  private async promote(c: PgQueryable, now: number, limit: number): Promise<void> {
    const { rows } = await c.query(
      `DELETE FROM ${this.s}.timers WHERE id IN (SELECT id FROM ${this.s}.timers WHERE run_at <= $1 ORDER BY run_at LIMIT $2 FOR UPDATE SKIP LOCKED)
       RETURNING id, kind, tenant_id, run_id, wait_id, workflow_key, workflow_cap, priority, run_at, deliveries`,
      [now, limit],
    );
    const due = (rows as Array<JobRow & { run_at: string | number }>).sort((a, b) => Number(a.run_at) - Number(b.run_at));
    for (const t of due) {
      const job = { id: t.id, kind: t.kind, tenantId: t.tenant_id, runId: t.run_id, ...(t.wait_id ? { waitId: t.wait_id } : {}), ...(t.workflow_key !== null ? { workflowKey: decodeKey(t.workflow_key) } : {}), ...(t.workflow_cap !== null ? { workflowCap: t.workflow_cap } : {}), ...(t.priority ? { priority: t.priority } : {}) };
      await this.insertJob(c, job, Number(t.run_at), t.deliveries);
    }
  }

  /** @internal Acks on `c`, a storage save's transaction. A job whose lease another worker took is left alone. */
  async ackOn(c: PgQueryable, job: LeasedJob): Promise<void> {
    await c.query(`DELETE FROM ${this.s}.jobs WHERE id = $1 AND lease = $2`, [job.id, job.lease]);
  }

  async tenantLag(limit: number): Promise<Array<{ tenantId: string; due: number; oldestDueMs: number }>> {
    const now = await this.now(this.db(null));
    const { rows } = await this.db(null).query(
      `SELECT tenant_id, count(*)::int AS due, min(run_at) AS oldest FROM ${this.s}.jobs
       WHERE run_at <= $1 AND (lease IS NULL OR lease_until <= $1) GROUP BY tenant_id ORDER BY min(run_at) LIMIT $2`,
      [now, limit],
    );
    return (rows as Array<{ tenant_id: string; due: number; oldest: string | number }>).map((r) => ({ tenantId: r.tenant_id, due: r.due, oldestDueMs: now - Number(r.oldest) }));
  }

  async jobsFor(tenantId: string, runId: string): Promise<Array<Pick<Job, 'kind' | 'waitId'>>> {
    const { rows } = await this.db(tenantId).query(
      `SELECT kind, wait_id FROM ${this.s}.jobs WHERE tenant_id = $1 AND run_id = $2 UNION ALL SELECT kind, wait_id FROM ${this.s}.timers WHERE tenant_id = $1 AND run_id = $2`,
      [tenantId, runId],
    );
    return (rows as Array<{ kind: JobKind; wait_id: string | null }>).map((r) => ({ kind: r.kind, ...(r.wait_id ? { waitId: r.wait_id } : {}) }));
  }

  async dequeue(o: DequeueOptions): Promise<LeasedJob[]> {
    if (o.limit <= 0) return [];
    return transaction(this.db(null), async (c) => {
      const now = await this.now(c);
      await this.promote(c, now, Math.max(o.limit * 4, 100));
      const picked: Array<{ row: JobRow; lease: string }> = [];
      const leasedBy = new Map<string, number>();
      const leasedByKey = new Map<string, number>();
      // Tenants and workflow keys to pass over: at their cap, or held by another worker.
      // Dedicated workers: another pool's tenants are never leased here.
      const skipTenants = new Set<string>(o.tenants?.except ?? []);
      const skipKeys = new Set<string>();
      const locked = new Set<string>();
      const countedKeys = new Set<string>();
      const batch = Math.max(o.limit * 2, 16);
      // High-priority jobs sit up to PRIORITY_PLACES before rank 0.
      let after: [number, number] = [Number.MIN_SAFE_INTEGER, -1];

      for (let round = 0; round < 20 && picked.length < o.limit; round++) {
        const { rows } = await c.query(
          `SELECT id, kind, tenant_id, run_id, wait_id, workflow_key, workflow_cap, rank, seq, deliveries, priority, rank - priority * ${PRIORITY_PLACES} AS place
           FROM ${this.s}.jobs
           WHERE run_at <= $1 AND (lease IS NULL OR lease_until <= $1)
             AND (rank - priority * ${PRIORITY_PLACES}, seq) > ($2::bigint, $3::bigint)
             AND NOT (tenant_id = ANY($4::text[]))
             AND (workflow_key IS NULL OR NOT (workflow_key = ANY($5::text[])))
             AND ($7::text[] IS NULL OR tenant_id = ANY($7::text[]))
           ORDER BY rank - priority * ${PRIORITY_PLACES}, seq
           LIMIT $6
           FOR UPDATE SKIP LOCKED`,
          [now, after[0], after[1], [...skipTenants], [...skipKeys], batch, o.tenants?.only ? [...o.tenants.only] : null],
        );
        const candidates = rows as JobRow[];
        if (!candidates.length) break;
        const last = candidates[candidates.length - 1];
        after = [Number(last.place), Number(last.seq)];

        // A cap counts leases, so two workers counting at once could both take
        // the last slot. Each tenant a cap applies to is held by one worker per
        // transaction; another worker skips it rather than waiting.
        const capped = (j: JobRow) => Boolean(o.tenantCap) || Boolean(j.workflow_key && j.workflow_cap);
        const toLock = [...new Set(candidates.filter((j) => capped(j) && !locked.has(j.tenant_id) && !skipTenants.has(j.tenant_id)).map((j) => j.tenant_id))];
        if (toLock.length) {
          const { rows: got } = await c.query(`SELECT t, pg_try_advisory_xact_lock(hashtextextended($2 || t, 0)) AS ok FROM unnest($1::text[]) AS t`, [
            toLock,
            `${this.schema}\u0001queue\u0001`,
          ]);
          const newly: string[] = [];
          for (const g of got as Array<{ t: string; ok: boolean }>) {
            if (g.ok) {
              locked.add(g.t);
              newly.push(g.t);
            } else skipTenants.add(g.t);
          }
          const keys = [
            ...new Set(candidates.filter((j) => j.workflow_key && j.workflow_cap && locked.has(j.tenant_id) && !countedKeys.has(j.workflow_key)).map((j) => j.workflow_key!)),
          ];
          const tenants = o.tenantCap ? newly : [];
          if (tenants.length || keys.length) {
            const { rows: counts } = await c.query(
              `SELECT 't' AS k, tenant_id AS v, count(*)::int AS n FROM ${this.s}.jobs
               WHERE tenant_id = ANY($1::text[]) AND lease IS NOT NULL AND lease_until > $3 GROUP BY tenant_id
               UNION ALL
               SELECT 'w', workflow_key, count(*)::int FROM ${this.s}.jobs
               WHERE workflow_key = ANY($2::text[]) AND lease IS NOT NULL AND lease_until > $3 GROUP BY workflow_key`,
              [tenants, keys, now],
            );
            for (const k of keys) countedKeys.add(k);
            for (const r of counts as Array<{ k: 't' | 'w'; v: string; n: number }>) (r.k === 't' ? leasedBy : leasedByKey).set(r.v, r.n);
          }
        }

        for (const j of candidates) {
          if (picked.length >= o.limit) break;
          if (skipTenants.has(j.tenant_id) || (j.workflow_key && skipKeys.has(j.workflow_key))) continue;
          const cap = o.tenantCap?.(j.tenant_id) ?? Infinity;
          if ((leasedBy.get(j.tenant_id) ?? 0) >= cap) {
            skipTenants.add(j.tenant_id);
            continue;
          }
          if (j.workflow_key && j.workflow_cap && (leasedByKey.get(j.workflow_key) ?? 0) >= j.workflow_cap) {
            skipKeys.add(j.workflow_key);
            continue;
          }
          picked.push({ row: j, lease: newId('lease', Date.now()) });
          leasedBy.set(j.tenant_id, (leasedBy.get(j.tenant_id) ?? 0) + 1);
          if (j.workflow_key) leasedByKey.set(j.workflow_key, (leasedByKey.get(j.workflow_key) ?? 0) + 1);
        }
        if (candidates.length < batch) break;
      }

      if (!picked.length) return [];
      const floor = Math.max(...picked.map((p) => Number(p.row.rank)));
      // The floor row is the one point every dequeue could write, so it's touched last, just before commit,
      // and only once it is a few ranks behind: a floor that lags puts a tenant rejoining the line a
      // little earlier, and no longer makes every dequeue wait on one row lock.
      await c.query(
        `WITH l AS (SELECT * FROM unnest($1::text[], $2::text[]) AS l(id, lease)),
         u AS (UPDATE ${this.s}.jobs j SET lease = l.lease, lease_until = $3, deliveries = j.deliveries + 1 FROM l WHERE j.id = l.id)
         UPDATE ${this.s}.queue_meta SET rank_floor = $4 WHERE id = 1 AND rank_floor < $4 - ${FLOOR_LAG}`,
        [picked.map((p) => p.row.id), picked.map((p) => p.lease), now + o.leaseMs, floor],
      );
      return picked.map(({ row: j, lease }) => ({
        id: j.id,
        kind: j.kind,
        tenantId: j.tenant_id,
        runId: j.run_id,
        waitId: j.wait_id ?? undefined,
        workflowKey: j.workflow_key === null ? undefined : decodeKey(j.workflow_key),
        workflowCap: j.workflow_cap ?? undefined,
        ...(j.priority ? { priority: j.priority } : {}),
        lease,
        deliveries: j.deliveries + 1,
      }));
    });
  }

  async ack(job: LeasedJob): Promise<void> {
    await this.ackOn(this.db(job.tenantId), job);
  }

  async release(job: LeasedJob, runAt?: number): Promise<void> {
    if (runAt !== undefined && runAt > (await this.now(this.db(job.tenantId)))) {
      // Due later: back to timers, keeping its deliveries.
      await this.db(job.tenantId).query(
        `WITH d AS (DELETE FROM ${this.s}.jobs WHERE id = $1 AND lease = $2 RETURNING id, kind, tenant_id, run_id, wait_id, workflow_key, workflow_cap, priority, deliveries)
         INSERT INTO ${this.s}.timers (id, kind, tenant_id, run_id, wait_id, workflow_key, workflow_cap, priority, run_at, deliveries)
         SELECT id, kind, tenant_id, run_id, wait_id, workflow_key, workflow_cap, priority, $3, deliveries FROM d
         ON CONFLICT (id) DO UPDATE SET run_at = EXCLUDED.run_at, deliveries = EXCLUDED.deliveries`,
        [job.id, job.lease, runAt],
      );
      return;
    }
    await this.db(job.tenantId).query(`UPDATE ${this.s}.jobs SET lease = NULL, lease_until = NULL, run_at = coalesce($3::bigint, ${DB_NOW}) WHERE id = $1 AND lease = $2`, [
      job.id,
      job.lease,
      runAt ?? this.clock?.now() ?? null,
    ]);
  }

  async extend(job: LeasedJob, leaseMs: number): Promise<boolean> {
    const { rowCount } = await this.db(job.tenantId).query(
      `WITH n AS (SELECT coalesce($3::bigint, ${DB_NOW}) AS now)
       UPDATE ${this.s}.jobs SET lease_until = n.now + $4 FROM n WHERE id = $1 AND lease = $2 AND lease_until > n.now`,
      [job.id, job.lease, this.clock?.now() ?? null, leaseMs],
    );
    return rowCount === 1;
  }

  async deleteTenant(tenantId: string): Promise<number> {
    return transaction(this.db(tenantId), async (c) => {
      const { rowCount } = await c.query(`DELETE FROM ${this.s}.jobs WHERE tenant_id = $1`, [tenantId]);
      const { rowCount: timers } = await c.query(`DELETE FROM ${this.s}.timers WHERE tenant_id = $1`, [tenantId]);
      await c.query(`DELETE FROM ${this.s}.queue_tenants WHERE tenant_id = $1`, [tenantId]);
      return (rowCount ?? 0) + (timers ?? 0);
    });
  }

  async stats() {
    const now = await this.now(this.db(null));
    // A whole-table scan, which is fine: the queue holds only pending work.
    const { rows } = await this.db(null).query(
      `SELECT
         count(*) FILTER (WHERE (lease IS NULL OR lease_until <= $1) AND run_at <= $1)::int AS due,
         count(*) FILTER (WHERE (lease IS NULL OR lease_until <= $1) AND run_at > $1)::int AS delayed,
         count(*) FILTER (WHERE lease IS NOT NULL AND lease_until > $1)::int AS leased,
         count(*) FILTER (WHERE lease IS NOT NULL AND lease_until <= $1)::int AS expired,
         min(run_at) FILTER (WHERE (lease IS NULL OR lease_until <= $1) AND run_at <= $1) AS oldest
       FROM ${this.s}.jobs`,
      [now],
    );
    // Timers that came due but haven't moved to the line yet are due too.
    const { rows: t } = await this.db(null).query(
      `SELECT count(*) FILTER (WHERE run_at <= $1)::int AS due, count(*) FILTER (WHERE run_at > $1)::int AS delayed, min(run_at) FILTER (WHERE run_at <= $1) AS oldest FROM ${this.s}.timers`,
      [now],
    );
    const r = rows[0] as { due: number; delayed: number; leased: number; expired: number; oldest: string | number | null };
    const x = t[0] as { due: number; delayed: number; oldest: string | number | null };
    const oldest = [r.oldest, x.oldest].filter((v) => v !== null).map(Number);
    return { due: r.due + x.due, delayed: r.delayed + x.delayed, leased: r.leased, oldestDueMs: oldest.length ? now - Math.min(...oldest) : null, expiredLeases: r.expired };
  }
}

/**
 * Inbound rate limits shared by every instance: one-minute windows
 * counted in Postgres. Pass it as the runtime's `inboundLimit`.
 */
export function postgresInboundLimiter(pool: PgPool, options: PostgresAdapterOptions & { perMinute: PerMinute }): InboundLimit {
  const s = `"${schemaName(options.schema ?? DEFAULT_SCHEMA)}"`;
  const clock = options.clock ?? systemClock;
  let calls = 0;
  return async (r) => {
    const max = typeof options.perMinute === 'function' ? options.perMinute(r) : options.perMinute;
    if (!max || !Number.isFinite(max)) return true;
    const t = clock.now();
    const window = Math.floor(t / 60_000);
    const { rows } = await pool.query(
      `INSERT INTO ${s}.inbound_counts (key, win, n) VALUES ($1, $2, 1)
       ON CONFLICT (key, win) DO UPDATE SET n = ${s}.inbound_counts.n + 1 RETURNING n`,
      [`${r.tenantId}\u0001${r.kind}`, window]
    );
    // Old windows go now and then, not on every request.
    if (++calls % 500 === 0) await pool.query(`DELETE FROM ${s}.inbound_counts WHERE win < $1`, [window - 5]);
    const n = (rows[0] as { n: number }).n;
    return n <= max ? true : { allowed: false, retryAfterSeconds: Math.ceil(((window + 1) * 60_000 - t) / 1000) };
  };
}

/** A fair queue on Postgres. Run `migrate` first. */
export function postgresQueue(pool: PgPool, options: PostgresAdapterOptions = {}): QueueAdapter {
  return new PostgresQueue(pool, options.clock ?? null, options.schema ?? DEFAULT_SCHEMA, !!options.rowLevelSecurity);
}

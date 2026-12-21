import { readFileSync, readdirSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import Ajv2020 from 'ajv/dist/2020';
import {
  migrate,
  validate,
  FormatVersionError,
  workflowSchema,
  definitionHash,
  canonicalJson,
  sha256,
  parseCron,
  nextRuns,
  describeCron,
  loopBody,
  loopOf,
  topoOrder,
  SCHEMA_VERSION,
  type WorkflowDefinition,
} from '../index';

const fixture = (dir: string, name: string) =>
  JSON.parse(readFileSync(new URL(`../../spec/fixtures/${dir}/${name}`, import.meta.url), 'utf8')) as WorkflowDefinition;
const fixtures = (dir: string) => readdirSync(new URL(`../../spec/fixtures/${dir}/`, import.meta.url)).filter((f) => f.endsWith('.json'));

const base = (): WorkflowDefinition => ({
  id: 'wf_test',
  schemaVersion: 1,
  name: 'Test',
  nodes: [
    { id: 'form', type: 'trigger.form', settings: { form: 'signup' } },
    { id: 'route', type: 'logic.if', settings: { logic: 'all', conditions: [{ left: '{{form.score}}', op: 'gte', right: '70' }] } },
    { id: 'hot', type: 'slack.message', settings: { connection: 'conn_1', channel: '#sales', message: 'Hot: {{form.company | upper}}' } },
    { id: 'end', type: 'flow.end', settings: { status: 'succeeded' } },
  ],
  edges: [
    { id: 'e1', from: 'form', to: 'route' },
    { id: 'e2', from: 'route', to: 'hot', port: 'true' },
    { id: 'e3', from: 'hot', to: 'end' },
    { id: 'e4', from: 'route', to: 'end', port: 'false' },
  ],
});
const codes = (def: unknown, opts?: Parameters<typeof validate>[1]) => validate(def, opts).issues.map((i) => i.code);

describe('validate', () => {
  it('reports a definition without node or edge lists instead of throwing', () => {
    // Regression, found by the fuzz tests: `{ schemaVersion: 1 }` crashed migrate and validate.
    expect(() => migrate({ schemaVersion: 1 })).not.toThrow();
    const r = validate({ id: 'wf', schemaVersion: 1, name: 'x' });
    expect(r.ok).toBe(false);
    expect(r.issues.map((i) => i.path)).toEqual(expect.arrayContaining(['/nodes', '/edges']));
  });

  it('accepts a valid workflow', () => {
    expect(validate(base())).toEqual({ ok: true, issues: [] });
  });

  it('validates every example in the spec', async () => {
    // As a runtime that runs the sandbox sees them: Run code is registered, not built in.
    const { createStepRegistry } = await import('../steps/registry');
    const { CODE_STEP } = await import('../steps/code');
    for (const f of fixtures('valid')) {
      const r = validate(fixture('valid', f), { registry: createStepRegistry([CODE_STEP]) });
      expect(r.issues.filter((i) => i.level === 'error'), f).toEqual([]);
    }
  });

  it('reports each invalid fixture with the code its name gives', () => {
    for (const f of fixtures('invalid')) {
      const code = f.replace(/\.json$/, '').replace(/-\d+$/, '');
      expect(codes(fixture('invalid', f)), f).toContain(code);
    }
  });

  it('refuses a newer format with “upgrade the runtime” (GOV-07)', () => {
    const r = validate({ ...base(), schemaVersion: SCHEMA_VERSION + 1 });
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toMatchObject({ code: 'format.version', message: expect.stringContaining('upgrade') });
  });

  it('needs exactly one trigger', () => {
    const d = base();
    d.nodes = d.nodes.filter((n) => n.id !== 'form');
    d.edges = d.edges.filter((e) => e.from !== 'form');
    expect(codes(d)).toContain('trigger.none');
    const two = base();
    two.nodes.push({ id: 'hook', type: 'trigger.webhook', settings: { path: '/x' } });
    expect(codes(two)).toContain('trigger.many');
  });

  it('checks step IDs: shape, duplicates and reserved names', () => {
    const d = base();
    d.nodes.push({ id: 'vars', type: 'util.set', settings: { name: 'a', value: '1' } });
    d.nodes.push({ id: 'count', type: 'util.set', settings: { name: 'b', value: '1' } });
    d.nodes.push({ id: '2nd', type: 'util.set', settings: { name: 'c', value: '1' } });
    d.nodes.push({ id: 'end', type: 'flow.end', settings: {} });
    const c = codes(d);
    expect(c.filter((x) => x === 'id.reserved')).toHaveLength(2);
    expect(c).toContain('id.invalid');
    expect(c).toContain('id.duplicate');
  });

  it('keeps a step named after a function added since the first release valid, with a warning, and the name meaning the step (MAP-03, MAP-04)', async () => {
    const d = fixture('valid', 'step-named-get.json') as WorkflowDefinition;
    const r = validate(d);
    // A step may have had this ID before `get` was a function: it stays valid, and says what it hides.
    expect(r.ok).toBe(true);
    expect(r.issues).toEqual([expect.objectContaining({ code: 'id.shadowsFunction', level: 'warning', nodeId: 'get' })]);
    // The function is out of reach in this workflow: calling it is flagged while editing.
    const call = structuredClone(d);
    call.nodes[2].settings = { name: 'copy', value: '{{get(start, "plan")}}' };
    expect(validate(call).issues.map((i) => i.code)).toContain('template.function');
    // Elsewhere it's a function, as before.
    const elsewhere = structuredClone(d);
    elsewhere.nodes[1].id = 'lookup';
    elsewhere.edges = [{ id: 'e1', from: 'start', to: 'lookup' }, { id: 'e2', from: 'lookup', to: 'use' }];
    elsewhere.nodes[2].settings = { name: 'copy', value: '{{get(start, "plan", "free")}}' };
    expect(validate(elsewhere).issues).toEqual([]);
    // At run time `get` is the step.
    const { createTestRuntime } = await import('../testing');
    const h = createTestRuntime();
    const run = await h.runtime.start(d, { plan: 'pro' }, { tenantId: 't1' });
    await h.settle();
    expect((await h.runtime.get('t1', run.id))!.steps.use.output).toEqual({ name: 'copy', value: 'pro' });
  });

  it('runs two connections from one output in parallel, but not inside a loop (FLW-14)', () => {
    const d = base();
    d.nodes.push({ id: 'cold', type: 'flow.end', settings: {} });
    d.edges.push({ id: 'e5', from: 'route', to: 'cold', port: 'true' });
    expect(codes(d)).not.toContain('edge.fanout');
    expect(validate(d).ok).toBe(true);
    expect(migrate(d).definition.requires).toEqual(['parallelBranches']);
  });

  it('accepts an error output on any step but a trigger, and declares the feature (RUN-30)', () => {
    const d = base();
    d.edges.push({ id: 'e5', from: 'hot', to: 'end', port: 'error' });
    expect(validate(d).issues.filter((i) => i.edgeId === 'e5')).toEqual([]);
    expect(migrate(d).definition.requires).toEqual(['errorOutputs']);
    d.edges.push({ id: 'e6', from: 'form', to: 'end', port: 'error' });
    expect(validate(d).issues.find((i) => i.edgeId === 'e6')?.code).toBe('edge.port');
  });

  it('accepts a Merge that waits for every branch, and declares the feature (FLW-14)', () => {
    const d = base();
    d.nodes.push({ id: 'join', type: 'logic.merge', settings: { mode: 'all' } });
    d.edges.push({ id: 'e6', from: 'end', to: 'join' });
    expect(validate(d).issues.filter((i) => i.code === 'feature.unsupported')).toEqual([]);
    expect(migrate(d).definition.requires).toEqual(['parallelBranches']);
  });

  it('refuses a definition that requires a feature this runtime doesn’t know, and keeps `requires` up to date', () => {
    const d = { ...base(), requires: ['teleportation'] };
    expect(validate(d).issues.find((i) => i.path === '/requires')?.code).toBe('feature.unsupported');
    // A declared feature the definition no longer uses stays declared: only a writer drops it.
    expect(migrate({ ...base(), requires: ['errorOutputs'] }).definition.requires).toEqual(['errorOutputs']);
    expect(migrate(base()).definition.requires).toBeUndefined();
    expect(validate({ ...base(), requires: 'errorOutputs' }).issues.some((i) => i.code === 'format.shape' && i.path === '/requires')).toBe(true);
  });

  it('checks edges: ports, dangling, self, into a trigger, duplicates', () => {
    const d = base();
    d.edges.push({ id: 'e5', from: 'hot', to: 'end', port: 'maybe' });
    d.edges.push({ id: 'e6', from: 'end', to: 'ghost' });
    d.edges.push({ id: 'e7', from: 'end', to: 'end' });
    d.edges.push({ id: 'e8', from: 'end', to: 'form' });
    d.edges.push({ id: 'e1', from: 'form', to: 'route' });
    const c = codes(d);
    for (const code of ['edge.port', 'edge.dangling', 'edge.self', 'edge.toTrigger', 'edge.duplicate']) expect(c).toContain(code);
  });

  it('finds cycles and unreachable steps', () => {
    const d = base();
    d.nodes.push({ id: 'a', type: 'util.set', settings: { name: 'x', value: '1' } });
    d.nodes.push({ id: 'b', type: 'util.set', settings: { name: 'y', value: '1' } });
    d.edges.push({ id: 'e5', from: 'a', to: 'b' }, { id: 'e6', from: 'b', to: 'a' });
    const c = codes(d);
    expect(c).toContain('graph.cycle');
    expect(c).toContain('graph.unreachable');
  });

  it('checks settings against the manifest', () => {
    const d = base();
    d.nodes.push(
      { id: 'wait', type: 'logic.delay', settings: { amount: 'soon', unit: 'weeks' } },
      { id: 'sched', type: 'http.request', settings: { url: '', timeout: 900 } },
      { id: 'cronny', type: 'util.set', settings: {} }
    );
    d.edges.push({ id: 'e5', from: 'hot', to: 'wait' });
    const r = validate(d).issues;
    const on = (id: string) => r.filter((i) => i.nodeId === id).map((i) => `${i.code}:${i.field}`);
    expect(on('wait')).toEqual(expect.arrayContaining(['field.type:amount', 'field.option:unit']));
    expect(on('sched')).toEqual(expect.arrayContaining(['field.required:url', 'field.range:timeout']));
    expect(on('cronny')).toEqual(expect.arrayContaining(['field.required:name', 'field.required:value']));
  });

  it('checks cron and time zones', () => {
    const d = base();
    d.nodes[0] = { id: 'form', type: 'trigger.schedule', settings: { cron: '61 * * * *', timezone: 'Mars/Olympus' } };
    const c = codes(d);
    expect(c).toContain('field.cron');
    expect(c).toContain('field.option');
  });

  it('checks templates and references (MAP-10)', () => {
    const d = base();
    d.nodes[2].settings.message = 'Hi {{ form.name | shout }} {{ end.status }} {{ nobody.x }} {{ item }} {{ unclosed';
    const c = codes(d);
    expect(c).toEqual(expect.arrayContaining(['template.unclosed']));
    d.nodes[2].settings.message = 'Hi {{ form.name | shout }} {{ end.status }} {{ nobody.x }} {{ item }}';
    expect(codes(d)).toEqual(expect.arrayContaining(['template.pipe', 'ref.order', 'ref.unknown', 'ref.loop']));
    d.nodes[2].settings.message = '{{ secrets.KEY }} {{ vars.total }} {{ run.id }} {{ env.REGION }} {{ form.company }}';
    expect(validate(d).ok).toBe(true);
  });

  it('checks condition rows', () => {
    const d = base();
    d.nodes[1].settings.conditions = [{ left: '{{form.score}}', op: 'about', right: '1' }];
    expect(codes(d)).toContain('field.option');
    d.nodes[1].settings.conditions = [{ left: '', op: 'eq', right: '' }];
    expect(codes(d)).toContain('field.required');
  });

  it('applies a tenant’s allowlist (LIB-03, TEN-09)', () => {
    expect(codes(base(), { allowedSteps: ['Triggers', 'Logic'] })).toContain('step.notAllowed');
    expect(validate(base(), { allowedSteps: ['Triggers', 'Logic', 'slack.message'] }).ok).toBe(true);
  });

  it('checks For each loops', () => {
    const d = base();
    d.nodes.push({ id: 'each', type: 'logic.loop', settings: { items: '{{form.goals}}' } });
    d.edges = d.edges.filter((e) => e.id !== 'e3');
    d.edges.push({ id: 'e5', from: 'hot', to: 'each' }, { id: 'e6', from: 'each', to: 'end', port: 'done' });
    expect(codes(d)).toContain('loop.body');
    d.nodes.push({ id: 'inner', type: 'logic.loop', settings: { items: '{{item}}' } }, { id: 'task', type: 'util.set', settings: { name: 'n', value: '{{item}}' } });
    d.edges.push({ id: 'e7', from: 'each', to: 'inner', port: 'each' }, { id: 'e8', from: 'inner', to: 'task', port: 'each' });
    expect(codes(d)).toContain('loop.nested');
    expect(codes(d)).not.toContain('ref.loop');
  });

  it('warns about open branches', () => {
    const d = base();
    d.nodes.push({ id: 'ok', type: 'approval.request', settings: { approver: '{{form.email}}' } });
    d.edges = d.edges.filter((e) => e.id !== 'e3');
    d.edges.push({ id: 'e5', from: 'hot', to: 'ok' }, { id: 'e6', from: 'ok', to: 'end', port: 'approved' });
    const r = validate(d);
    expect(r.ok).toBe(true);
    expect(r.issues).toEqual([expect.objectContaining({ code: 'branch.open', level: 'warning' })]);
  });

  it('gives a JSON pointer for each issue on a value', () => {
    const d = base();
    d.nodes[2].settings.channel = '';
    expect(validate(d).issues[0]).toMatchObject({ path: '/nodes/2/settings/channel', nodeId: 'hot', field: 'channel' });
  });

  it('never throws on garbage', () => {
    for (const junk of [null, 42, 'x', [], { nodes: 'no' }, { nodes: [null, 1, { id: 3 }], edges: [null, { from: 1 }] }]) {
      expect(() => validate(junk)).not.toThrow();
      expect(validate(junk).ok).toBe(false);
    }
  });
});

describe('migrate', () => {
  it('migrates every format-0 fixture to a valid definition', () => {
    for (const f of fixtures('format-0')) {
      const { definition, changes, fromVersion } = migrate(fixture('format-0', f));
      expect(fromVersion, f).toBe(0);
      expect(changes.length, f).toBeGreaterThan(0);
      expect(validate(definition).issues.filter((i) => i.level === 'error'), f).toEqual([]);
    }
  });

  it('is pure and idempotent (GOV-02)', () => {
    const input = fixture('format-0', 'expense-approval.json');
    const before = JSON.stringify(input);
    const once = migrate(input);
    expect(JSON.stringify(input)).toBe(before);
    const twice = migrate(once.definition);
    expect(twice.definition).toEqual(once.definition);
    expect(twice.changes).toEqual([]);
  });

  it('gives approvals, waits and loops their first port', () => {
    const { definition } = migrate(fixture('format-0', 'expense-approval.json'));
    expect(definition.edges.find((e) => e.from === 'approve')?.port).toBe('approved');
  });

  it('keeps data it doesn’t know about (GOV-08)', () => {
    const d = { ...base(), meta: { owner: 'x' }, futureField: { a: 1 } } as WorkflowDefinition & { futureField: unknown };
    d.nodes[0].meta = { color: 'red' };
    (d.nodes[0] as unknown as Record<string, unknown>).later = true;
    const out = migrate(d).definition as typeof d;
    expect(out.meta).toEqual({ owner: 'x' });
    expect(out.futureField).toEqual({ a: 1 });
    expect((out.nodes[0] as unknown as Record<string, unknown>).later).toBe(true);
  });

  it('gives edges IDs that never collide', () => {
    const { definition } = migrate({ nodes: [], edges: [{ from: 'a', to: 'b' }, { id: 'e1', from: 'b', to: 'c' }, { id: 'e1', from: 'c', to: 'd' }] });
    const ids = definition.edges.map((e) => e.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids[1]).toBe('e1');
  });

  it('throws FormatVersionError for a newer format', () => {
    expect(() => migrate({ ...base(), schemaVersion: 99 })).toThrow(FormatVersionError);
  });

  it('runs step-level migrations (GOV-06)', async () => {
    const { createStepRegistry } = await import('../steps/registry');
    const { BUILT_IN_STEPS } = await import('../steps/manifests');
    const old = BUILT_IN_STEPS.find((m) => m.type === 'util.set')!;
    const reg = createStepRegistry([{ ...old, version: 2, migrate: (s) => ({ ...s, name: String(s.name).toLowerCase() }) }]);
    const d = base();
    d.nodes.push({ id: 'set', type: 'util.set', settings: { name: 'Total', value: '1' } });
    const out = migrate(d, reg);
    const node = out.definition.nodes.find((n) => n.id === 'set')!;
    expect(node).toMatchObject({ typeVersion: 2, settings: { name: 'total' } });
    expect(migrate(out.definition, reg).changes).toEqual([]);
  });
});

describe('the JSON Schema', () => {
  const ajv = new Ajv2020({ strict: false });
  const check = ajv.compile(workflowSchema);

  it('accepts every valid fixture and the migrated format-0 ones', () => {
    for (const f of fixtures('valid')) expect(check(fixture('valid', f)), `${f}: ${ajv.errorsText(check.errors)}`).toBe(true);
    for (const f of fixtures('format-0')) expect(check(migrate(fixture('format-0', f)).definition), f).toBe(true);
  });

  it('rejects a bad shape', () => {
    expect(check({ id: 'x', schemaVersion: 1, name: 'x', nodes: [{ id: 'vars', type: 'util.set', settings: {} }], edges: [] })).toBe(false);
    expect(check({ id: 'x', schemaVersion: 2, name: 'x', nodes: [], edges: [] })).toBe(false);
  });
});

describe('definitionHash', () => {
  it('ignores key order and changes with content', () => {
    expect(definitionHash({ a: 1, b: [1, { c: 2, d: 3 }] })).toBe(definitionHash({ b: [1, { d: 3, c: 2 }], a: 1 }));
    expect(definitionHash(base())).not.toBe(definitionHash({ ...base(), name: 'Other' }));
    expect(definitionHash(base())).toMatch(/^sha256:[0-9a-f]{16}$/);
  });

  it('is real SHA-256', () => {
    expect(sha256('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256('é'.repeat(100))).toHaveLength(64);
    expect(canonicalJson({ b: undefined, a: [undefined] })).toBe('{"a":[null]}');
  });
});

describe('cron', () => {
  it('parses fields in the right order', () => {
    // Regression: arguments were once passed as (label, min, max).
    expect(parseCron('0 9 * * 1-5')).toMatchObject({ ok: true });
    expect(parseCron('59 23 31 12 7')).toMatchObject({ ok: true });
    expect(parseCron('60 * * * *')).toMatchObject({ ok: false, error: expect.stringContaining('minute') });
    expect(parseCron('* * * *')).toMatchObject({ ok: false });
    expect(parseCron('*/0 * * * *')).toMatchObject({ ok: false });
    expect(parseCron('a * * * *')).toMatchObject({ ok: false });
  });

  it('lists next runs in the time zone', () => {
    const from = new Date('2026-10-23T12:00:00Z'); // a Friday
    const runs = nextRuns('0 9 * * 1-5', 'Europe/London', 3, from).map((d) => d.toISOString());
    expect(runs).toEqual(['2026-10-26T09:00:00.000Z', '2026-10-27T09:00:00.000Z', '2026-10-28T09:00:00.000Z']);
  });

  it('runs a time skipped in spring once, after the gap (RUN-19)', () => {
    const runs = nextRuns('30 1 * * *', 'Europe/London', 3, new Date('2026-03-28T00:00:00Z')).map((d) => d.toISOString());
    expect(runs).toEqual(['2026-03-28T01:30:00.000Z', '2026-03-29T01:30:00.000Z', '2026-03-30T00:30:00.000Z']);
  });

  it('runs a time repeated in autumn once, the first time (RUN-19)', () => {
    const runs = nextRuns('30 1 * * *', 'Europe/London', 3, new Date('2026-10-24T12:00:00Z')).map((d) => d.toISOString());
    expect(runs).toEqual(['2026-10-25T00:30:00.000Z', '2026-10-26T01:30:00.000Z', '2026-10-27T01:30:00.000Z']);
  });

  it('describes schedules', () => {
    expect(describeCron('0 9 * * 1-5')).toBe('Every weekday at 09:00');
    expect(describeCron('*/15 * * * *')).toBe('Every 15 minutes');
    expect(describeCron('0 8 1 * *')).toBe('On the 1st of every month at 08:00');
  });
});

describe('graph', () => {
  it('finds loop bodies', () => {
    const d = fixture('valid', 'tasks-for-each-goal.json');
    expect([...loopBody(d, 'goals')]).toEqual(['task']);
    expect(loopOf(d, 'task')).toBe('goals');
    expect(loopOf(d, 'summary')).toBeNull();
    expect(topoOrder(d)[0]).toBe('form');
  });
});

describe('format 0 change messages', () => {
  it('say what migration did to inline HTTP auth and to a run timeout it couldn’t read', () => {
    // Regression: the change line said auth "moved to its headers" when no header was written, and an unreadable timeout vanished silently.
    const { changes } = migrate({
      id: 'wf_old',
      name: 'Old',
      settings: { runTimeout: 'half a day' },
      nodes: [
        { id: 'start', type: 'trigger.manual', settings: {} },
        { id: 'call', type: 'http.request', name: 'Call', settings: { url: 'https://x.example', auth: 'bearer' } },
      ],
      edges: [{ id: 'e1', from: 'start', to: 'call' }],
    });
    expect(changes).toContain('Call: authentication set to none — add the key as a connection or a header');
    expect(changes.some((c) => c.includes('“half a day”'))).toBe(true);
  });
});

describe('notes and groups on the canvas (CNV-19)', () => {
  it('keeps them through migrate, needs no feature, and only warns about ones it can’t draw', () => {
    const d = fixture('valid', 'notes-and-groups.json');
    expect(migrate(d).definition.layout).toEqual(d.layout);
    expect(migrate(d).definition.requires).toBeUndefined();
    const bad = { ...d, layout: { notes: [{ id: 'n1', text: 3, x: 0, y: 0, color: 'red' }], groups: [{ id: 'n1', label: 'x', nodes: [] }, { id: 'g2', label: 'x', nodes: ['ghost'] }] } };
    const issues = validate(bad).issues.filter((i) => i.code === 'layout.invalid');
    expect(issues.map((i) => i.path)).toEqual(['/layout/notes/0/color', '/layout/notes/0/text', '/layout/groups/0', '/layout/groups/1/nodes']);
    expect(issues.every((i) => i.level === 'warning')).toBe(true);
    expect(validate(bad).ok).toBe(true);
  });
});

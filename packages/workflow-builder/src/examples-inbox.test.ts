// @vitest-environment node
/**
 * Example (c), the approval inbox (DEV-10): its backend driven in Node
 * through its route functions, on the memory adapters and a clock moved by
 * hand. The inbox is built from approval events alone (RUN-27); each
 * approver's email carries a token of their own (G-17); and every
 * permission the example claims is checked by its routes, with the
 * runtime's own check behind them.
 *
 * The example is imported dynamically so this package's own `tsc` doesn't
 * compile it with its settings; examples.test.ts compiles it with its own.
 */
import { describe, expect, it } from 'vitest';
import { join, resolve } from 'node:path';
import type { AuditEvent, RunRecord } from '@kraftwizard/workflow-core';

const INBOX = join(resolve(import.meta.dirname, '../../..'), 'examples/workflow-inbox');

interface Person {
  id: string;
  tenantId: string;
  submit: boolean;
  decideForOthers: boolean;
}
interface Item {
  id: string;
  runId: string;
  approvers: string[];
  status: string;
  onBehalf: boolean;
  form?: { fields: Array<{ name: string }> };
}
interface Mail {
  to: string[];
  text: string;
  links?: { approve: string; reject: string };
}
interface Inbox {
  runtime: { drain(): Promise<number>; get(tenantId: string, runId: string): Promise<RunRecord | null>; events(tenantId: string, runId: string): Promise<unknown[]> };
  payouts: Array<{ claimId: string; amount: number; costCentre: string }>;
  audit: AuditEvent[];
  mailbox(person: string): Mail[];
  notificationsFor(tenantId: string, person: string): Array<{ message: string }>;
  decide(tenantId: string, waitId: string, o: { by: string; override: boolean; decision: 'approved' | 'rejected'; values?: Record<string, unknown> }): Promise<RunRecord>;
}
type Route = (request: Request, params?: { waitId: string }) => Promise<Response>;
type Routes = Record<'submit' | 'claims' | 'pending' | 'decide' | 'mail' | 'notifications' | 'lookupLink' | 'decideByLink', Route>;

class Clock {
  t = Date.parse('2026-11-02T09:00:00Z');
  now() {
    return this.t;
  }
}

async function load() {
  const backend = (await import(/* @vite-ignore */ join(INBOX, 'server/backend.ts'))) as { createInbox(o: { clock: Clock; baseUrl: string }): Inbox };
  const routes = (await import(/* @vite-ignore */ join(INBOX, 'server/routes.ts'))) as { createRoutes(inbox: Inbox, personOf: () => Person): Routes };
  const people = (await import(/* @vite-ignore */ join(INBOX, 'server/people.ts'))) as { PEOPLE: Person[] };
  const clock = new Clock();
  const inbox = backend.createInbox({ clock, baseUrl: 'http://localhost:4193' });
  const person = (id: string) => people.PEOPLE.find((p) => p.id === `${id}@acme.example`)!;
  /** The routes as this person, signed in. */
  const as = (id: string) => routes.createRoutes(inbox, () => person(id));
  return { inbox, clock, as };
}

const API = 'http://localhost:4193/api';
const get = (path: string) => new Request(`${API}${path}`);
const post = (path: string, body: unknown) => new Request(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const read = async <T>(res: Promise<Response>): Promise<T> => (await (await res).json()) as T;

/** Ada claims; the run waits on the managers. Returns the claim and its request. */
async function claim({ inbox, as }: Awaited<ReturnType<typeof load>>, amount = 120) {
  const res = await as('ada').submit(post('/claims', { amount, description: 'Train to the client' }));
  expect(res.status).toBe(201);
  const created = (await res.json()) as { id: string; runId: string; requester: string };
  await inbox.runtime.drain();
  const item = (await read<Item[]>(as('max').pending(get('/inbox')))).find((i) => i.runId === created.runId)!;
  return { claim: created, item };
}

/** The token in a link's fragment, as the confirmation page reads it. */
const tokenOf = (link: string) => decodeURIComponent(new URL(link).hash.slice(1));

describe('the approval inbox example (DEV-10)', () => {
  it('starts a claim as the person signed in, and puts it in each approver’s inbox and mail with a link of their own', async () => {
    const app = await load();
    const { inbox, as } = app;
    // The requester is the session's, whatever the body says; finance can't submit.
    expect((await as('fin').submit(post('/claims', { amount: 5, description: 'Lunch' }))).status).toBe(403);
    const { claim: c, item } = await claim(app);
    expect(c.requester).toBe('ada@acme.example');

    expect(item).toMatchObject({ approvers: ['max@acme.example', 'lee@acme.example'], status: 'pending', onBehalf: false });
    expect(item.form?.fields.map((f) => f.name)).toEqual(['approvedAmount', 'costCentre', 'note']);
    expect(await read<Item[]>(as('lee').pending(get('/inbox')))).toHaveLength(1);
    expect(await read<Item[]>(as('ada').pending(get('/inbox')))).toEqual([]);
    // Finance sees every request, as one it would decide on someone's behalf.
    expect(await read<Item[]>(as('fin').pending(get('/inbox')))).toEqual([expect.objectContaining({ id: item.id, onBehalf: true })]);

    // One email each, each with its own token; none in the run's events.
    const max = await read<Mail[]>(as('max').mail(get('/mail')));
    const lee = await read<Mail[]>(as('lee').mail(get('/mail')));
    expect([max.length, lee.length, (await read<Mail[]>(as('ada').mail(get('/mail')))).length]).toEqual([1, 1, 0]);
    expect(max[0].links?.approve).toMatch(/^http:\/\/localhost:4193\/decide\?decision=approved#kwt_/);
    expect(tokenOf(max[0].links!.approve)).not.toBe(tokenOf(lee[0].links!.approve));
    const events = JSON.stringify(await inbox.runtime.events('acme', c.runId));
    expect(events).not.toContain(tokenOf(max[0].links!.approve));
    expect(events).not.toContain(tokenOf(lee[0].links!.approve));
  });

  it('decides from the inbox: an approver with the decision form, finance as an audited override, nobody else', async () => {
    const app = await load();
    const { inbox, as } = app;
    const { claim: c, item } = await claim(app);

    expect((await as('ada').decide(post(`/inbox/${item.id}`, { decision: 'approved', values: { approvedAmount: 120, costCentre: 'Sales' } }), { waitId: item.id })).status).toBe(403);
    // The answers are checked: approving needs the amount and a known cost centre, rejecting a note.
    const bad = await as('max').decide(post(`/inbox/${item.id}`, { decision: 'approved', values: { approvedAmount: 100, costCentre: 'Marketing' } }), { waitId: item.id });
    expect(bad.status).toBe(422);
    expect(((await bad.json()) as { issues: Array<{ field: string }> }).issues.map((i) => i.field)).toEqual(['costCentre']);
    const noNote = await as('max').decide(post(`/inbox/${item.id}`, { decision: 'rejected', values: {} }), { waitId: item.id });
    expect([noNote.status, ((await noNote.json()) as { issues: Array<{ field: string }> }).issues.map((i) => i.field)]).toEqual([422, ['note']]);

    const ok = await as('max').decide(post(`/inbox/${item.id}`, { decision: 'approved', values: { approvedAmount: 100, costCentre: 'Engineering' } }), { waitId: item.id });
    expect(await ok.json()).toMatchObject({ status: 'running', override: false });
    await inbox.runtime.drain();
    expect(inbox.payouts).toEqual([expect.objectContaining({ claimId: c.id, amount: 100, costCentre: 'Engineering' })]);
    expect(await read(as('ada').notifications(get('/notifications')))).toEqual([expect.objectContaining({ message: 'Approved by max@acme.example: €100 goes out with the next payroll.' })]);
    expect(await read(as('ada').claims(get('/claims')))).toEqual([expect.objectContaining({ id: c.id, runStatus: 'succeeded', decision: 'approved', decidedBy: 'max@acme.example' })]);
    // Decided once: again is a conflict, and it has left everyone's inbox.
    expect((await as('lee').decide(post(`/inbox/${item.id}`, { decision: 'rejected', values: { note: 'No' } }), { waitId: item.id })).status).toBe(409);
    expect(await read(as('lee').pending(get('/inbox')))).toEqual([]);

    // Finance isn't an approver: it decides on their behalf, and the audit says so.
    const second = await claim(app, 900);
    const override = await as('fin').decide(post(`/inbox/${second.item.id}`, { decision: 'rejected', values: { note: 'Over the travel limit' } }), { waitId: second.item.id });
    expect(await override.json()).toMatchObject({ override: true });
    expect(inbox.audit.filter((e) => e.action === 'approval.decided').at(-1)).toMatchObject({ actor: { type: 'user', id: 'fin@acme.example' }, data: { decision: 'rejected', override: true } });
    await inbox.runtime.drain();
    expect(inbox.notificationsFor('acme', 'ada@acme.example').at(-1)?.message).toBe('Rejected by fin@acme.example: Over the travel limit');

    // Behind the route, the runtime refuses someone who isn't an approver too.
    const third = await claim(app, 30);
    await expect(inbox.decide('acme', third.item.id, { by: 'ada@acme.example', override: false, decision: 'approved', values: { approvedAmount: 30, costCentre: 'Sales' } })).rejects.toThrow(
      /isn’t one of this request’s approvers/
    );
  });

  it('decides with an email link only once it is confirmed, as the link’s approver', async () => {
    const app = await load();
    const { inbox, as } = app;
    const { claim: c } = await claim(app);
    const [lee] = await read<Mail[]>(as('lee').mail(get('/mail')));
    const [max] = await read<Mail[]>(as('max').mail(get('/mail')));
    const token = tokenOf(lee.links!.reject);
    // The links need no session: Ada's routes stand for whoever opens the link.
    const anyone = as('ada');

    // Opening the link shows the request and decides nothing.
    const view = await anyone.lookupLink(post('/links/lookup', { token }));
    expect(await view.json()).toMatchObject({ approver: 'lee@acme.example', status: 'pending', form: { fields: expect.any(Array) } });
    expect((await inbox.runtime.get('acme', c.runId))?.status).toBe('waiting');
    expect((await anyone.lookupLink(post('/links/lookup', { token: 'kwt_forged.zzzz' }))).status).toBe(404);

    expect((await anyone.decideByLink(post('/links/decide', { token, decision: 'rejected', values: {} }))).status).toBe(422);
    const confirmed = await anyone.decideByLink(post('/links/decide', { token, decision: 'rejected', values: { note: 'Take the bus' } }));
    expect(confirmed.status).toBe(200);
    await inbox.runtime.drain();
    expect(await read(as('ada').claims(get('/claims')))).toEqual([expect.objectContaining({ decision: 'rejected', decidedBy: 'lee@acme.example' })]);
    expect(inbox.notificationsFor('acme', 'ada@acme.example').at(-1)?.message).toBe('Rejected by lee@acme.example: Take the bus');

    // A link works once; the other approver's is spent too.
    expect((await anyone.decideByLink(post('/links/decide', { token, decision: 'approved', values: { approvedAmount: 1, costCentre: 'Sales' } }))).status).toBe(410);
    expect((await anyone.decideByLink(post('/links/decide', { token: tokenOf(max.links!.approve), decision: 'approved', values: { approvedAmount: 1, costCentre: 'Sales' } }))).status).toBe(410);
    expect(await (await anyone.lookupLink(post('/links/lookup', { token }))).json()).toMatchObject({ status: 'rejected', decidedBy: 'lee@acme.example' });
  });

  it('lets a request nobody decides expire at its deadline', async () => {
    const app = await load();
    const { inbox, as, clock } = app;
    const { item } = await claim(app);
    const [max] = await read<Mail[]>(as('max').mail(get('/mail')));

    clock.t += 49 * 3_600_000;
    await inbox.runtime.drain();
    expect(await read(as('max').pending(get('/inbox')))).toEqual([]);
    expect(inbox.notificationsFor('acme', 'ada@acme.example').at(-1)?.message).toBe('Nobody decided within two days; submit it again.');
    expect(await read(as('ada').claims(get('/claims')))).toEqual([expect.objectContaining({ decision: 'expired', runStatus: 'succeeded' })]);

    const late = await as('ada').decideByLink(post('/links/decide', { token: tokenOf(max.links!.approve), decision: 'approved', values: { approvedAmount: 1, costCentre: 'Sales' } }));
    expect(late.status).toBe(410);
    expect(((await late.json()) as { code: string }).code).toBe('token.expired');
    expect((await as('max').decide(post(`/inbox/${item.id}`, { decision: 'approved', values: { approvedAmount: 1, costCentre: 'Sales' } }), { waitId: item.id })).status).toBe(409);
  });
});

/**
 * Handlers for the built-in steps that run inside the runtime: logic, waits,
 * approvals and utilities. They are safe anywhere, including the editor's
 * dry runs. Steps that call outside services are in `@kraftwizard/workflow-core/steps`.
 *
 * Triggers and For each are run by the engine itself.
 */
import { evaluateConditions, type Condition } from '../steps/conditions';
import { switchPorts } from '../steps/manifests';
import { zonedTime, isTimeZone } from '../format/cron';
import { FatalError } from './errors';
import type { StepHandler } from './types';
import { sampleDecisionValues, type DecisionForm } from '../steps/decision-form';

const SAMPLE_EVENT = { type: 'sample', payload: {}, receivedAt: '' };

/** `2026-11-02 09:30` (in the workflow's time zone) or any ISO 8601 time. */
export function parseWhen(text: string, timeZone: string): Date | null {
  const t = text.trim();
  const local = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(t);
  if (local) {
    const [, y, mo, d, h = '0', mi = '0', s = '0'] = local;
    const wall = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
    return new Date(zonedTime(wall, isTimeZone(timeZone) ? timeZone : 'UTC'));
  }
  const date = new Date(t);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Handlers for the built-in steps that run inside the runtime: logic, waits,
 * approvals, end and data steps. A runtime always has them unless the host
 * replaces one by type.
 */
export const CORE_HANDLERS: Record<string, StepHandler> = {
  'logic.if': (ctx) => {
    const result = evaluateConditions((ctx.raw.conditions as Condition[]) ?? [], ctx.raw.logic === 'any' ? 'any' : 'all', ctx.value);
    return { output: { result }, port: result ? 'true' : 'false' };
  },

  'logic.switch': (ctx) => {
    const ports = switchPorts(ctx.raw);
    // By conditions (FLW-02): the first case whose conditions match.
    if (ctx.raw.mode === 'conditions') {
      const i = ((ctx.raw.rules as Array<{ logic?: string; conditions?: Condition[] }>) ?? []).findIndex((r) => evaluateConditions(r?.conditions ?? [], r?.logic === 'any' ? 'any' : 'all', ctx.value));
      return { output: { value: null, matched: i < 0 ? null : ports[i].label }, port: i < 0 ? 'default' : ports[i].id };
    }
    const value = ctx.value(String(ctx.raw.value ?? ''));
    const hit = ports.find((p) => p.id !== 'default' && p.label === String(value ?? '').trim());
    return { output: { value, matched: hit ? hit.label : null }, port: hit ? hit.id : 'default' };
  },

  'logic.filter': (ctx) => {
    const passed = evaluateConditions((ctx.raw.conditions as Condition[]) ?? [], ctx.raw.logic === 'any' ? 'any' : 'all', ctx.value);
    return passed ? { output: { passed } } : { filtered: true, output: { passed } };
  },

  'logic.delay': (ctx) => {
    if (ctx.resumed) return { output: { resumedAt: ctx.now().toISOString() } };
    const amount = Number(ctx.settings.amount);
    if (!(amount > 0)) throw new FatalError('Wait must be a number above 0', { code: 'step.settings', field: 'amount' });
    return { wait: { kind: 'delay', until: ctx.addTime(amount, String(ctx.settings.unit ?? 'minutes')) } };
  },

  'logic.waitUntil': (ctx) => {
    const until = parseWhen(String(ctx.settings.until ?? ''), ctx.timezone);
    if (!until) throw new FatalError(`“${String(ctx.settings.until)}” isn’t a date and time`, { code: 'step.settings', field: 'until' });
    if (ctx.resumed || until.getTime() <= ctx.now().getTime()) {
      return { output: { until: until.toISOString(), resumedAt: ctx.now().toISOString() } };
    }
    return { wait: { kind: 'delay', until } };
  },

  'logic.waitForEvent': (ctx) => {
    if (ctx.resumed?.by === 'event') {
      return { output: { received: true, event: ctx.resumed.payload ?? SAMPLE_EVENT }, port: 'received' };
    }
    if (ctx.resumed) return { output: { received: false }, port: 'timeout' };
    const timeout = Number(ctx.settings.timeout);
    if (!(timeout > 0)) throw new FatalError('Time out after must be above 0', { code: 'step.settings', field: 'timeout' });
    return {
      wait: {
        kind: 'event',
        event: { type: String(ctx.settings.event), matchKey: String(ctx.settings.matchKey), matchValue: String(ctx.settings.matchValue ?? '') },
        deadline: ctx.addTime(timeout, String(ctx.settings.unit ?? 'days')),
        timeoutPort: 'timeout',
      },
    };
  },

  'logic.merge': (ctx) => ({ output: { from: ctx.from ?? null, ...(ctx.joined ? { joined: ctx.joined } : {}) } }),

  'flow.end': (ctx) => ({
    end: { status: ctx.settings.status === 'failed' ? 'failed' : 'succeeded', message: ctx.settings.message ? String(ctx.settings.message) : undefined },
  }),

  'approval.request': (ctx) => {
    if (ctx.resumed?.by === 'decision') {
      // The runtime checked the values against the decision form before resuming (FLW-11).
      const p = (ctx.resumed.payload ?? {}) as { decision?: string; by?: string; comment?: string; values?: Record<string, unknown>; votes?: unknown[] };
      const decision = p.decision === 'rejected' ? 'rejected' : 'approved';
      return { output: { decision, by: p.by ?? null, comment: p.comment ?? null, decidedAt: ctx.now().toISOString(), values: p.values ?? {}, votes: p.votes ?? [] }, port: decision };
    }
    if (ctx.resumed) {
      const votes = (ctx.resumed.payload as { votes?: unknown[] } | undefined)?.votes ?? [];
      return { output: { decision: 'expired', by: null, comment: null, decidedAt: ctx.now().toISOString(), values: {}, votes }, port: 'expired' };
    }
    const form = ctx.raw.form && typeof ctx.raw.form === 'object' ? (ctx.raw.form as DecisionForm) : undefined;
    const hours = Number(ctx.settings.timeout ?? 48);
    const approver = String(ctx.settings.approver ?? '').trim();
    // Approval rules (FLW-12): more approvers, how their votes decide, reminders and escalation.
    const approvers = [...new Set([approver, ...String(ctx.settings.approvers ?? '').split('\n')].map((a) => a.trim()).filter(Boolean))];
    const kind = ctx.settings.rule === 'all' || ctx.settings.rule === 'count' ? ctx.settings.rule : 'any';
    const remind = Number(ctx.settings.remindEvery);
    const escalateAfter = Number(ctx.settings.escalateAfter);
    const escalateTo = String(ctx.settings.escalateTo ?? '').trim();
    return {
      wait: {
        kind: 'approval',
        approver,
        message: String(ctx.settings.message ?? ''),
        deadline: ctx.addTime(hours > 0 ? hours : 48, String(ctx.settings.timeoutUnit ?? 'hours')),
        timeoutPort: 'expired',
        links: ctx.settings.links !== false,
        ...(form ? { form } : {}),
        ...(approvers.length > 1 || kind !== 'any' ? { approvers, rule: { kind, ...(kind === 'count' ? { required: Math.max(1, Number(ctx.settings.required) || 1) } : {}) } } : {}),
        ...(remind > 0 ? { remindEveryMs: remind * 3_600_000 } : {}),
        ...(escalateAfter > 0 && escalateTo ? { escalate: { at: new Date(ctx.now().getTime() + escalateAfter * 3_600_000), to: escalateTo } } : {}),
      },
    };
  },

  'util.set': (ctx) => {
    const name = String(ctx.raw.name ?? '').trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new FatalError(`“${name}” can’t be a variable name`, { code: 'step.settings' });
    const value = ctx.value(String(ctx.raw.value ?? ''));
    return { output: { name, value }, vars: { [name]: value } };
  },

  'util.transform': (ctx) => ({ output: mapLines(ctx.raw.mapping, ctx.value) }),
};

/** `name: value` lines as an object, each value a template (Transform data, Run workflow's input). */
export function mapLines(text: unknown, value: (template: string) => unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const line of String(text ?? '').split('\n')) {
    const colon = line.indexOf(':');
    if (colon === -1 || !line.trim()) continue;
    const key = line.slice(0, colon).trim();
    if (key) out[key] = value(line.slice(colon + 1).trim());
  }
  return out;
}

/** Waits resolve at once in test runs, with the outcome the tester chose. */
export function testResume(type: string, outcome: string | undefined, settings?: Record<string, unknown>): { by: 'time' | 'event' | 'decision' | 'deadline'; payload?: unknown } {
  if (type === 'approval.request') {
    if (outcome === 'expired') return { by: 'deadline' };
    const form = settings?.form && typeof settings.form === 'object' ? (settings.form as DecisionForm) : undefined;
    return { by: 'decision', payload: { decision: outcome === 'rejected' ? 'rejected' : 'approved', by: 'test', comment: 'Chosen for this test', values: form ? sampleDecisionValues(form) : {} } };
  }
  if (type === 'logic.waitForEvent') return outcome === 'timeout' ? { by: 'deadline' } : { by: 'event', payload: { ...SAMPLE_EVENT, receivedAt: new Date().toISOString() } };
  return { by: 'time' };
}

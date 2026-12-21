/**
 * An audit log: the runtime's audit events kept and
 * queried by tenant, actor, action, target and time, and exported as CSV.
 * An in-memory reference: a host keeps the events in its own database and
 * answers the same query.
 */
import type { AuditEvent } from '../runtime/types';

/** What to list. Times are ISO and inclusive. */
export interface AuditFilter {
  tenantId?: string;
  /** An actor's ID. */
  actor?: string;
  action?: string | string[];
  targetType?: AuditEvent['target']['type'];
  targetId?: string;
  from?: string;
  to?: string;
}

/** Whether an event matches a filter. */
export function matchesAudit(e: AuditEvent, f: AuditFilter): boolean {
  const actions = f.action === undefined ? null : Array.isArray(f.action) ? f.action : [f.action];
  return (
    (!f.tenantId || e.tenantId === f.tenantId) &&
    (!f.actor || e.actor.id === f.actor) &&
    (!actions || actions.includes(e.action)) &&
    (!f.targetType || e.target.type === f.targetType) &&
    (!f.targetId || e.target.id === f.targetId || e.target.workflowId === f.targetId) &&
    (!f.from || e.at >= f.from) &&
    (!f.to || e.at <= f.to)
  );
}

/** Keeps audit events in memory: `sink` is the runtime's `audit` option, `query` pages them newest first. */
export function memoryAuditLog(): { sink(e: AuditEvent): void; query(f?: AuditFilter, page?: { cursor?: string; limit?: number }): { items: AuditEvent[]; cursor?: string }; readonly size: number } {
  const events: AuditEvent[] = [];
  return {
    sink: (e) => void events.push(JSON.parse(JSON.stringify(e)) as AuditEvent),
    query(f = {}, page = {}) {
      const all = events.filter((e) => matchesAudit(e, f)).reverse();
      const start = page.cursor ? Number(page.cursor) : 0;
      const limit = Math.min(page.limit ?? 50, 500);
      return { items: all.slice(start, start + limit), ...(start + limit < all.length ? { cursor: String(start + limit) } : {}) };
    },
    get size() {
      return events.length;
    },
  };
}

const cell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v);
  // Quoted, with a leading quote on anything a spreadsheet would run as a formula.
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** Audit events as CSV, one row each, safe to open in a spreadsheet. */
export function auditToCsv(events: AuditEvent[]): string {
  const head = ['at', 'tenantId', 'actorType', 'actorId', 'actorName', 'action', 'targetType', 'targetId', 'workflowId', 'data'];
  const rows = events.map((e) => [e.at, e.tenantId, e.actor.type, e.actor.id, e.actor.name, e.action, e.target.type, e.target.id, e.target.workflowId, e.data].map(cell).join(','));
  return [head.join(','), ...rows].join('\r\n') + '\r\n';
}

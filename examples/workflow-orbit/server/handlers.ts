/**
 * What Orbit's steps do. Each writes through Orbit's own data layer with the
 * step's idempotency key, which is the same on every attempt, so a step the
 * worker retries — or runs again after a crash — never opens two tickets.
 */
import { FatalError, type StepHandler } from '@kraftwizard/workflow-core';
import type { OrbitData } from './db';

export function orbitHandlers(data: OrbitData): Record<string, StepHandler> {
  return {
    'orbit.createTicket': async (ctx) => {
      const subject = String(ctx.settings.subject ?? '').trim();
      if (!subject) throw new FatalError('A ticket needs a subject', { code: 'orbit.subject', field: 'subject' });
      const ticket = await data.createTicket(ctx.tenantId, {
        queue: String(ctx.settings.queue),
        priority: String(ctx.settings.priority ?? 'Normal'),
        subject,
        runId: ctx.runId,
        idempotencyKey: ctx.idempotencyKey,
      });
      return { output: { ticketId: ticket.id, url: `/tickets/${ticket.id}` } };
    },

    'orbit.stalledDeals': async (ctx) => {
      const deals = await data.stalled(ctx.tenantId, Number(ctx.settings.days ?? 14));
      return { output: { count: deals.length, titles: deals.map((d) => d.title).join(', ') || 'none', deals } };
    },

    'orbit.postActivity': async (ctx) => {
      const activityId = await data.postActivity(ctx.tenantId, { channel: String(ctx.settings.channel), message: String(ctx.settings.message), runId: ctx.runId, idempotencyKey: ctx.idempotencyKey });
      return { output: { activityId } };
    },
  };
}

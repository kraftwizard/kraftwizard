/**
 * The inbox's backend: expense claims, the approval workflow on the
 * runtime, the inbox it keeps from approval events, and the email each
 * approver gets. Plain functions, no HTTP — `routes.ts` puts them behind
 * routes, and the tests call them directly.
 *
 * The inbox is built from `approval.requested`, `approval.decided` and
 * `approval.expired` alone: nothing here reads the runtime's own
 * records of a wait. Everything is in memory and lost on restart; in
 * production, use the Postgres adapters and keep the inbox in your tables.
 */
import { createHash } from 'node:crypto';
import {
  checkDecisionValues,
  createRuntime,
  MemoryQueue,
  MemoryStorage,
  type ApprovalDelivery,
  type AuditEvent,
  type Clock,
  type DecisionForm,
  type RunEvent,
  type RunRecord,
} from '@kraftwizard/workflow-core';
import type { MailMessage, MailTransport } from '@kraftwizard/workflow-core/steps';
import { registry } from './steps';
import { expenseApproval } from './workflow';

export interface InboxItem {
  /** The wait's ID. */
  id: string;
  tenantId: string;
  runId: string;
  nodeId: string;
  approvers: string[];
  message: string;
  deadline?: string;
  form?: DecisionForm;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  decidedBy?: string | null;
  requestedAt: string;
}

export interface Claim {
  id: string;
  tenantId: string;
  requester: string;
  amount: number;
  description: string;
  runId: string;
  at: string;
}

/** An email as the fake transport keeps it: what an approver's mail client would show. */
export interface Mail extends MailMessage {
  id: string;
  links?: { approve: string; reject: string };
  at: string;
}

/** Thrown for a claim, request or link this person can't reach. */
export class NotFoundError extends Error {}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** A mail transport that sends nothing: it keeps each message, once per idempotency key. Swap in SMTP or your provider. */
export function fakeMail(): MailTransport & { sent: Mail[] } {
  const sent: Mail[] = [];
  return {
    sent,
    async send(message) {
      const found = sent.find((m) => m.idempotencyKey === message.idempotencyKey);
      if (found) return { messageId: found.id };
      const mail: Mail = { ...message, id: `mail_${sent.length + 1}`, at: new Date().toISOString() };
      sent.push(mail);
      return { messageId: mail.id, accepted: message.to };
    },
  };
}

export function createInbox(options: { clock?: Clock; baseUrl?: string; mail?: MailTransport & { sent: Mail[] } } = {}) {
  const clock = options.clock;
  const baseUrl = options.baseUrl ?? 'http://localhost:4193';
  const now = () => new Date(clock?.now() ?? Date.now()).toISOString();
  const mail = options.mail ?? fakeMail();

  const claims: Claim[] = [];
  const inbox = new Map<string, InboxItem>();
  /** Each link's token, by its hash only, so the confirmation page can show the request without the token being kept. */
  const links = new Map<string, { tenantId: string; waitId: string; approver: string }>();
  const notifications: Array<{ id: string; tenantId: string; to: string; message: string; runId: string; at: string }> = [];
  const payouts: Array<{ id: string; tenantId: string; claimId: string; amount: number; costCentre: string; runId: string }> = [];
  const audit: AuditEvent[] = [];

  /** Sends each approver their own link, by the mail transport: the only place a token goes. */
  async function deliverApproval(d: ApprovalDelivery) {
    for (const to of d.to) {
      links.set(sha256(to.token), { tenantId: d.tenantId, waitId: d.waitId, approver: to.approver });
      const subject = d.kind === 'requested' ? 'Approval needed: expense claim' : `Reminder: expense claim (${d.kind})`;
      const lines = [d.message ?? 'An expense claim needs your decision.', d.deadline ? `Decide by ${d.deadline.slice(0, 16).replace('T', ' ')} UTC.` : ''];
      await mail.send(
        {
          to: [to.approver],
          cc: [],
          subject,
          text: [...lines, to.links ? `Approve: ${to.links.approve}\nReject: ${to.links.reject}` : ''].filter(Boolean).join('\n\n'),
          html: `${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}${to.links ? `<p><a href="${escapeHtml(to.links.approve)}">Approve</a> · <a href="${escapeHtml(to.links.reject)}">Reject</a></p>` : ''}`,
          idempotencyKey: `${d.waitId}:${to.approver}:${d.kind}`,
        },
        { tenantId: d.tenantId, runId: d.runId }
      );
      const sent = mail.sent.find((m) => m.idempotencyKey === `${d.waitId}:${to.approver}:${d.kind}`);
      if (sent && to.links) sent.links = to.links;
    }
  }

  const storage = new MemoryStorage(clock);
  const queue = new MemoryQueue(clock);
  const runtime = createRuntime({
    storage,
    queue,
    registry,
    clock,
    handlers: {
      'app.payExpense': async (ctx) => {
        const key = ctx.idempotencyKey;
        let payout = payouts.find((p) => p.id === key);
        if (!payout) {
          payout = { id: key, tenantId: ctx.tenantId, claimId: String(ctx.settings.claim), amount: Number(ctx.settings.amount), costCentre: String(ctx.settings.costCentre), runId: ctx.runId };
          payouts.push(payout);
        }
        return { output: { payoutId: payout.id } };
      },
      'app.notify': async (ctx) => {
        if (!notifications.some((n) => n.id === ctx.idempotencyKey)) {
          notifications.push({ id: ctx.idempotencyKey, tenantId: ctx.tenantId, to: String(ctx.settings.to), message: String(ctx.settings.message), runId: ctx.runId, at: now() });
        }
        return { output: { notificationId: ctx.idempotencyKey } };
      },
    },
    deliverApproval,
    // The link opens a confirmation page in this app: mail scanners follow links, so opening one decides nothing.
    approvalLink: ({ token, decision }) => `${baseUrl}/decide?decision=${decision}#${encodeURIComponent(token)}`,
    // Approving needs the amount and cost centre; rejecting needs only a note.
    checkDecision: (form, values, decision) =>
      checkDecisionValues(decision === 'approved' ? form : { ...form, fields: form.fields.filter((f) => f.name === 'note').map((f) => ({ ...f, props: { ...f.props, required: true } })) }, values),
    audit: (event) => void audit.push(event),
  });

  // The inbox, from the approval events alone.
  runtime.on('*', (e: RunEvent) => {
    const d = (e.data ?? {}) as Record<string, unknown>;
    const id = String(d.waitId ?? '');
    if (e.type === 'approval.requested') {
      inbox.set(id, {
        id,
        tenantId: e.tenantId,
        runId: e.runId,
        nodeId: String(e.nodeId),
        approvers: Array.isArray(d.approvers) ? d.approvers.map(String) : [String(d.approver)],
        message: String(d.message ?? ''),
        deadline: d.deadline ? String(d.deadline) : undefined,
        form: d.form as DecisionForm | undefined,
        status: 'pending',
        requestedAt: e.at,
      });
    }
    const item = inbox.get(id);
    if (item && e.type === 'approval.decided') Object.assign(item, { status: d.decision, decidedBy: d.by ?? null });
    if (item && e.type === 'approval.expired') Object.assign(item, { status: 'expired', decidedBy: null });
  });

  function item(tenantId: string, waitId: string): InboxItem {
    const found = inbox.get(waitId);
    if (!found || found.tenantId !== tenantId) throw new NotFoundError('No such request');
    return found;
  }

  // Every account runs the same published workflow.
  const activated = new Set<string>();
  async function definitionFor(tenantId: string) {
    const definition = expenseApproval();
    if (!activated.has(tenantId)) {
      await runtime.activate(definition, { tenantId, by: 'setup' });
      activated.add(tenantId);
    }
    return definition;
  }

  return {
    runtime,
    mail,
    notifications,
    payouts,
    audit,

    /** Starts the approval workflow with the claim form's answers; the requester is the person signed in. */
    async submit(tenantId: string, requester: string, answers: { amount: unknown; description: unknown }): Promise<Claim> {
      const id = `claim_${claims.length + 1}`;
      const input = { claimId: id, requester, amount: Number(answers.amount), description: String(answers.description ?? '') };
      const run = await runtime.start(await definitionFor(tenantId), input, { tenantId, source: 'form', idempotencyKey: id });
      const claim: Claim = { id, tenantId, requester, amount: input.amount, description: input.description, runId: run.id, at: now() };
      claims.push(claim);
      return claim;
    },

    /** The person's claims with where each stands — or every claim, for someone who decides for others. */
    async claims(tenantId: string, person: string, all: boolean) {
      const mine = claims.filter((c) => c.tenantId === tenantId && (all || c.requester === person));
      return Promise.all(
        mine.map(async (c) => {
          const run = (await runtime.get(tenantId, c.runId)) as RunRecord;
          const request = [...inbox.values()].find((i) => i.runId === c.runId);
          return { ...c, runStatus: run.status, decision: request?.status ?? 'pending', decidedBy: request?.decidedBy ?? null };
        })
      );
    },

    /** Requests waiting on this person — or on anyone, for someone who decides for others. */
    pending(tenantId: string, person: string, all: boolean): Array<InboxItem & { onBehalf: boolean }> {
      return [...inbox.values()]
        .filter((i) => i.tenantId === tenantId && i.status === 'pending' && (all || i.approvers.includes(person)))
        .map((i) => ({ ...i, onBehalf: !i.approvers.includes(person) }));
    },

    item,

    /**
     * Decides from the inbox, by run ID. The runtime checks the person is one
     * of the approvers; `override` is for someone the app lets decide on their
     * behalf, and is audited as such.
     */
    async decide(tenantId: string, waitId: string, o: { by: string; override: boolean; decision: 'approved' | 'rejected'; comment?: string; values?: Record<string, unknown> }) {
      const i = item(tenantId, waitId);
      return runtime.decide(tenantId, i.runId, o.decision, { by: { type: 'user', id: o.by }, nodeId: i.nodeId, comment: o.comment, values: o.values, ...(o.override ? { override: true } : {}) });
    },

    /** What a link's confirmation page shows: the request, never deciding it. */
    lookupLink(token: string): InboxItem & { approver: string } {
      const link = links.get(sha256(token));
      const found = link && inbox.get(link.waitId);
      if (!link || !found) throw new NotFoundError('This link isn’t one of ours');
      return { ...found, approver: link.approver };
    },

    /** Decides with a link's token, once confirmed: recorded as that approver, whoever is signed in. */
    async decideByLink(token: string, o: { decision: 'approved' | 'rejected'; comment?: string; values?: Record<string, unknown> }) {
      return runtime.resumeWait(token, { decision: o.decision, comment: o.comment, values: o.values });
    },

    /** The emails sent to this person. */
    mailbox: (person: string) => mail.sent.filter((m) => m.to.includes(person)),
    notificationsFor: (tenantId: string, person: string) => notifications.filter((n) => n.tenantId === tenantId && n.to === person),
  };
}

export type Inbox = ReturnType<typeof createInbox>;

/**
 * Email triggers. Mail infrastructure is the host's: its inbound
 * mail service (SES, Postmark, Mailgun, an SMTP server of its own) parses
 * each message and routes it to the workflow it is for, then hands it to
 * `receive()`. The workflow must be active and start on
 * `trigger.email`; the mail must be sent to the trigger's address and, when
 * the trigger says so, have the words in its subject. Otherwise nothing
 * starts and the result says why. A repeated delivery of the same message
 * (by `messageId`) starts nothing new, and the tenant's inbound
 * limit counts each mail as a `start`.
 */
import type { StorageAdapter } from './types';
import type { createRuntime } from './engine';

/**
 * One inbound message, parsed by the host's mail service: the tenant and
 * workflow it is routed to, and the mail itself. Attachments are stored by
 * the host and passed by reference, never as bytes.
 */
export interface InboundEmail {
  tenantId: string;
  workflowId: string;
  /** The message's `Message-ID`: a repeat delivery of the same message starts nothing new. */
  messageId?: string;
  from: string;
  /** Every recipient: To and Cc. Each may be a bare address or `Name <address>`. */
  to: string[];
  subject?: string;
  text?: string;
  html?: string;
  attachments?: Array<{ name: string; size: number; contentType: string; ref?: string }>;
  /** When the mail arrived, ISO 8601. Defaults to now. */
  receivedAt?: string;
}

/**
 * What became of a message: a run started, the run an earlier delivery of it
 * started, or nothing — no active workflow starts on email here, the mail
 * wasn't sent to the trigger's address, or its subject didn't match.
 */
export type EmailResult =
  | { status: 'started' | 'duplicate'; runId: string }
  | { status: 'ignored'; reason: 'workflow' | 'address' | 'subject' };

/** Options for {@link createEmailHandler}: the runtime that starts runs and the storage that holds activations. */
export interface EmailHandlerOptions {
  runtime: Pick<ReturnType<typeof createRuntime>, 'startDetailed'> & Partial<Pick<ReturnType<typeof createRuntime>, 'inbound'>>;
  storage: StorageAdapter;
  /** When `receivedAt` is missing. Defaults to the system clock. */
  now?: () => number;
}

/** The address part of `Name <address>`, lower-cased. */
const addressOf = (s: string): string => (/<([^<>]+)>\s*$/.exec(s)?.[1] ?? s).trim().toLowerCase();

/**
 * Starts runs from inbound mail. The host's mail service calls the
 * returned function once per message. Errors from starting the run —
 * a refused quota, a message over the payload cap, an invalid definition —
 * are thrown, so the mail service can retry or bounce it.
 */
export function createEmailHandler(o: EmailHandlerOptions) {
  const now = o.now ?? Date.now;
  return async function receive(mail: InboundEmail): Promise<EmailResult> {
    const activation = await o.storage.getActivation(mail.tenantId, mail.workflowId);
    const def = activation && (await o.storage.getDefinition(mail.tenantId, activation.definitionHash));
    const trigger = def?.nodes.find((n) => n.type === 'trigger.email');
    if (!def || !trigger) return { status: 'ignored', reason: 'workflow' };
    const address = addressOf(String(trigger.settings?.address ?? ''));
    const to = (mail.to ?? []).map(String);
    if (!address || !to.some((t) => addressOf(t) === address)) return { status: 'ignored', reason: 'address' };
    const subject = String(mail.subject ?? '');
    const words = String(trigger.settings?.subjectContains ?? '').trim();
    if (words && !subject.toLowerCase().includes(words.toLowerCase())) return { status: 'ignored', reason: 'subject' };

    await o.runtime.inbound?.({ tenantId: mail.tenantId, kind: 'start', workflowId: mail.workflowId });
    const input = {
      from: String(mail.from ?? ''),
      to,
      subject,
      text: String(mail.text ?? ''),
      ...(mail.html !== undefined ? { html: String(mail.html) } : {}),
      attachments: (mail.attachments ?? []).map((a) => ({ name: String(a.name), size: Number(a.size) || 0, contentType: String(a.contentType), ...(a.ref ? { ref: String(a.ref) } : {}) })),
      receivedAt: mail.receivedAt ?? new Date(now()).toISOString(),
    };
    const { run, created } = await o.runtime.startDetailed(def, input, { tenantId: mail.tenantId, source: 'email', ...(mail.messageId ? { idempotencyKey: `email:${mail.messageId}` } : {}) });
    return { status: created ? 'started' : 'duplicate', runId: run.id };
  };
}

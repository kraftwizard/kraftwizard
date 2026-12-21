/**
 * @kraftwizard/workflow-core/steps — handlers for the built-in steps that
 * call outside services. Server-only: the editor never imports this entry
 *, and none of it reads secrets except through the run's context.
 *
 *   const runtime = createRuntime({ storage, queue, credentials, handlers: builtInHandlers({ mail, partner, resolveHost }) });
 */
import type { createRuntime, StartOptions } from '../runtime/engine';
import type { RunRecord, StepHandler } from '../runtime/types';
import type { WorkflowDefinition } from '../format/types';
import { aiClassify, aiExtract, aiSummarize, emailSend, partnerHandlers, slackMessage, type MailTransport, type PartnerAdapter } from './apps';
import { httpRequest, type HttpOptions } from './http';

export { httpRequest, jsonBody, retryAfterMs, guardedFetch, applyAuth } from './http';
export type { HttpOptions, FetchLike } from './http';
export { isPrivateAddress, guardUrl } from './guard';
export { pinnedFetch } from './pinned';
export type { GuardOptions } from './guard';
export { emailSend, slackMessage, aiClassify, aiSummarize, aiExtract, partnerHandlers, partnerOptions, FakePartner, escapeHtml } from './apps';
export type { MailTransport, MailMessage, PartnerAdapter, PartnerList, PartnerOption } from './apps';
export { testConnection } from './connections';
export type { ConnectionTestResult } from './connections';

/**
 * Options for {@link builtInHandlers}: the HTTP options every outbound step
 * shares, and the host's mail transport and connector partner.
 */
export interface BuiltInHandlerOptions extends HttpOptions {
  /** The host's mail transport, for `email.send`. Without it the step isn't available. */
  mail?: MailTransport;
  /** The connector partner, for CRM, spreadsheet and task steps. Without it they aren't available. */
  partner?: PartnerAdapter;
}

/** Handlers for every built-in step that calls something outside the runtime. */
export function builtInHandlers(o: BuiltInHandlerOptions = {}): Record<string, StepHandler> {
  return {
    'http.request': httpRequest(o),
    'slack.message': slackMessage(o),
    'ai.classify': aiClassify(o),
    'ai.summarize': aiSummarize(o),
    'ai.extract': aiExtract(o),
    ...(o.mail ? { 'email.send': emailSend(o.mail) } : {}),
    ...(o.partner ? partnerHandlers(o.partner) : {}),
  };
}

/**
 * The Record changed trigger: asks the partner for records changed
 * since `cursor` and starts one run per record — never two for the same
 * record change, however often it is polled. Call it on your own schedule
 * and keep the cursor it returns; `started` lists only new runs.
 */
export async function pollRecordTrigger(
  runtime: Pick<ReturnType<typeof createRuntime>, 'startDetailed'>,
  partner: PartnerAdapter,
  o: { tenantId: string; definition: unknown; cursor?: string; start?: Omit<StartOptions, 'tenantId' | 'idempotencyKey'> }
): Promise<{ started: RunRecord[]; cursor: string }> {
  // Read as given: startDetailed migrates it with the runtime's own registry, so this entry never bundles the manifests.
  const def = o.definition as WorkflowDefinition;
  const trigger = (Array.isArray(def?.nodes) ? def.nodes : []).find((n) => n?.type === 'trigger.record');
  if (!trigger) throw new Error('This workflow doesn’t start on a changed record');
  const event = (trigger.settings.event as 'created' | 'updated' | 'deleted') ?? 'updated';
  const res = await partner.poll({ tenantId: o.tenantId, connectionId: String(trigger.settings.connection), source: String(trigger.settings.source), event, cursor: o.cursor });
  const started: RunRecord[] = [];
  for (const r of res.records) {
    const { run, created } = await runtime.startDetailed(def, { event, record: r.record, ...(r.previous ? { previous: r.previous } : {}) }, { ...o.start, tenantId: o.tenantId, source: 'record', idempotencyKey: `record:${r.key}` });
    if (created) started.push(run);
  }
  return { started, cursor: res.cursor };
}

/** The browser's side of the routes in server/routes.ts. */
import type { DecisionForm } from '@kraftwizard/workflow-core';
import type { Claim, InboxItem, Mail } from '../server/backend';
import type { Person } from '../server/people';

export type { Claim, InboxItem, Mail, Person };
export type ClaimRow = Claim & { runStatus: string; decision: InboxItem['status']; decidedBy: string | null };
export type Pending = InboxItem & { onBehalf: boolean };
export interface LinkView {
  approver: string;
  message: string;
  deadline?: string;
  form?: DecisionForm;
  status: InboxItem['status'];
  decidedBy: string | null;
}

/** A refusal from the server, with the decision form's issues when it has them. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly issues: Array<{ field: string; message: string }> = []
  ) {
    super(message);
  }
}

async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = (await res.json()) as T & { error?: string; issues?: ApiError['issues'] };
  if (!res.ok) throw new ApiError(data.error ?? `${res.status}`, res.status, data.issues);
  return data;
}

export const api = {
  me: () => call<{ person: Person; people: Person[] }>('/api/me'),
  signInAs: (person: string) => call<{ ok: true }>('/api/session', { person }),
  submit: (answers: Record<string, unknown>) => call<Claim>('/api/claims', answers),
  claims: () => call<ClaimRow[]>('/api/claims'),
  inbox: () => call<Pending[]>('/api/inbox'),
  decide: (waitId: string, decision: 'approved' | 'rejected', values: Record<string, unknown>) =>
    call<{ status: string; override: boolean }>(`/api/inbox/${encodeURIComponent(waitId)}`, { decision, values }),
  mail: () => call<Mail[]>('/api/mail'),
  notifications: () => call<Array<{ id: string; message: string; at: string }>>('/api/notifications'),
  lookupLink: (token: string) => call<LinkView>('/api/links/lookup', { token }),
  decideByLink: (token: string, decision: 'approved' | 'rejected', values: Record<string, unknown>) => call<{ status: string }>('/api/links/decide', { token, decision, values }),
};

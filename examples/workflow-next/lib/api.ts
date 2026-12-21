/**
 * The browser's side of the routes in `app/api`: what the editor, the run
 * list and the run inspector call.
 */
import type { Connection, HostContext, NewConnection, RunListLoadRequest, RunListPage, TestRunRequest, VersionInfo } from '@kraftwizard/workflow-builder';
import type { RunEvent, RunRecord, WorkflowDefinition } from '@kraftwizard/workflow-core';

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  const body = (await res.json()) as T & { error?: string; conflict?: boolean };
  // The editor shows its conflict dialog when onSave rejects with { conflict: true, … }.
  if (res.status === 409 && body.conflict) throw body;
  if (!res.ok) throw new Error(body.error ?? `${res.status} ${res.statusText}`);
  return body;
}

const send = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export function workflowApi(id: string) {
  const base = `/api/workflows/${encodeURIComponent(id)}`;
  return {
    saveDraft: (definition: WorkflowDefinition, baseRevision: string | number | null, force: boolean) =>
      call<{ revision: number }>(base, send('PUT', { definition, baseRevision, force })),
    publish: (definition: WorkflowDefinition, note: string) => call<{ version: number; revision: number }>(`${base}/publish`, send('POST', { definition, note })),
    versions: () => call<VersionInfo[]>(`${base}/versions`),
    activate: (version: number) => call<{ ok: true }>(`${base}/activation`, send('PUT', { version })),
    deactivate: () => call<{ ok: true }>(`${base}/activation`, { method: 'DELETE' }),

    /** Starts a live test run and passes its events on as the server streams them. */
    async testRun(request: TestRunRequest, { onEvent, signal }: { onEvent: (event: RunEvent) => void; signal: AbortSignal }): Promise<RunRecord> {
      const res = await fetch(`${base}/test-runs`, { ...send('POST', request), headers: { 'content-type': 'application/json' }, signal });
      if (!res.ok || !res.body) throw new Error(((await res.json()) as { error?: string }).error ?? `${res.status}`);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let nl: number;
        while ((nl = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          const message = JSON.parse(line) as { event?: RunEvent; run?: RunRecord; error?: string };
          if (message.event) onEvent(message.event);
          if (message.error) throw new Error(message.error);
          if (message.run) return message.run;
        }
      }
      throw new Error('The test run ended without a result');
    },
  };
}

export const runsApi = {
  list(workflowId: string, request: RunListLoadRequest): Promise<RunListPage> {
    const q = new URLSearchParams({ workflowId, status: request.status, mode: request.mode, version: String(request.version), trigger: request.trigger, range: request.range });
    if (request.cursor) q.set('cursor', request.cursor);
    // The run list's context, checked against the session like the editor's.
    if (request.context?.tenantId) q.set('tenantId', request.context.tenantId);
    return call<RunListPage>(`/api/runs?${q}`);
  },
  get: (runId: string) => call<{ run: RunRecord; definition: WorkflowDefinition | null; events: RunEvent[] }>(`/api/runs/${encodeURIComponent(runId)}`),
  act: (runId: string, action: 'retry' | 'cancel' | 'pause' | 'resume' | 'approve' | 'reject') =>
    call<RunRecord>(`/api/runs/${encodeURIComponent(runId)}`, send('POST', { action })),
};

/**
 * The editor's connection loaders. The editor passes its `context` to each;
 * it goes back to the server, which checks it against the session.
 */
export const connectionsApi = {
  list: (type: string, context?: HostContext) => call<Connection[]>(`/api/connections?${new URLSearchParams({ type, tenantId: context?.tenantId ?? '' })}`),
  /** The editor's own New connection dialog: the values, secrets included, go to the server and stay there. */
  create: (connection: NewConnection, context?: HostContext) => call<Connection>('/api/connections', send('POST', { ...connection, context })),
  /** This app's own sign-in, for `onRequestConnection`. */
  authorize: (type: string, reconnect: string | undefined, context?: HostContext) => call<Connection>('/api/connections', send('POST', { type, reconnect, flow: 'authorize', context })),
  test: (connection: Connection, context?: HostContext) => call<{ ok: boolean; message?: string }>(`/api/connections/${encodeURIComponent(connection.id)}/test`, send('POST', { context })),
};

/** Signs in to another account, then reloads so every part of the page is that account's. */
export const switchAccount = (tenantId: string) => call<{ ok: true }>('/api/session', send('POST', { tenantId })).then(() => location.reload());

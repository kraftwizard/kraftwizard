'use client';

import { useMemo, useRef, useState } from 'react';
import {
  RunInspector,
  RunList,
  WorkflowBuilder,
  type ConnectionsAdapter,
  type HostContext,
  type Permissions,
  type RunListHandle,
  type WorkflowBuilderHandle,
} from '@kraftwizard/workflow-builder';
import '@kraftwizard/workflow-builder/styles.css';
import { FINAL_STATUSES, type RunEvent, type RunRecord, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { connectionsApi, runsApi, switchAccount, workflowApi } from '@/lib/api';
import { registry } from '@/lib/steps';
import { SAMPLE_INPUT } from '@/lib/workflow';

const licenseKey = process.env.NEXT_PUBLIC_KW_LICENSE_KEY;

interface Props {
  workflowId: string;
  definition: WorkflowDefinition;
  revision: number;
  account: { tenantId: string; user: string; connectionFlow: 'own' | 'dialog' };
  accounts: Array<{ tenantId: string; name: string }>;
  allowedSteps: string[] | null;
  permissions: Permissions;
  webhookPath: string;
}

interface OpenRun {
  run: RunRecord;
  definition: WorkflowDefinition | null;
  events: RunEvent[];
}

/** Calls `fn` every `ms` until it returns true or the returned function is called. */
function every(ms: number, fn: () => Promise<boolean | void>): () => void {
  let stopped = false;
  const tick = async () => {
    if (stopped) return;
    if (await fn().catch(() => false)) return;
    if (!stopped) setTimeout(tick, ms);
  };
  setTimeout(tick, ms);
  return () => {
    stopped = true;
  };
}

export function AutomationScreen({ workflowId, definition, revision, account, accounts, allowedSteps, permissions, webhookPath }: Props) {
  const editor = useRef<WorkflowBuilderHandle>(null);
  const runList = useRef<RunListHandle>(null);
  const api = useMemo(() => workflowApi(workflowId), [workflowId]);
  // Who the editor works for: it hands this to every loader, and the server checks it against the session.
  const context = useMemo<HostContext>(() => ({ tenantId: account.tenantId, userId: account.user }), [account.tenantId, account.user]);
  // An account that signs in to its chat through this app gets no `create`: New connection runs onRequestConnection instead.
  const connections = useMemo<ConnectionsAdapter>(
    () => ({ list: connectionsApi.list, test: connectionsApi.test, ...(account.connectionFlow === 'dialog' ? { create: connectionsApi.create } : {}) }),
    [account.connectionFlow]
  );
  const [tab, setTab] = useState<'edit' | 'runs'>('edit');
  const [open, setOpen] = useState<OpenRun | null>(null);

  const show = (next: 'edit' | 'runs') => {
    setTab(next);
    // Both stay mounted so unsaved edits survive; fit the canvas once it is visible again.
    if (next === 'edit') requestAnimationFrame(() => editor.current?.fit());
  };

  const openRun = async (record: RunRecord) => setOpen(await runsApi.get(record.id));

  return (
    <>
      <header>
        <h1>Automations</h1>
        <label>
          Account{' '}
          <select value={account.tenantId} onChange={(e) => void switchAccount(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.tenantId} value={a.tenantId}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <nav aria-label="Views">
          <button type="button" aria-pressed={tab === 'edit'} onClick={() => show('edit')}>
            Workflow
          </button>
          <button type="button" aria-pressed={tab === 'runs'} onClick={() => show('runs')}>
            Runs
          </button>
        </nav>
      </header>

      <main hidden={tab !== 'edit'}>
        <p className="hint">
          Publish, then send a signed webhook to <code>{webhookPath}</code> with <code>npm run webhook</code>.
        </p>
        <WorkflowBuilder
          ref={editor}
          licenseKey={licenseKey}
          definition={definition}
          revision={revision}
          registry={registry}
          allowedSteps={allowedSteps}
          permissions={permissions}
          context={context}
          connections={connections}
          onRequestConnection={
            account.connectionFlow === 'own'
              ? async ({ type, reconnect, context: ctx }) => {
                  // Stands in for the chat provider's consent screen, in a popup.
                  if (!window.confirm(`${reconnect ? 'Reconnect' : 'Connect'} a ${type} workspace? This app gets a token; the editor only an ID.`)) return null;
                  return connectionsApi.authorize(type, reconnect, ctx);
                }
              : undefined
          }
          chrome="full"
          height="calc(100vh - 110px)"
          sampleInput={SAMPLE_INPUT}
          samples={{ 'app.notifyTeam': () => ({ notificationId: 'ntf_sample', team: 'sales' }) }}
          onSave={(def, { baseRevision, force }) => api.saveDraft(def, baseRevision, force)}
          onPublish={(def, { note }) => api.publish(def, note)}
          versions={api.versions}
          onActivateVersion={(v) => api.activate(v.version).then(() => undefined)}
          onDeactivateVersion={() => api.deactivate().then(() => undefined)}
          onRestoreVersion={(v) => editor.current?.setDefinition(v.definition)}
          onTestRun={async (request, context) => {
            const run = await api.testRun(request, context);
            runList.current?.reload();
            return run;
          }}
          onError={({ area, error }) => console.error(`[workflow editor] ${area}`, error)}
        />
      </main>

      <main hidden={tab !== 'runs'} className="runs">
        <RunList
          ref={runList}
          load={(request) => runsApi.list(workflowId, request)}
          context={context}
          permissions={{ viewRuns: permissions.viewRuns }}
          subscribe={(onRecord) =>
            // Polling keeps the example short; server-sent events or a websocket work the same way.
            every(3000, async () => {
              const page = await runsApi.list(workflowId, { status: 'all', mode: 'all', version: 'all', trigger: 'all', range: 'ever', cursor: null });
              page.runs.forEach(onRecord);
            })
          }
          selectedId={open?.run.id}
          onOpen={(record) => void openRun(record)}
          height="100%"
        />
        <RunInspector
          run={open?.run ?? null}
          definition={open?.definition ?? undefined}
          events={open?.events}
          licenseKey={licenseKey}
          registry={registry}
          height="100%"
          context={context}
          permissions={{ actOnRuns: permissions.actOnRuns, test: permissions.test, viewRuns: permissions.viewRuns }}
          subscribe={(runId, onRecord) =>
            every(1500, async () => {
              const next = await runsApi.get(runId);
              onRecord(next.run, next.definition ?? undefined);
              if (!FINAL_STATUSES.includes(next.run.status)) return false;
              setOpen(next); // with the finished run's events, for the timeline
              return true;
            })
          }
          onRetry={(run) => runsApi.act(run.id, 'retry')}
          onCancel={(run) => runsApi.act(run.id, 'cancel')}
          onPause={(run) => runsApi.act(run.id, 'pause')}
          onResume={(run) => runsApi.act(run.id, 'resume')}
          onDecide={(run, decision) => runsApi.act(run.id, decision === 'approved' ? 'approve' : 'reject')}
          onUseInput={(input) => {
            editor.current?.setTestInput(input);
            show('edit');
          }}
          onOpenRun={(runId) => void runsApi.get(runId).then(setOpen)}
        />
      </main>
    </>
  );
}

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  RunInspector,
  RunList,
  WorkflowBuilder,
  type Locale,
  type RunListHandle,
  type WorkflowBuilderHandle,
} from '@kraftwizard/workflow-builder';
import type { RunEvent, RunRecord, WorkflowDefinition } from '@kraftwizard/workflow-core';
import { ACCOUNTS, type Account } from './accounts';
import * as backend from './backend';
import { connectionsFor, dataSources } from './host';
import { registry } from './steps';
import { SAMPLE_INPUT, WORKFLOW_ID } from './workflow';

const licenseKey = import.meta.env.VITE_KW_LICENSE_KEY as string | undefined;
type Theme = 'inherit' | 'light' | 'dark';

export function App() {
  const [tenantId, setTenantId] = useState(ACCOUNTS[0].tenantId);
  const [theme, setTheme] = useState<Theme>('inherit');
  const [locale, setLocale] = useState<Locale>('en');
  const account = ACCOUNTS.find((a) => a.tenantId === tenantId)!;
  return (
    <div className={`app app-${theme}`}>
      <header>
        <h1>Automations</h1>
        <label>
          Account{' '}
          <select value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
            {ACCOUNTS.map((a) => (
              <option key={a.tenantId} value={a.tenantId}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Language{' '}
          <select value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </label>
        <label>
          Theme{' '}
          <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
            <option value="inherit">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </header>
      {/* A new account mounts a new editor: `definition` is read on mount. */}
      <AccountScreen key={tenantId} account={account} theme={theme} locale={locale} />
    </div>
  );
}

interface OpenRun {
  run: RunRecord;
  definition: WorkflowDefinition | null;
  events: RunEvent[];
}

function AccountScreen({ account, theme, locale }: { account: Account; theme: Theme; locale: Locale }) {
  const { tenantId } = account;
  const editor = useRef<WorkflowBuilderHandle>(null);
  const runList = useRef<RunListHandle>(null);
  const [draft, setDraft] = useState<{ definition: WorkflowDefinition; revision: number } | null>(null);
  const [tab, setTab] = useState<'edit' | 'runs'>('edit');
  const [open, setOpen] = useState<OpenRun | null>(null);
  const connections = useMemo(() => connectionsFor(account), [account]);

  useEffect(() => {
    void backend.getWorkflow(tenantId, WORKFLOW_ID).then(setDraft);
  }, [tenantId]);

  const show = (next: 'edit' | 'runs') => {
    setTab(next);
    if (next === 'edit') requestAnimationFrame(() => editor.current?.fit());
  };
  const openRun = async (runId: string) => setOpen(await backend.getRun(tenantId, runId));

  if (!draft) return <p className="loading">Loading…</p>;
  // Your own name for workflows, in English; the Spanish strings keep theirs.
  const messages = locale === 'en' ? { 'term.workflow': 'automation', 'term.workflows': 'automations' } : undefined;

  return (
    <>
      <nav className="tabs" aria-label="Views">
        <button type="button" aria-pressed={tab === 'edit'} onClick={() => show('edit')}>
          Automation
        </button>
        <button type="button" aria-pressed={tab === 'runs'} onClick={() => show('runs')}>
          Runs
        </button>
      </nav>

      <main className="editor" hidden={tab !== 'edit'}>
        <WorkflowBuilder
          ref={editor}
          licenseKey={licenseKey}
          definition={draft.definition}
          revision={draft.revision}
          registry={registry}
          allowedSteps={account.allowedSteps}
          permissions={account.permissions}
          connections={connections}
          dataSources={dataSources}
          theme={theme}
          locale={locale}
          messages={messages}
          chrome="full"
          height="100%"
          sampleInput={SAMPLE_INPUT}
          samples={{ 'app.notifyTeam': () => ({ notificationId: 'ntf_sample', team: 'sales' }) }}
          onSave={(def, o) => backend.saveDraft(tenantId, def, o)}
          onPublish={(def, { note }) => backend.publish(tenantId, def, note)}
          versions={() => backend.versions(tenantId, WORKFLOW_ID)}
          onActivateVersion={(v) => backend.activate(tenantId, v)}
          onDeactivateVersion={() => backend.deactivate(tenantId, WORKFLOW_ID)}
          onRestoreVersion={(v) => editor.current?.setDefinition(v.definition)}
          onTestRun={(request, { onEvent }) => backend.testRun(tenantId, request, onEvent)}
          onError={({ area, error }) => console.error(`[workflow editor] ${area}`, error)}
        />
        <TryIt account={account} />
      </main>

      <main className="runs" hidden={tab !== 'runs'}>
        <RunList
          ref={runList}
          load={(request) => backend.listRuns(tenantId, WORKFLOW_ID, request)}
          subscribe={(onRecord) => backend.watchRuns(tenantId, onRecord)}
          selectedId={open?.run.id}
          onOpen={(record) => void openRun(record.id)}
          theme={theme}
          locale={locale}
          messages={messages}
          registry={registry}
          height="100%"
        />
        <RunInspector
          run={open?.run ?? null}
          definition={open?.definition ?? undefined}
          events={open?.events}
          licenseKey={licenseKey}
          registry={registry}
          theme={theme}
          locale={locale}
          messages={messages}
          height="100%"
          permissions={{ actOnRuns: account.permissions.actOnRuns, test: account.permissions.test }}
          subscribe={(runId, onRecord) =>
            backend.watchRuns(
              tenantId,
              (record) => {
                onRecord(record);
                // Reload the events for the timeline once it has finished.
                if (backend.isFinal(record)) void openRun(record.id);
              },
              runId
            )
          }
          onRetry={(run) => backend.runtime.retry(tenantId, run.id, account.user)}
          onCancel={(run) => backend.runtime.cancel(tenantId, run.id, account.user)}
          onPause={(run) => backend.runtime.pause(tenantId, run.id, account.user)}
          onResume={(run) => backend.runtime.resume(tenantId, run.id, account.user)}
          onDecide={(run, decision) => backend.decide(tenantId, run, decision)}
          onUseInput={(input) => {
            editor.current?.setTestInput(input);
            show('edit');
          }}
          onOpenRun={(runId) => void openRun(runId)}
        />
      </main>
    </>
  );
}

/** The host app's side: submit its contact form, and read the inbox the workflow posts to. */
function TryIt({ account }: { account: Account }) {
  const [status, setStatus] = useState('');
  const [inbox, setInbox] = useState(() => backend.notifications.filter((n) => n.tenantId === account.tenantId));
  useEffect(() => backend.watchNotifications(() => setInbox(backend.notifications.filter((n) => n.tenantId === account.tenantId))), [account.tenantId]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const started = await backend.submitForm(account.tenantId, 'contact', { ...data, email: `${data.name.split(' ')[0].toLowerCase()}@example.com` });
    setStatus(started.length ? `Started ${started.length} run. See Runs.` : 'Nothing is listening: publish the automation first.');
  };

  return (
    <aside className="try">
      <h2>Contact form</h2>
      <form onSubmit={submit}>
        <label>
          Name <input name="name" defaultValue="Grace Hopper" required />
        </label>
        <label>
          Company <input name="company" defaultValue="Navy" />
        </label>
        <button type="submit">Submit</button>
      </form>
      <p role="status">{status}</p>
      <h2>Team inbox</h2>
      {inbox.length ? (
        <ul>
          {inbox.map((n) => (
            <li key={n.id}>
              <strong>{n.team}</strong> {n.message}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Empty</p>
      )}
    </aside>
  );
}

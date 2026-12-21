'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RunListHandle, RunListLoadRequest, SaveConflict, VersionInfo, WorkflowBuilderHandle } from '@kraftwizard/workflow-builder';
import type { RunRecord, WorkflowDefinition } from '@kraftwizard/workflow-core';
import { CodeBlock, Icon, type IconName } from '@kraftwizard/site-kit';
import { nodeCode } from '../../data/home';
import { orbitRegistry, SAMPLE_IDS, SAMPLES, TEMPLATES, type SampleId } from '../../data/workflows';
import { Editor, Inspector, Runs } from './lazy';
import { DATA_SOURCES, ENV, formSchema, later, ORBIT_TERMS, orbitConnections, PLANS, ROLES, SECRETS, SENSITIVE, seedVersions, WORKFLOW_FIELDS, type PlanId, type RoleId } from './orbit';

type View = 'editor' | 'runs' | 'json' | 'node';
type Lang = 'en' | 'es';

const VIEWS: Array<{ id: View; label: string; icon: IconName }> = [
  { id: 'editor', label: 'Editor', icon: 'workflow' },
  { id: 'runs', label: 'Runs', icon: 'activity' },
  { id: 'json', label: 'Definition JSON', icon: 'braces' },
  { id: 'node', label: 'Run it in Node', icon: 'terminal' },
];

const SWATCHES: Array<{ label: string; value: string | null }> = [
  { label: 'KraftWizard default', value: null },
  { label: 'Orbit blue', value: '#0f62fe' },
  { label: 'Raspberry', value: '#d0336c' },
  { label: 'Ember', value: '#ea5a24' },
  { label: 'Iris', value: '#5b4cf0' },
  { label: 'Ink', value: '#17151f' },
];

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const RANGE: Record<RunListLoadRequest['range'], number | null> = { day: 864e5, week: 7 * 864e5, month: 30 * 864e5, ever: null };

/**
 * The live playground: @kraftwizard/workflow-builder embedded in Orbit CRM, a
 * pretend customer. Everything the editor calls back into — saving,
 * publishing, versions, connections, option lists — is Orbit's code, here in
 * the page. Test runs are the editor's own dry runs: the MIT runtime in this
 * browser, outside steps returning sample output, and each one lands in
 * Orbit's run history, shown with the real run list and run inspector.
 */
export function Playground() {
  const router = useRouter();
  const registry = useMemo(() => orbitRegistry(), []);
  const connections = useMemo(() => orbitConnections(), []);
  const editor = useRef<WorkflowBuilderHandle | null>(null);
  const runList = useRef<RunListHandle | null>(null);

  const [view, setView] = useState<View>('editor');
  const [sample, setSample] = useState<SampleId>('leadRouting');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [accent, setAccent] = useState<string | null>(null);
  const [plan, setPlan] = useState<PlanId>('pro');
  const [role, setRole] = useState<RoleId>('admin');
  const [lang, setLang] = useState<Lang>('en');
  const [conflictNext, setConflictNext] = useState(false);
  const [status, setStatus] = useState<{ text: string; dirty: boolean }>({ text: 'No changes yet', dirty: false });
  const [revisions, setRevisions] = useState<Partial<Record<SampleId, number>>>({});
  const [json, setJson] = useState<WorkflowDefinition | null>(null);
  const [open, setOpen] = useState<{ record: RunRecord; definition: WorkflowDefinition } | null>(null);
  const [openStep, setOpenStep] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  // Orbit's database, in this page: saved drafts, published versions and the run history.
  const saved = useRef<Partial<Record<SampleId, WorkflowDefinition>>>({});
  const versions = useRef<Partial<Record<SampleId, VersionInfo[]>>>({});
  const runs = useRef<Array<{ record: RunRecord; definition: WorkflowDefinition }>>([]);
  const listeners = useRef(new Set<(record: RunRecord) => void>());
  const sampleRef = useRef(sample);
  sampleRef.current = sample;
  const conflictRef = useRef(conflictNext);
  conflictRef.current = conflictNext;

  const revision = revisions[sample] ?? 1;
  const definitionOf = (s: SampleId) => clone(saved.current[s] ?? SAMPLES[s].definition());
  const versionsOf = (s: SampleId) => (versions.current[s] ??= seedVersions(s));
  const [initial] = useState(() => definitionOf('leadRouting'));

  const bump = (s: SampleId) => {
    const next = (revisions[s] ?? 1) + 1;
    setRevisions((r) => ({ ...r, [s]: next }));
    return next;
  };

  const onSave = useCallback(
    async (definition: WorkflowDefinition) => {
      const s = sampleRef.current;
      if (conflictRef.current) {
        // Someone else saved since this editor loaded: Orbit hands back their version.
        setConflictNext(false);
        const theirs = definitionOf(s);
        theirs.description = 'Priya: big deals go to #orbit-wins as well.';
        const slack = theirs.nodes.find((n) => n.type === 'slack.message');
        if (slack) slack.settings = { ...slack.settings, channel: '#orbit-wins' };
        saved.current[s] = theirs;
        const next = bump(s);
        const conflict: SaveConflict = { conflict: true, theirs, revision: next, by: 'Priya Shah', at: new Date(Date.now() - 120e3).toISOString() };
        return Promise.reject(conflict);
      }
      saved.current[s] = clone(definition);
      const next = bump(s);
      setStatus({ text: `Saved · revision ${next}`, dirty: false });
      return later({ revision: next }, 250);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [revisions]
  );

  const onPublish = useCallback(
    async (definition: WorkflowDefinition, { note }: { note: string }) => {
      const s = sampleRef.current;
      const list = versionsOf(s);
      const version = Math.max(definition.version ?? 1, ...list.map((v) => v.version)) + 1;
      const published = { ...clone(definition), version };
      list.forEach((v) => (v.active = false));
      list.unshift({ version, by: 'You', at: new Date().toISOString(), note, active: true, definition: published });
      saved.current[s] = published;
      setStatus({ text: `Published · v${version}`, dirty: false });
      return later({ version, revision: bump(s) }, 300);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [revisions]
  );

  /** A test run the editor finished: into Orbit's run history, marked as a test. */
  const addRun = useCallback((record: RunRecord) => {
    const definition = editor.current?.getDefinition() ?? definitionOf(sampleRef.current);
    runs.current = [{ record: clone(record), definition: clone(definition) }, ...runs.current.filter((r) => r.record.id !== record.id)];
    listeners.current.forEach((fn) => fn(clone(record)));
    setTesting(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async (request: RunListLoadRequest) => {
    const workflowId = SAMPLES[sampleRef.current].definition().id;
    const since = RANGE[request.range];
    const rows = runs.current
      .map((r) => r.record)
      .filter((r) => r.workflowId === workflowId)
      .filter((r) => request.status === 'all' || r.status === request.status)
      .filter((r) => request.mode === 'all' || r.mode === request.mode)
      .filter((r) => request.version === 'all' || r.version === request.version)
      .filter((r) => request.trigger === 'all' || r.trigger.type === request.trigger)
      .filter((r) => since === null || Date.now() - Date.parse(r.queuedAt) < since);
    const start = Number(request.cursor ?? 0);
    return later({ runs: rows.slice(start, start + 8).map(clone), next: start + 8 < rows.length ? String(start + 8) : null }, 250);
  }, []);

  const subscribe = useCallback((onRecord: (record: RunRecord) => void) => {
    const workflowId = () => SAMPLES[sampleRef.current].definition().id;
    const fn = (record: RunRecord) => record.workflowId === workflowId() && onRecord(record);
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const runTest = () => {
    if (view !== 'editor') show('editor');
    void editor.current?.testRun('dry');
  };

  const show = (next: View) => {
    setView(next);
    if (next === 'json') setJson(editor.current?.getDefinition() ?? definitionOf(sample));
    if (next === 'editor') requestAnimationFrame(() => editor.current?.fit());
    if (next === 'runs') {
      const workflowId = SAMPLES[sample].definition().id;
      // A run to open: the first visit to Runs starts a dry test run of the workflow in the editor.
      if (!runs.current.some((r) => r.record.workflowId === workflowId) && editor.current && !testing) {
        setTesting(true);
        void editor.current.testRun('dry').then((record) => (record ? undefined : setTesting(false)));
      }
    }
  };

  const changeSample = (next: SampleId) => {
    if (editor.current?.isDirty()) saved.current[sample] = editor.current.getDefinition();
    setSample(next);
    setOpen(null);
    setOpenStep(null);
    setStatus({ text: 'No changes yet', dirty: false });
    editor.current?.setDefinition(definitionOf(next), { sampleInput: SAMPLES[next].input, revision: revisions[next] ?? 1 });
    editor.current?.reloadVersions();
    requestAnimationFrame(() => editor.current?.fit());
    if (view === 'json') setJson(definitionOf(next));
  };

  // The run list loads again for another workflow.
  useEffect(() => runList.current?.reload(), [sample]);

  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const slug = SAMPLES[sample].slug;
  const url = view === 'runs' && open ? `${slug}/runs/${open.record.id}${openStep ? `?step=${openStep}` : ''}` : view === 'runs' ? `${slug}/runs` : slug;
  const permissions = ROLES[role].permissions;
  const messages = ORBIT_TERMS[lang];
  const current = SAMPLES[sample];

  return (
    <div className="site-pg site-reveal">
      <div className="site-pg-bar">
        <div className="site-pg-group">
          <div
            className="kw-seg"
            role="tablist"
            aria-label="Playground output"
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
              const i = VIEWS.findIndex((v) => v.id === view);
              const next = (i + (e.key === 'ArrowRight' ? 1 : -1) + VIEWS.length) % VIEWS.length;
              tabs.current[next]?.focus();
              show(VIEWS[next].id);
            }}
          >
            {VIEWS.map((v, i) => (
              <button
                key={v.id}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`pg-tab-${v.id}`}
                aria-selected={view === v.id}
                aria-controls={`view-${v.id}`}
                tabIndex={view === v.id ? 0 : -1}
                onClick={() => show(v.id)}
              >
                <Icon name={v.icon} className="kw-i-sm" />
                {v.label}
              </button>
            ))}
          </div>
        </div>
        <div className="site-pg-group">
          <label className="kw-sr-only" htmlFor="sampleSel">
            Sample workflow
          </label>
          <select className="kw-select ws-pg-select" id="sampleSel" value={sample} onChange={(e) => changeSample(e.target.value as SampleId)}>
            {SAMPLE_IDS.map((id) => (
              <option key={id} value={id}>
                {SAMPLES[id].label}
              </option>
            ))}
          </select>
          <button type="button" className="kw-btn kw-btn-sm" onClick={runTest} title="Calls testRun() on the editor’s handle">
            <Icon name="play" className="kw-i-sm" />
            Run test
          </button>
          <Link className="kw-btn kw-btn-sm kw-btn-primary" href={`/builder?sample=${sample}`}>
            <Icon name="maximize" className="kw-i-sm" />
            Open the full builder
          </Link>
        </div>
        <span className="site-pg-spacer" />
        <div className="site-pg-group">
          <span className="site-pg-label" id="accentLabel">
            Match host brand
          </span>
          <div className="site-swatches" role="group" aria-labelledby="accentLabel">
            {SWATCHES.map((s) => (
              <button
                key={s.label}
                type="button"
                className={`site-swatch${s.value ? '' : ' is-default'}`}
                style={s.value ? { background: s.value } : undefined}
                aria-pressed={accent === s.value}
                aria-label={s.label}
                title={s.label}
                onClick={() => setAccent(s.value)}
              />
            ))}
          </div>
        </div>
        <div className="site-pg-group">
          <div className="kw-seg" role="group" aria-label="Editor theme">
            {(['light', 'dark'] as const).map((t) => (
              <button key={t} type="button" aria-pressed={theme === t} onClick={() => setTheme(t)}>
                <Icon name={t === 'light' ? 'sun' : 'moon'} className="kw-i-sm" />
                {t === 'light' ? 'Light' : 'Dark'}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="site-pg-bar ws-pg-bar2" role="group" aria-label="What Orbit tells the editor">
        <div className="site-pg-group">
          <label className="site-pg-label" htmlFor="planSel">
            Orbit plan
          </label>
          <select className="kw-select ws-pg-select" id="planSel" value={plan} onChange={(e) => setPlan(e.target.value as PlanId)} title="allowedSteps: the steps this account may use">
            {(Object.keys(PLANS) as PlanId[]).map((id) => (
              <option key={id} value={id}>
                {PLANS[id].label}
              </option>
            ))}
          </select>
        </div>
        <div className="site-pg-group">
          <label className="site-pg-label" htmlFor="roleSel">
            Signed in as
          </label>
          <select className="kw-select ws-pg-select" id="roleSel" value={role} onChange={(e) => setRole(e.target.value as RoleId)} title="permissions: what this person may do">
            {(Object.keys(ROLES) as RoleId[]).map((id) => (
              <option key={id} value={id}>
                {ROLES[id].label}
              </option>
            ))}
          </select>
        </div>
        <div className="site-pg-group">
          <span className="site-pg-label" id="langLabel">
            Language
          </span>
          <div className="kw-seg" role="group" aria-labelledby="langLabel">
            {(['en', 'es'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
                {l === 'en' ? 'English' : 'Español'}
              </button>
            ))}
          </div>
        </div>
        <span className="site-pg-spacer" />
        <div className="site-pg-group">
          <button type="button" className="kw-btn kw-btn-sm" aria-pressed={conflictNext} onClick={() => setConflictNext(true)} title="The next save gets a conflict back">
            <Icon name="users" className="kw-i-sm" />
            A colleague saves
          </button>
        </div>
      </div>

      <div className="site-browser">
        <div className="site-browser-bar" aria-hidden="true">
          <span className="site-dots">
            <i />
            <i />
            <i />
          </span>
          <div className="site-url">
            <Icon name="lock" className="kw-i-xs" />
            <span>
              app.orbit-crm.example/
              <b>automations/{url}</b>
            </span>
          </div>
          <span className="site-bar-end" />
        </div>
        <div className="site-host" data-kw-theme={theme} style={accent ? ({ '--host-accent': accent } as React.CSSProperties) : undefined}>
          <div className="site-host-head">
            <span className="site-host-logo">
              <i aria-hidden="true">O</i>Orbit CRM
            </span>
            <nav className="site-host-nav" aria-label="Orbit CRM navigation (demo)">
              <span>Contacts</span>
              <span>Deals</span>
              <span>Forms</span>
              <span className="is-on">Automations</span>
            </nav>
            <div className="site-host-actions">
              <span className={`site-host-status${status.dirty ? ' is-dirty' : ''}`} role="status">
                <i aria-hidden="true" />
                <span>{conflictNext ? 'Priya saved this in another tab' : status.text}</span>
              </span>
              <button type="button" className="site-host-save" onClick={() => void editor.current?.save()}>
                <Icon name="check" className="kw-i-sm" />
                Save automation
              </button>
            </div>
          </div>
          <div className="site-host-body">
            <div className={`site-view${view === 'editor' ? ' is-on' : ''}`} id="view-editor" role="tabpanel" aria-labelledby="pg-tab-editor">
              <div className="site-builder-slot" style={{ height: 720 }}>
                <Editor
                  handle={editor}
                  definition={initial}
                  revision={revision}
                  chrome="full"
                  height="100%"
                  theme={theme}
                  accent={accent}
                  sampleInput={current.input}
                  sampleLabel={current.inputLabel}
                  showRunPanel
                  locale={lang}
                  messages={messages}
                  registry={registry}
                  allowedSteps={PLANS[plan].allowedSteps}
                  permissions={permissions}
                  readOnly={role === 'viewer'}
                  templates={TEMPLATES}
                  // Orbit keeps Save in its own header, and adds a button of its own.
                  toolbar={{ hide: ['save'], extra: [{ label: 'Help', icon: 'book', tip: 'A button Orbit added (toolbar.extra)', onClick: () => router.push('/docs#embed') }] }}
                  workflowFields={WORKFLOW_FIELDS}
                  dataSources={DATA_SOURCES}
                  formSchema={formSchema}
                  connections={connections}
                  env={ENV}
                  secrets={SECRETS}
                  sensitive={SENSITIVE}
                  versions={() => later(versionsOf(sampleRef.current), 450)}
                  onSave={onSave}
                  onPublish={onPublish}
                  onActivateVersion={(v) => {
                    versionsOf(sampleRef.current).forEach((x) => (x.active = x.version === v.version));
                    return later(undefined, 250);
                  }}
                  onDeactivateVersion={() => {
                    versionsOf(sampleRef.current).forEach((x) => (x.active = false));
                    return later(undefined, 250);
                  }}
                  onRestoreVersion={(v) => editor.current?.setDefinition(clone(v.definition))}
                  onDirtyChange={(dirty) => setStatus(dirty ? { text: 'Unsaved changes', dirty: true } : (s) => s)}
                  onEvent={(name, payload) => {
                    if (name === 'run:end' && payload) addRun(payload as RunRecord);
                  }}
                  onError={({ area, error }) => console.warn(`[Orbit] the editor reported a problem in ${area}:`, error)}
                />
              </div>
            </div>
            <div className={`site-view${view === 'runs' ? ' is-on' : ''}`} id="view-runs" role="tabpanel" aria-labelledby="pg-tab-runs">
              <div className="ws-runs">
                <div>
                  {view === 'runs' || open ? (
                    <Runs
                      handle={runList}
                      load={load}
                      subscribe={subscribe}
                      selectedId={open?.record.id ?? null}
                      height="100%"
                      theme={theme}
                      accent={accent}
                      locale={lang}
                      messages={messages}
                      registry={registry}
                      permissions={{ viewRuns: permissions.viewRuns }}
                      onOpen={(record) => {
                        const found = runs.current.find((r) => r.record.id === record.id);
                        setOpen({ record, definition: found?.definition ?? definitionOf(sample) });
                        setOpenStep(null);
                      }}
                    />
                  ) : null}
                </div>
                <div>
                  {open ? (
                    <Inspector
                      run={open.record}
                      definition={open.definition}
                      stepId={openStep}
                      height="100%"
                      theme={theme}
                      accent={accent}
                      locale={lang}
                      messages={messages}
                      registry={registry}
                      sensitive={SENSITIVE}
                      permissions={{ actOnRuns: permissions.actOnRuns, test: permissions.test, viewRuns: permissions.viewRuns }}
                      onSelect={setOpenStep}
                      onUseInput={(input) => {
                        show('editor');
                        editor.current?.setTestInput(input);
                      }}
                    />
                  ) : (
                    <div className="ws-runs-empty">{testing ? 'Running a test of this workflow, so there’s a run to open…' : 'Pick a run to open it on the canvas of the version it ran on.'}</div>
                  )}
                </div>
              </div>
            </div>
            <div className={`site-view${view === 'json' ? ' is-on' : ''}`} id="view-json" role="tabpanel" aria-labelledby="pg-tab-json">
              <div className="site-view-pad">
                <p className="ws-out-note">What Orbit stores when you press Save: nodes, edges and settings, versioned.</p>
                {json ? <CodeBlock code={JSON.stringify(json, null, 2)} lang="json" label={`${json.id}.json`} /> : null}
              </div>
            </div>
            <div className={`site-view${view === 'node' ? ' is-on' : ''}`} id="view-node" role="tabpanel" aria-labelledby="pg-tab-node">
              <div className="site-view-pad">
                <p className="ws-out-note">The runtime is a library in your backend. These lines are all it takes to run the definition you just edited.</p>
                <CodeBlock code="$ npm i @kraftwizard/workflow-core" lang="shell" label="Terminal" />
                <div style={{ height: 14 }} />
                <CodeBlock code={nodeCode(current.definition().id)} lang="tsx" label="server/automations.ts" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="site-pg-foot">
        <span>
          <Icon name="cpu" className="kw-i-sm" />
          Test runs execute the MIT runtime right here in your browser: nothing is sent anywhere.
        </span>
        <span>
          <Icon name="database" className="kw-i-sm" />
          “Save automation” is Orbit’s button: it stores the JSON definition. Publishing, versions and run history are Orbit’s too; the editor calls back.
        </span>
      </div>
    </div>
  );
}

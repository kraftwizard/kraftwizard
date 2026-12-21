'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { portsOf, type RunEvent, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { Icon } from '@kraftwizard/site-kit';
import { orbitRegistry, SAMPLES } from '../../data/workflows';

type RowStatus = 'running' | 'success' | 'error' | 'skipped';
interface Row {
  id: string;
  name: string;
  sub: string;
  status: RowStatus;
  ms?: number;
}

const registry = orbitRegistry();
/** How long each step's row stays on screen before the next: the run itself takes milliseconds. */
const PACE = 420;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const fmtMs = (ms: number) => (ms < 1000 ? `${Math.max(0, Math.round(ms))} ms` : `${(ms / 1000).toFixed(2)} s`);

/** What a finished step's row says: the branch it took, or that an outside call was sampled. */
function summary(def: WorkflowDefinition, nodeId: string, port: unknown): string {
  const node = def.nodes.find((n) => n.id === nodeId);
  const manifest = node && registry.get(node.type);
  if (!node || !manifest) return '';
  const ports = portsOf(manifest, node.settings);
  if (ports.length > 1) return `${ports.find((p) => p.id === port)?.label || String(port)} branch`;
  if (manifest.trigger) return 'Received the submission';
  if (manifest.external) return `${manifest.label} · sample output, dry run`;
  return manifest.label;
}

/**
 * The hero's test run: lead routing on the MIT runtime, in this browser, with
 * in-memory adapters. The runtime emits each step's events as it runs; the
 * rows show them one after another, at a pace a person can follow.
 */
export function HeroRun() {
  const [rows, setRows] = useState<Row[]>([]);
  const [runId, setRunId] = useState('run_…');
  const [summaryText, setSummaryText] = useState<{ text: string; ok: boolean } | null>(null);
  const [running, setRunning] = useState(false);
  const busy = useRef(false);

  const run = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setRunning(true);
    setRows([]);
    setSummaryText({ text: 'Running a test with a sample submission…', ok: false });
    try {
      const { createRuntime, MemoryQueue, MemoryStorage } = await import('@kraftwizard/workflow-core/runtime');
      const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue(), registry });
      const sample = SAMPLES.leadRouting;
      const def = sample.definition();
      const events: RunEvent[] = [];
      const started = performance.now();
      const record = await runtime.test(def, sample.input, { tenantId: 'orbit', testMode: 'dry', onEvent: (e) => events.push(e) });
      const took = performance.now() - started;
      setRunId(record.id);
      const name = (id: string) => def.nodes.find((n) => n.id === id)?.name ?? id;
      for (const e of events) {
        if (!e.nodeId) continue;
        const id = e.nodeId;
        if (e.type === 'step.started') {
          setRows((r) => [...r, { id, name: name(id), sub: 'Running…', status: 'running' }]);
          await wait(PACE);
        } else if (e.type === 'step.succeeded' || e.type === 'step.failed') {
          const row: Row = {
            id,
            name: name(id),
            sub: e.type === 'step.failed' ? String((e.data?.error as { message?: string } | undefined)?.message ?? 'Failed') : summary(def, id, e.data?.port),
            status: e.type === 'step.failed' ? 'error' : 'success',
            ms: typeof e.data?.ms === 'number' ? e.data.ms : undefined,
          };
          setRows((r) => (r.some((x) => x.id === id) ? r.map((x) => (x.id === id ? row : x)) : [...r, row]));
          if (!events.some((x) => x.type === 'step.started' && x.nodeId === id)) await wait(PACE);
        } else if (e.type === 'step.skipped') {
          setRows((r) => [...r, { id, name: name(id), sub: 'Branch not taken', status: 'skipped' }]);
          await wait(PACE / 2);
        }
      }
      setSummaryText(record.status === 'succeeded' ? { text: `Run succeeded in ${fmtMs(took)}`, ok: true } : { text: `The run ${record.status}`, ok: false });
    } catch (err) {
      console.warn('[KraftWizard Workflow] the hero test run failed:', err);
      setSummaryText({ text: 'The test run hit an error — see the console.', ok: false });
    } finally {
      busy.current = false;
      setRunning(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(run, 500);
    return () => clearTimeout(timer);
  }, [run]);

  return (
    <div className="ws-run" aria-live="polite">
      <div className="ws-run-head">
        <span className="site-pulse" aria-hidden="true" />
        <b>Test run</b>
        <span className="kw-mono">{runId}</span>
      </div>
      <ol className="ws-run-list" aria-label="Test run steps">
        {rows.map((row) => (
          <li key={row.id} className={`ws-run-row is-${row.status}`}>
            <span className="ws-ico">
              <Icon name={row.status === 'running' ? 'loader' : row.status === 'error' ? 'x' : row.status === 'skipped' ? 'minus' : 'check'} className={row.status === 'running' ? 'kw-spin' : undefined} />
            </span>
            <span className="ws-name">
              {row.name}
              <small>{row.sub}</small>
            </span>
            <span className="ws-ms">{row.ms !== undefined ? fmtMs(row.ms) : ''}</span>
          </li>
        ))}
      </ol>
      <div className="ws-run-foot">
        <span>{summaryText ? summaryText.ok ? <b>{summaryText.text}</b> : summaryText.text : 'Starting a test run…'}</span>
        <button type="button" className="kw-btn kw-btn-sm" onClick={run} disabled={running}>
          <Icon name="refresh" className="kw-i-sm" />
          Replay
        </button>
      </div>
    </div>
  );
}

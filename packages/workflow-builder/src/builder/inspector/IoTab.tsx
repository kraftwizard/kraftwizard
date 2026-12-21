/**
 * Input & Output: the data a step received and what it returned in the last
 * test run — status, attempts, time, the branch it took and any error — with
 * the host's sensitive paths masked. An output can be pinned so
 * test runs reuse it instead of running the step. Before any test
 * it shows sample data, and it always says where the data came from.
 */
import { useId, useState } from 'react';
import { ancestors, indexGraph, topoOrder, portsOf, type StepManifest, type StepRecord, type WorkflowNode } from '@kraftwizard/workflow-core';
import { errorText, intlLocale, loadErrorStrings } from '../../i18n';
import { useStrings } from '../../i18n/useStrings';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, useUi } from '../context';
import { MASK, maskPaths, varsFor } from './data';
import { usePreviewData } from './state';

const fmtMs = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`);
const BADGE: Record<string, string> = { succeeded: 'kw-success', failed: 'kw-danger', waiting: 'kw-warning', running: 'kw-info', skipped: '' };

function durationOf(r: StepRecord): number | null {
  const first = r.attempts[0];
  const last = r.attempts[r.attempts.length - 1];
  if (!first?.startedAt || !last?.endedAt) return null;
  return Date.parse(last.endedAt) - Date.parse(first.startedAt);
}

/** Lines a value shows before it folds. */
const FOLD = 20;

/** JSON with keys, strings, numbers and literals marked for the code block's colours. */
export function Json({ value, label }: { value: unknown; label: string }) {
  const { t } = useBuilder();
  const id = useId();
  const [open, setOpen] = useState(false);
  const full = JSON.stringify(value, null, 2) ?? 'undefined';
  const all = full.split('\n');
  // A large value folds to its first lines; JSON.stringify never breaks a line inside a string, so the cut never splits a token.
  const folds = all.length > FOLD;
  const text = folds && !open ? `${all.slice(0, FOLD).join('\n')}\n…` : full;
  const parts: React.ReactNode[] = [];
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  let at = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > at) parts.push(text.slice(at, m.index));
    const cls = m[1] ? (m[2] ? 'kw-hl-k' : 'kw-hl-s') : m[3] ? 'kw-hl-b' : 'kw-hl-n';
    parts.push(
      <span key={k++} className={cls}>
        {m[1] ?? m[0]}
      </span>
    );
    if (m[2]) parts.push(m[2]);
    at = m.index + m[0].length;
  }
  parts.push(text.slice(at));
  return (
    <>
      <pre className="kw-code" id={id} tabIndex={0} aria-label={label}>
        <code>{parts}</code>
      </pre>
      {folds ? (
        <button type="button" className="kw-btn kw-btn-ghost kw-btn-sm kwwb-json-fold" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
          {open ? t('io.less') : t('io.more', { n: all.length })}
        </button>
      ) : null}
    </>
  );
}

export function IoTab({ node, manifest }: { node: WorkflowNode; manifest: StepManifest | undefined }) {
  const { t, ui, props, actions, permissions, features } = useBuilder();
  const def = useEditor((s) => s.definition);
  const record = useUi((s) => s.run.record);
  const running = useUi((s) => s.run.running);
  const pinned = useUi((s) => (Object.prototype.hasOwnProperty.call(s.pins, node.id) ? s.pins[node.id] : undefined));
  const isPinned = useUi((s) => Object.prototype.hasOwnProperty.call(s.pins, node.id));
  const only = useUi((s) => s.run.only);
  const testInput = useUi((s) => s.testInput);
  // A step's error by its code once the strings load (EMB-21).
  useStrings(loadErrorStrings, t.locale, (e) => actions.report('chunk', e, 'errors'));
  const data = usePreviewData();
  const r = record?.steps[node.id];
  const trigger = !!manifest?.trigger;
  const canTest = permissions.test && features.testRuns;
  const mask = t('io.masked', null, MASK);

  const testButton = canTest ? (
    <button type="button" className="kw-btn kw-btn-sm" disabled={running} onClick={() => void actions.testRun('dry', { only: node.id })}>
      <Icon name="play" className="kw-i-sm" />
      {t('insp.test')}
    </button>
  ) : null;

  // Sample data before any test, or when the last test was another step's and didn't reach this one (TST-10).
  const sample = !isPinned && !r && (!record || (!!only && only !== node.id));

  // The input: each earlier step's output, in run order (a trigger's is the test input).
  const index = indexGraph(def);
  const before = ancestors(def, node.id, index);
  let order: string[];
  try {
    order = topoOrder(def, index).filter((id) => before.has(id));
  } catch {
    order = [...before];
  }
  const input = trigger
    ? { payload: (record?.input ?? testInput ?? props.sampleInput ?? data.steps[node.id] ?? {}) as unknown }
    : Object.fromEntries(order.map((id) => [id, data.steps[id]]).filter(([, v]) => v !== undefined));
  const vars = varsFor(def, node.id, data, index);
  if (!trigger && Object.keys(vars).length) (input as Record<string, unknown>).vars = vars;
  const sensitive = props.sensitive ?? [];
  const maskedIn = trigger
    ? { payload: maskPaths({ [node.id]: (input as { payload: unknown }).payload }, sensitive, def, mask)[node.id] }
    : maskPaths(input, sensitive, def, mask);
  const output = isPinned ? pinned : sample ? data.steps[node.id] : r?.output;
  const maskedOut = maskPaths({ [node.id]: output }, sensitive, def, mask)[node.id];
  const lastAttempt = r?.attempts[r.attempts.length - 1];
  const failure = lastAttempt?.error ?? (record?.error?.nodeId === node.id ? record.error : undefined);
  // In the editor's language, by its code (EMB-21).
  const error = failure?.message ? errorText(t, failure) : null;
  const ms = r ? durationOf(r) : null;
  const ports = manifest ? portsOf(manifest, node.settings) : [];
  const portLabel = r?.port ? (ports.find((p) => p.id === r.port)?.label ?? r.port) : null;
  const at = record?.startedAt ? new Date(record.startedAt).toLocaleTimeString(intlLocale(t.locale)) : '';
  const from = !only ? t('io.fromRun', { at }) : only === node.id ? t('io.fromStep', { at }) : t('io.fromOther', { name: def.nodes.find((n) => n.id === only)?.name ?? only, at }, 'From testing “{name}” at {at}');

  const pin = () => {
    ui.set((s) => ({ pins: { ...s.pins, [node.id]: r?.output } }));
    actions.toast(t('io.pinnedToast', { name: node.name ?? manifest?.label ?? node.id }));
  };
  const unpin = () =>
    ui.set((s) => {
      const pins = { ...s.pins };
      delete pins[node.id];
      return { pins };
    });

  return (
    <div className="kwwb-io">
      {isPinned ? (
        <div className="kwwb-io-note is-pin">
          <Icon name="flag" className="kw-i-sm" />
          {t('io.pinned')}
        </div>
      ) : sample ? (
        <div className="kwwb-io-note">
          <Icon name="info" className="kw-i-sm" />
          {t('io.sample')}
        </div>
      ) : (
        <div className="kwwb-io-note is-live">
          <Icon name="activity" className="kw-i-sm" />
          {from}
        </div>
      )}
      {r ? (
        <div className="kwwb-kvs" role="group" aria-label={t('ins.step')}>
          <div className="kwwb-kv">
            <span>{t('rl.status')}</span>
            <span className={`kw-badge kw-dot ${BADGE[r.status] ?? ''}`}>{t(`st.${r.status}`, null, r.status)}</span>
          </div>
          {r.attempts.length ? (
            <div className="kwwb-kv">
              <span>{t('ins.attempts')}</span>
              <span>{r.attempts.length}</span>
            </div>
          ) : null}
          {ms != null ? (
            <div className="kwwb-kv">
              <span>{t('ins.duration')}</span>
              <span>{fmtMs(ms)}</span>
            </div>
          ) : null}
          {portLabel && ports.length > 1 ? (
            <div className="kwwb-kv">
              <span>{t('io.port')}</span>
              <span>{t(`port.${node.type}.${r.port}`, null, t(`port.${r.port}`, null, portLabel))}</span>
            </div>
          ) : null}
          {error ? (
            <div className="kwwb-kv">
              <span>{t('ins.error')}</span>
              <span role="alert" title={error.text !== failure!.message ? failure!.message : undefined}>
                {error.text}
                {error.detail ? <small className="kwwb-errtext-detail">{error.detail}</small> : null}
                {failure?.field ? (
                  <>
                    {' '}
                    {/* To the setting the runtime says is at fault (TST-09). */}
                    <button type="button" className="kwwb-linkbtn" onClick={() => actions.showField(node.id, failure.field)}>
                      {t('run.fix')}
                    </button>
                  </>
                ) : null}
              </span>
            </div>
          ) : null}
          {r.warning ? (
            <div className="kwwb-kv">
              <span>{t('st.warning')}</span>
              <span>{r.warning}</span>
            </div>
          ) : null}
        </div>
      ) : !isPinned && !sample ? (
        <div className="kwwb-io-note">
          <Icon name="info" className="kw-i-sm" />
          {t('ins.notRun')} — {t('ins.pendingText')}
        </div>
      ) : null}
      <div className="kwwb-sec">
        <div className="kwwb-sec-title">
          {t('io.input')} <span>{trigger ? t('io.payload') : t.n('io.earlier', order.length)}</span>
        </div>
        <Json value={maskedIn} label={t('io.input')} />
      </div>
      <div className="kwwb-sec">
        <div className="kwwb-sec-title">
          {t('io.output')} <span>{t('io.as', { path: `{{${node.id}.…}}` })}</span>
        </div>
        {output === undefined ? <p className="kwwb-desc">{t('ins.notRun')}</p> : <Json value={maskedOut} label={t('io.output')} />}
        <div className="kwwb-io-acts" style={{ gap: 6 }}>
          {testButton}
          {!trigger && canTest ? (
            isPinned ? (
              <button type="button" className="kw-btn kw-btn-sm" disabled={running} onClick={unpin}>
                <Icon name="x" className="kw-i-sm" />
                {t('io.unpin')}
              </button>
            ) : r?.output !== undefined ? (
              <button type="button" className="kw-btn kw-btn-sm" disabled={running} onClick={pin}>
                <Icon name="flag" className="kw-i-sm" />
                {t('io.pin')}
              </button>
            ) : null
          ) : null}
        </div>
      </div>
    </div>
  );
}

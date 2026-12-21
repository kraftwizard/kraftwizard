/**
 * The inspector for one step: its name, type, ID and docs; its problems; and
 * the Settings and Input & Output tabs.
 */
import { useCallback, useId, useRef, useState, type KeyboardEvent } from 'react';
import { portsOf, type StepManifest, type WorkflowNode } from '@kraftwizard/workflow-core';
import { fieldLabel, issueText } from '../../i18n';
import { rowStep } from '../../ui/dir';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, useUi, type InspectorTab } from '../context';
import { colorOf } from '../steps';
import { conditionsToExpression, evaluate, expressionToConditions, variables } from './data';
import { SettingsForm } from './SettingsForm';
import { StepOptions } from './StepOptions';
import { StepContext, useStep, useStepValue } from './state';
import { takesTemplates } from './fields';
import { Later, later, VariablePicker } from '../lazy';

// The Input / Output tab loads when first opened (G-37: room up front).
const IoTab = later(() => import('./IoTab').then((m) => m.IoTab));

const CONDITION_STEPS = new Set(['logic.if', 'logic.filter']);

export function StepInspector({ node }: { node: WorkflowNode }) {
  const { t, ui, actions, props, readOnly, permissions, features, manifestOf } = useBuilder();
  const m = manifestOf(node.type);
  const running = useUi((s) => s.run.running);
  const tab = useUi((s) => s.inspectorTab);
  const issues = useEditor((s) => s.issues);
  const locked = readOnly || running;
  const step = useStepValue(node, m, locked);
  const base = useId().replace(/:/g, '');
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});

  const mine = issues.filter((i) => i.nodeId === node.id);
  const errors = mine.filter((i) => i.level === 'error').length;
  const name = node.name ?? m?.label ?? node.id;
  const typeLabel = m ? t(`step.${m.type}`, null, m.label) : node.type;
  const trig = !!m?.trigger;
  const ports = m ? portsOf(m, node.settings) : [];

  const setTab = (k: InspectorTab, focus = false) => {
    ui.set({ inspectorTab: k });
    if (focus) requestAnimationFrame(() => tabs.current[k]?.focus());
  };
  const onTabKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const order: InspectorTab[] = ['settings', 'io'];
    const i = order.indexOf(tab);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? order.length - 1 : (i + rowStep(e) + order.length) % order.length;
    setTab(order[next], true);
  };

  const copyId = () => {
    try {
      void navigator.clipboard?.writeText(node.id).catch(() => undefined);
    } catch {
      // Copying is a convenience; the ID is on screen either way.
    }
    actions.toast(t('insp.copied', { id: node.id }));
  };

  const docs = m?.docsUrl;
  const tabList: Array<[InspectorTab, string]> = [
    ['settings', t('insp.settings')],
    ['io', t('insp.io')],
  ];

  return (
    <StepContext.Provider value={step}>
      <div className="kwwb-insp-head">
        <div className="kwwb-insp-id">
          <span className="kwwb-insp-tile" style={{ ['--c' as string]: colorOf(m) }} aria-hidden="true">
            <Icon name={m?.icon ?? 'help'} />
          </span>
          <div className="kwwb-insp-title">
            <input
              className="kwwb-name"
              value={node.name ?? name}
              aria-label={t('insp.name')}
              spellCheck={false}
              autoComplete="off"
              readOnly={locked}
              onChange={(e) => actions.updateNode(node.id, { name: e.target.value }, 'name')}
            />
            <span className="kwwb-insp-type">
              {typeLabel} · <code>{node.id}</code>{' '}
              <button type="button" className="kwwb-linkbtn" onClick={copyId} aria-label={t('insp.copyId', { id: node.id })} title={t('insp.copyId', { id: node.id })}>
                <Icon name="copy" className="kw-i-xs" />
              </button>
              {docs ? (
                <>
                  {' · '}
                  <a
                    className="kwwb-docs"
                    href={docs}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (!props.onOpenDocs) return;
                      e.preventDefault();
                      actions.call('onOpenDocs', props.onOpenDocs, docs);
                    }}
                  >
                    {t('insp.docs')}
                  </a>
                </>
              ) : null}
            </span>
          </div>
          {permissions.test && features.testRuns ? (
            <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" disabled={running} onClick={() => void actions.testRun('dry', { only: node.id })} aria-label={t('insp.test')} title={t('insp.testTip')}>
              <Icon name="play" className="kw-i-sm" />
            </button>
          ) : null}
          {!locked && ports.length ? (
            <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" onClick={() => ui.set({ overlay: { kind: 'connectTo', from: node.id, port: ports[0].id } })} aria-label={t('insp.connect')} title={t('insp.connect')}>
              <Icon name="link" className="kw-i-sm" />
            </button>
          ) : null}
          {!locked && features.duplicate && !trig ? (
            <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" onClick={() => actions.duplicate(node.id)} aria-label={t('insp.dup')} title={t('insp.dupTip')}>
              <Icon name="copy" className="kw-i-sm" />
            </button>
          ) : null}
          {!locked && features.delete ? (
            <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" onClick={() => actions.deleteSteps([node.id])} aria-label={t('insp.del')} title={t('insp.delTip')}>
              <Icon name="trash" className="kw-i-sm" />
            </button>
          ) : null}
          <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm kwwb-only-narrow" onClick={() => ui.set({ inspectorOpen: false })} aria-label={t('insp.close')}>
            <Icon name="x" className="kw-i-sm" />
          </button>
        </div>
        <div className="kw-tabs kwwb-tabs" role="tablist" aria-label={t('aria.insp')} onKeyDown={onTabKey}>
          {tabList.map(([k, label]) => (
            <button
              key={k}
              ref={(el) => {
                tabs.current[k] = el;
              }}
              type="button"
              className="kw-tab"
              role="tab"
              id={`${base}-tab-${k}`}
              aria-controls={`${base}-panel`}
              aria-selected={tab === k}
              tabIndex={tab === k ? 0 : -1}
              onClick={() => setTab(k)}
            >
              {label}
              {k === 'settings' && errors ? (
                <span className="kw-count kwwb-count-warn" aria-label={t('insp.errors', { n: errors })}>
                  {errors}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>
      <div className="kwwb-insp-body" id={`${base}-panel`} role="tabpanel" aria-labelledby={`${base}-tab-${tab}`}>
        {mine.length ? (
          <div className="kwwb-issues" role="status">
            {mine.map((i, k) => (
              <div key={k} className={`kwwb-issue${i.level === 'warning' ? ' is-warning' : ''}`}>
                <Icon name={i.level === 'warning' ? 'info' : 'alert'} className="kw-i-sm" />
                <span>{issueText(t, i)}</span>
                {i.field && tab === 'settings' ? (
                  <button type="button" onClick={() => actions.showField(node.id, i.field)}>
                    {t('health.show')}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
        {tab === 'io' ? (
          <Later>
            <IoTab node={node} manifest={m} />
          </Later>
        ) : (
          <SettingsTab node={node} manifest={m} />
        )}
      </div>
    </StepContext.Provider>
  );
}

function SettingsTab({ node, manifest }: { node: WorkflowNode; manifest: StepManifest | undefined }) {
  const { t, actions } = useBuilder();
  const step = useStep();
  const [vars, setVars] = useState(false);
  const [exprMode, setExprMode] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const closeVars = useCallback(() => {
    setVars(false);
    opener.current?.focus();
  }, []);

  if (!manifest) {
    // Why it can't be edited, and that the workflow can't run with it (G-38).
    return (
      <p className="kwwb-desc">
        {t('insp.unknown', { type: node.type })} {t('insp.unknownRun')}
      </p>
    );
  }
  const condStep = CONDITION_STEPS.has(node.type);
  const templated = manifest.settings.some((f) => f.type === 'conditions' || (['text', 'textarea', 'code'].includes(f.type) && takesTemplates(f) && !f.source));
  const canUseVars = templated && !manifest.trigger && !step.locked;

  const insert = (token: string) => {
    const { last, all } = step.targets;
    const target = last && all.has(last) ? last : all.values().next().value;
    setVars(false);
    if (!target) return;
    target.insert(token);
    actions.toast(t('vars.inserted', { token }));
  };

  return (
    <>
      <p className="kwwb-desc">{t(`step.${manifest.type}.d`, null, manifest.description)}</p>
      {canUseVars ? (
        <div className="kwwb-varbar">
          <span>{t('insp.vars')}</span>
          <button
            ref={opener}
            type="button"
            className="kw-btn kw-btn-sm"
            data-vars-toggle=""
            aria-haspopup="dialog"
            aria-expanded={vars}
            onClick={() => setVars((v) => !v)}
          >
            <Icon name="braces" className="kw-i-sm" />
            {t('insp.insertVar')}
          </button>
        </div>
      ) : null}
      {condStep && !step.locked ? (
        <div className="kwwb-exprbar">
          <button type="button" className="kwwb-linkbtn" aria-pressed={exprMode} onClick={() => setExprMode((x) => !x)}>
            <Icon name={exprMode ? 'rows' : 'code'} className="kw-i-sm" />
            {exprMode ? t('insp.asRows') : t('insp.asExpr')}
          </button>
        </div>
      ) : null}
      {condStep && exprMode && !step.locked ? <ExpressionEditor node={node} onDone={() => setExprMode(false)} /> : <SettingsForm node={node} manifest={manifest} />}
      <Preview node={node} manifest={manifest} />
      <StepOptions node={node} />
      {vars ? (
        <Later>
          <VariablePicker onClose={closeVars} onPick={insert} items={variables(step.completion)} nodes={step.completion.definition.nodes} />
        </Later>
      ) : null}
    </>
  );
}

/** "Edit as expression" for condition rows: the rows as one expression, and back. */
function ExpressionEditor({ node, onDone }: { node: WorkflowNode; onDone: () => void }) {
  const { t, actions } = useBuilder();
  const id = `${useId().replace(/:/g, '')}-expr`;
  const [text, setText] = useState(() => conditionsToExpression(node.settings ?? {}));
  const [error, setError] = useState<string | null>(null);
  const apply = () => {
    const r = expressionToConditions(text);
    if (!r.ok) {
      const reason =
        r.reason === 'mixed'
          ? t('insp.exprMixed')
          : r.reason === 'row'
            ? t('insp.exprRow', { part: r.detail })
            : r.detail;
      setError(t('insp.exprBad', { reason }));
      return;
    }
    actions.updateSettings(node.id, { ...node.settings, logic: r.logic, conditions: r.conditions });
    onDone();
  };
  return (
    <div className="kwwb-form">
      <label className="kwf-label" htmlFor={id}>
        {t('insp.asExpr')}
      </label>
      <textarea
        id={id}
        className="kwf-input kwwb-expr"
        style={{ fontFamily: 'var(--kw-font-mono, ui-monospace, monospace)' }}
        rows={4}
        spellCheck={false}
        value={text}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-help${error ? ` ${id}-err` : ''}`}
        onChange={(e) => {
          setText(e.target.value);
          setError(null);
        }}
      />
      <p className="kwf-helper-text" id={`${id}-help`}>
        {t('insp.exprHelp')}
      </p>
      {error ? (
        <p className="kwwb-expr-err" id={`${id}-err`} role="alert">
          {error}
        </p>
      ) : null}
      <button type="button" className="kw-btn kw-btn-sm kw-btn-primary" onClick={apply}>
        {t('insp.exprApply')}
      </button>
    </div>
  );
}

/** What an email or Slack message will look like with the test data. */
function Preview({ node, manifest }: { node: WorkflowNode; manifest: StepManifest }) {
  const { t } = useBuilder();
  const { scope } = useStep();
  if (node.type !== 'email.send' && node.type !== 'slack.message') return null;
  const s = node.settings ?? {};
  const R = (v: unknown) => {
    const r = evaluate(String(v ?? ''), scope);
    return r.error ? String(v ?? '') : r.value == null ? '' : typeof r.value === 'object' ? JSON.stringify(r.value) : String(r.value);
  };
  const label = (name: string) => {
    const f = manifest.settings.find((x) => x.name === name);
    return f ? fieldLabel(t, manifest.type, name, f.props.label) : name;
  };
  if (node.type === 'email.send') {
    return (
      <div className="kwwb-preview">
        <div className="kwwb-sec-title">
          {t('insp.preview')} <span>{t('insp.previewWith')}</span>
        </div>
        <div className="kwwb-mail">
          <div>
            <span>{label('to')}</span>
            <em>{R(s.to) || '—'}</em>
          </div>
          {s.cc ? (
            <div>
              <span>{label('cc')}</span>
              <em>{R(s.cc)}</em>
            </div>
          ) : null}
          <div>
            <span>{label('subject')}</span>
            <b>{R(s.subject) || '—'}</b>
          </div>
          <p style={{ whiteSpace: 'pre-line' }}>{R(s.body) || '—'}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="kwwb-preview">
      <div className="kwwb-sec-title">
        {t('insp.preview')} <span>{t('insp.previewIn', { channel: String(s.channel || '#channel') })}</span>
      </div>
      <div className="kwwb-slack">
        <span className="kwwb-slack-ava" aria-hidden="true">
          K
        </span>
        <div>
          <b>KraftWizard</b>
          <p style={{ whiteSpace: 'pre-line' }}>{R(s.message) || '—'}</p>
        </div>
      </div>
    </div>
  );
}

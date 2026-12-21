/**
 * The settings fields only workflows have, registered with the forms
 * renderer under `kwwb-` names so they never shadow a form's own
 * types: templates with autocomplete, condition rows, cron schedules, host
 * connections and options from host data sources. They read the step they
 * belong to from the inspector's context.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { registerFieldType, type FieldComponentProps, type FieldDefinition } from '@kraftwizard/forms-core';
import { FieldWrapper, registerAllComponents } from '@kraftwizard/forms-components';
import { OPERATORS, nextRuns, parseCron, type Condition, type SettingsField, type StepManifest } from '@kraftwizard/workflow-core';
import { describeSchedule } from '../cron-text';
import { fieldLabel, intlLocale, type Translate } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, useUi } from '../context';
import { Later, later } from '../lazy';
import type { Connection, ConnectionsAdapter, HostContext } from '../types';
import { TemplateInput } from './TemplateInput';
import { useCache, useShared, useStep, type AsyncCache } from './state';

/* --------------------------------- template --------------------------------- */

function TemplateField({ field, value, onChange, onBlur, error, disabled, readOnly }: FieldComponentProps) {
  const p = (field.props ?? {}) as Record<string, unknown>;
  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
      {(a11y) => (
        <TemplateInput
          value={typeof value === 'string' ? value : value == null ? '' : String(value)}
          onChange={onChange}
          onBlur={onBlur}
          multiline={!!p.kwMultiline}
          rows={typeof p.rows === 'number' ? p.rows : undefined}
          mono={!!p.kwCode}
          code={!!p.kwCode}
          plain={!!p.kwPlain}
          placeholder={p.placeholder as string | undefined}
          disabled={disabled || readOnly}
          inputProps={a11y.inputProps}
          className={`kwf-input${p.kwMultiline ? ' kwf-textarea' : ''}${error ? ' kwf-input-error' : ''}`}
          preview={!p.kwPlain}
        />
      )}
    </FieldWrapper>
  );
}

/* -------------------------------- conditions -------------------------------- */

export const blank = (): Condition => ({ left: '', op: 'eq', right: '' });

function ConditionsField({ field, value, onChange, onBlur, error, disabled, readOnly }: FieldComponentProps) {
  const { t } = useBuilder();
  const { node } = useStep();
  const rows: Condition[] = Array.isArray(value) && value.length ? (value as Condition[]) : [blank()];
  const join = node.settings?.logic === 'any' ? t('cond.or') : t('cond.and');
  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} asGroup>
      {(a11y) => (
        <ConditionRows
          rows={rows}
          set={onChange}
          onBlur={onBlur}
          join={join}
          off={disabled || readOnly}
          role="group"
          aria-labelledby={a11y.labelId}
          aria-describedby={a11y.inputProps['aria-describedby']}
          id={a11y.inputId}
        />
      )}
    </FieldWrapper>
  );
}

/**
 * Condition rows — a value, an operator and what it's compared with — and
 * Add condition: a Filter's or an If's conditions, or one Switch case's
 *, whose labels then start with `prefix`.
 */
export function ConditionRows({
  rows,
  set,
  onBlur,
  join,
  off,
  prefix,
  ...group
}: { rows: Condition[]; set: (next: Condition[]) => void; onBlur?: () => void; join: string; off?: boolean; prefix?: string } & React.HTMLAttributes<HTMLDivElement>) {
  const { t } = useBuilder();
  const box = useRef<HTMLDivElement>(null);
  const focusNext = useRef<{ i: number; part: 'left' | 'op' } | null>(null);
  const named = (s: string) => (prefix ? `${prefix}: ${s}` : s);

  useEffect(() => {
    const f = focusNext.current;
    if (!f || !box.current) return;
    focusNext.current = null;
    box.current.querySelectorAll<HTMLElement>(`[data-c="${f.part}"]`)[f.i]?.focus();
  });

  const patch = (i: number, p: Partial<Condition>) => set(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const opLabel = (id: string, label: string) => t(`op.${id}`, null, label);

  return (
    <div className="kwwb-conds" ref={box} {...group}>
      {rows.map((r, i) => {
        const op = OPERATORS.find((o) => o.id === r.op) ?? OPERATORS[0];
        return (
          <ConditionRow key={i} index={i} join={i ? join : null}>
            <TemplateInput
              value={r.left ?? ''}
              onChange={(v) => patch(i, { left: v })}
              onBlur={onBlur}
              mono
              placeholder="{{score.value}}"
              ariaLabel={named(t('cond.value', { i: i + 1 }))}
              className="kwf-input kwwb-cond-input"
              inputProps={{ 'data-c': 'left' }}
              disabled={off}
            />
            <select
              className="kwf-input kwwb-cond-input"
              data-c="op"
              aria-label={named(t('cond.op', { i: i + 1 }))}
              value={op.id}
              disabled={off}
              onChange={(e) => {
                focusNext.current = { i, part: 'op' };
                const nop = OPERATORS.find((o) => o.id === e.target.value);
                patch(i, { op: e.target.value as Condition['op'], ...(nop?.unary ? { right: '' } : {}) });
              }}
              onBlur={onBlur}
            >
              {OPERATORS.map((o) => (
                <option key={o.id} value={o.id}>
                  {opLabel(o.id, o.label)}
                </option>
              ))}
            </select>
            {op.unary ? null : (
              <TemplateInput
                value={r.right ?? ''}
                onChange={(v) => patch(i, { right: v })}
                onBlur={onBlur}
                mono
                placeholder="70"
                ariaLabel={named(t('cond.cmp', { i: i + 1 }))}
                className="kwf-input kwwb-cond-input"
                disabled={off}
              />
            )}
            <button
              type="button"
              className="kwwb-cond-del"
              aria-label={named(t('cond.remove', { i: i + 1 }))}
              disabled={off}
              onClick={() => {
                const next = rows.filter((_, k) => k !== i);
                focusNext.current = { i: Math.max(0, Math.min(i, next.length - 1)), part: 'left' };
                set(next.length ? next : [blank()]);
              }}
            >
              <Icon name="x" className="kw-i-sm" />
            </button>
          </ConditionRow>
        );
      })}
      {off ? null : (
        <button
          type="button"
          className="kwwb-cond-add"
          aria-label={prefix ? named(t('cond.add')) : undefined}
          onClick={() => {
            focusNext.current = { i: rows.length, part: 'left' };
            set([...rows, blank()]);
          }}
        >
          <Icon name="plus" className="kw-i-sm" />
          {t('cond.add')}
        </button>
      )}
    </div>
  );
}

function ConditionRow({ index, join, children }: { index: number; join: string | null; children: React.ReactNode }) {
  return (
    <>
      {join ? (
        <div className="kwwb-cond-join" aria-hidden="true">
          {join}
        </div>
      ) : null}
      <div className="kwwb-cond" data-i={index}>
        {children}
      </div>
    </>
  );
}

/* ----------------------------------- cron ----------------------------------- */

function CronField({ field, value, onChange, onBlur, error, disabled, readOnly }: FieldComponentProps) {
  const { t } = useBuilder();
  const { node } = useStep();
  const wfZone = useEditor((s) => s.definition.settings?.timezone);
  const expr = typeof value === 'string' ? value : '';
  const tz = String(node.settings?.timezone || wfZone || 'UTC');
  const out = useMemo(() => {
    const p = parseCron(expr);
    if (!p.ok) return { error: expr.trim() ? p.error : t('cron.bad') };
    let fmt: Intl.DateTimeFormat;
    try {
      fmt = new Intl.DateTimeFormat(intlLocale(t.locale), { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
    } catch {
      fmt = new Intl.DateTimeFormat(intlLocale(t.locale), { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
    }
    return { summary: describeSchedule(expr, t), next: nextRuns(expr, tz).map((d) => fmt.format(d)) };
  }, [expr, tz, t]);
  const p = (field.props ?? {}) as Record<string, unknown>;
  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
      {(a11y) => (
        <>
          <input
            type="text"
            {...a11y.inputProps}
            className={`kwf-input${error ? ' kwf-input-error' : ''}`}
            style={{ fontFamily: 'var(--kw-font-mono, ui-monospace, monospace)' }}
            value={expr}
            placeholder={p.placeholder as string | undefined}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
          />
          <div className="kwwb-cron" aria-live="polite">
            {out.error ? (
              <p className="kwwb-cron-bad">
                <Icon name="alert-circle" className="kw-i-sm" />
                {out.error}
              </p>
            ) : (
              <>
                <p className="kwwb-cron-sum">
                  <Icon name="clock" className="kw-i-sm" />
                  <b>{out.summary}</b>
                  <span>{tz}</span>
                </p>
                <div className="kwwb-cron-next">
                  <span>{t('cron.next')}</span>
                  <ol>
                    {out.next!.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ol>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </FieldWrapper>
  );
}

/* -------------------------------- connection -------------------------------- */

function ConnectionField({ field, value, onChange, onBlur, error, disabled, readOnly }: FieldComponentProps) {
  const { t, props, actions, ui } = useBuilder();
  const { node } = useStep();
  const { connections: cache } = useShared();
  useCache(cache);
  const adapter = props.connections;
  const type = String((field.props as Record<string, unknown>)?.kwConnection ?? 'http');
  const entry = cache.get(type);
  const list = entry?.value ?? [];
  const id = typeof value === 'string' ? value : '';
  const cur = list.find((c) => c.id === id);
  const off = disabled || readOnly;
  const [test, setTest] = useState<{ state: 'testing' | 'ok' | 'bad'; message: string } | null>(null);
  const pending = useUi((s) => s.pendingConnection?.stepId === node.id && s.pendingConnection.field === String(field.name));

  useEffect(() => {
    if (adapter) cache.load(type, () => adapter.list(type, props.context), (e) => actions.report(`connections:${type}`, e));
  }, [adapter, cache, type, actions, entry, props]);

  const ownFlow = !!(props.onRequestConnection || adapter?.request);
  const canRequest = ownFlow || !!adapter?.create;
  // The host's own flow (LIB-08), then the list again from the host, so it shows what the host now has.
  const request = async (reconnect?: string) => {
    if (!adapter || !canRequest) return;
    actions.emit('connection:request', { type, reconnect: reconnect ?? null });
    // Without one, the editor's own dialog, drawn from the auth schemes (CON-03).
    if (!ownFlow) return ui.set({ overlay: { kind: 'connection', type, stepId: node.id, field: String(field.name), ...(reconnect ? { reconnect } : {}) } });
    try {
      const context = props.context;
      const asking = { stepId: node.id, field: String(field.name), ...(reconnect ? { reconnect } : {}), ...(context ? { context } : {}) };
      const conn = props.onRequestConnection ? await props.onRequestConnection({ type, ...asking }) : await adapter.request!(type, asking);
      // A sign-in that left the page: the field waits for the handle's connectionReady.
      if (conn === 'pending') return ui.set({ pendingConnection: { stepId: node.id, field: String(field.name) } });
      refreshConnections(cache, adapter, type, conn ?? null, context, actions.report);
      if (!conn) return;
      onChange(conn.id);
      actions.toast(t('connf.created', { name: conn.label }), { tone: 'success' });
    } catch (e) {
      actions.report('connections:request', e);
    }
  };

  const runTest = async (conn: Connection) => {
    if (!adapter?.test) return;
    setTest({ state: 'testing', message: t('connf.testing') });
    try {
      const r = await adapter.test(conn, props.context);
      setTest({ state: r?.ok ? 'ok' : 'bad', message: r?.message || (r?.ok ? t('connf.ok', null, 'Connection works') : t('connf.failed', null, 'Connection failed')) });
    } catch (e) {
      setTest({ state: 'bad', message: e instanceof Error ? e.message : String(e) });
    }
  };

  const placeholder = entry?.status === 'loading' || !entry ? t('connf.loading') : list.length ? t('connf.choose') : t('connf.none');
  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
      {(a11y) => (
        <>
          <div className="kwwb-connf-row">
            <select
              {...a11y.inputProps}
              className={`kwf-input${error ? ' kwf-input-error' : ''}`}
              value={id}
              onChange={(e) => {
                setTest(null);
                onChange(e.target.value);
              }}
              onBlur={onBlur}
            >
              <option value="">{placeholder}</option>
              {list.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                  {c.via ? ` (${t('connf.via', { via: c.via })})` : ''}
                  {c.status === 'needs_reauth' ? ' ⚠' : ''}
                </option>
              ))}
              {id && !cur && entry?.status !== 'loading' ? <option value={id}>{id}</option> : null}
            </select>
            {!off && canRequest ? (
              <button type="button" className="kw-btn kw-btn-sm" onClick={() => void request()}>
                <Icon name="plus" className="kw-i-sm" />
                {t('connf.new')}
              </button>
            ) : null}
          </div>
          {entry?.status === 'error' ? (
            <p className="kwwb-src is-error" role="status">
              <Icon name="alert-circle" className="kw-i-sm" />
              {t('connf.loadError', null, 'Couldn’t load connections.')}{' '}
              <button type="button" className="kwwb-linkbtn" onClick={() => cache.forget(type)}>
                {t('src.retry')}
              </button>
            </p>
          ) : null}
          {pending ? (
            <p className="kwwb-src" role="status">
              <Icon name="clock" className="kw-i-sm" />
              {t('connf.pending')}{' '}
              <button type="button" className="kwwb-linkbtn" onClick={() => ui.set({ pendingConnection: null })}>
                {t('shared.cancel')}
              </button>
            </p>
          ) : null}
          {cur?.status === 'needs_reauth' ? (
            <p className="kwwb-conn-warn" role="status">
              <Icon name="alert" className="kw-i-sm" />
              {t('connf.reauth')}
              {!off && canRequest ? (
                <>
                  {' '}
                  <button type="button" className="kwwb-linkbtn" onClick={() => void request(cur.id)}>
                    {t('connf.reconnect')}
                  </button>
                </>
              ) : null}
            </p>
          ) : null}
          {cur && adapter?.test && !off ? (
            <p className="kwwb-conn-test">
              <button type="button" className="kwwb-linkbtn" onClick={() => void runTest(cur)}>
                <Icon name="activity" className="kw-i-sm" />
                {t('connf.test')}
              </button>
              <span role="status" className={test && test.state !== 'testing' ? `is-${test.state}` : undefined}>
                {test?.message ?? ''}
              </span>
            </p>
          ) : null}
        </>
      )}
    </FieldWrapper>
  );
}

/** Loads a connection type's list again from the host, with a connection just made in it even before the host lists it. */
export function refreshConnections(
  cache: AsyncCache<Connection[]>,
  adapter: ConnectionsAdapter,
  type: string,
  conn: Connection | null,
  context: HostContext | undefined,
  report: (area: string, e: unknown) => void
): void {
  cache.forget(type);
  cache.load(
    type,
    async () => {
      const fresh = await adapter.list(type, context);
      return conn && !fresh.some((c) => c.id === conn.id) ? [...fresh, conn] : fresh;
    },
    (e) => report(`connections:${type}`, e)
  );
}

/* ------------------------------ host data source ------------------------------ */

type Opt = { label: string; value: string };
const asOptions = (list: unknown): Opt[] =>
  (Array.isArray(list) ? list : []).map((x) => (typeof x === 'string' ? { label: x, value: x } : { label: String((x as Opt).label ?? (x as Opt).value), value: String((x as Opt).value) }));

/** Time zones the browser knows, for the Schedule trigger when the host gives no list. */
function zones(): Opt[] {
  const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
  const list = typeof fn === 'function' ? fn('timeZone') : ['UTC', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'Asia/Kolkata'];
  return asOptions(list.includes('UTC') ? list : ['UTC', ...list]);
}

function SourceField({ field, value, onChange, onBlur, error, disabled, readOnly }: FieldComponentProps) {
  const { t, props, actions, store, registry } = useBuilder();
  const { node } = useStep();
  const { sources: cache } = useShared();
  useCache(cache);
  const fp = (field.props ?? {}) as Record<string, unknown>;
  const source = String(fp.kwSource);
  const loader = props.dataSources?.[source];
  const connection = typeof node.settings?.connection === 'string' ? node.settings.connection : '';
  // The workflow's own steps, for the webhook step that answers the caller (RUN-24).
  const nodes = useEditor((s) => s.definition.nodes);
  const steps = useMemo(() => (source === 'steps' ? nodes.filter((n) => n.id !== node.id).map((n) => ({ value: n.id, label: n.name ? `${n.name} (${n.id})` : n.id })) : []), [source, nodes, node.id]);
  const key = `${source}|${connection}`;
  const entry = loader ? cache.get(key) : undefined;
  const settings = useRef(node.settings);
  settings.current = node.settings;

  useEffect(() => {
    if (!loader) return;
    cache.load(
      key,
      async () => asOptions(await loader({ connection: connection || undefined, settings: { ...settings.current }, stepType: node.type, context: props.context })),
      (e) => actions.report(`dataSource:${source}`, e)
    );
  }, [loader, cache, key, connection, node.type, source, actions, entry, props]);

  // The app events the host registered, when it gives no list of its own (CAT-05).
  const events = () => registry.events().map((e) => ({ value: e.type, label: e.label || e.type }));
  let options: Opt[] = loader ? (entry?.value ?? []) : source === 'timezones' ? zones() : source === 'steps' ? steps : source === 'events' ? events() : asOptions(fp.options);
  const cur = value == null ? '' : String(value);
  // The saved value stays even when the source no longer lists it.
  if (cur && !options.some((o) => o.value === cur)) options = [...options, { value: cur, label: String(node.settings?.[`${field.name}Label`] ?? cur) }];
  const status = !loader ? 'ready' : !entry || entry.status === 'loading' ? 'loading' : entry.status === 'error' ? 'error' : entry.value?.length ? 'ready' : 'empty';

  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
      {(a11y) => (
        <>
          <select
            {...a11y.inputProps}
            className={`kwf-input${error ? ' kwf-input-error' : ''}`}
            value={cur}
            aria-busy={status === 'loading' || undefined}
            onChange={(e) => {
              const v = e.target.value;
              onChange(v);
              // The label with the value, so the step still reads right when the source is down (LIB-07). Same undo step.
              if (loader) {
                const label = options.find((o) => o.value === v)?.label;
                const key = `${String(field.name)}Label`;
                const next: Record<string, unknown> = { ...store.getState().definition.nodes.find((n) => n.id === node.id)?.settings, [String(field.name)]: v };
                if (v && label && label !== v) next[key] = label;
                else delete next[key];
                actions.updateSettings(node.id, next, String(field.name));
              }
            }}
            onBlur={onBlur}
          >
            <option value="">{(fp.placeholder as string) ?? ''}</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {status !== 'ready' ? (
            <p className={`kwwb-src is-${status}`} role="status">
              <Icon name={status === 'loading' ? 'loader' : status === 'error' ? 'alert-circle' : 'info'} className={`kw-i-sm${status === 'loading' ? ' kw-spin' : ''}`} />
              {status === 'loading' ? t('src.loading') : status === 'empty' ? t('src.empty') : t('src.error')}
              {status === 'error' ? (
                <>
                  {' '}
                  <button type="button" className="kwwb-linkbtn" onClick={() => cache.forget(key)}>
                    {t('src.retry')}
                  </button>
                </>
              ) : null}
            </p>
          ) : null}
        </>
      )}
    </FieldWrapper>
  );
}

/* --------------------------------- registry --------------------------------- */

// Only Request approval has one, so its designer loads when one is opened (G-37: room up front).
const DecisionFormLazy = later(() => import('./DecisionFormField').then((m) => m.DecisionFormField));
const DecisionForm = (p: FieldComponentProps) => (
  <Later>
    <DecisionFormLazy {...p} />
  </Later>
);
// Only a Switch that matches by conditions has one (FLW-02).
const CasesLazy = later(() => import('./CasesField').then((m) => m.CasesField));
const Cases = (p: FieldComponentProps) => (
  <Later>
    <CasesLazy {...p} />
  </Later>
);

let registered = false;

/** Registers the standard form fields and the workflow ones, once. */
export function registerInspectorFields(): void {
  if (registered) return;
  registered = true;
  registerAllComponents();
  // No `category`: these are for step settings and stay out of form designers' palettes as far as they can.
  registerFieldType({ type: 'kwwb-template', component: TemplateField, label: 'Workflow template', defaultValue: '', palette: false });
  registerFieldType({ type: 'kwwb-conditions', component: ConditionsField, label: 'Workflow conditions', defaultValue: () => [], palette: false });
  registerFieldType({ type: 'kwwb-cron', component: CronField, label: 'Workflow schedule', defaultValue: '', palette: false });
  registerFieldType({ type: 'kwwb-connection', component: ConnectionField, label: 'Workflow connection', defaultValue: '', palette: false });
  registerFieldType({ type: 'kwwb-source', component: SourceField, label: 'Workflow options', defaultValue: '', palette: false });
  registerFieldType({ type: 'kwwb-decision-form', component: DecisionForm, label: 'Approval decision form', defaultValue: null, isInput: true, palette: false });
  registerFieldType({ type: 'kwwb-cases', component: Cases, label: 'Switch cases', defaultValue: () => [], palette: false });
}

/**
 * Settings shown only in one mode: `[setting, value, shown]` — shown while
 * the setting has the value, or hidden while it has it. Switch matches a
 * value against its cases, or picks the first case whose conditions match
 *.
 */
const SHOWN_WHEN: Record<string, Record<string, [string, string, boolean]>> = {
  'logic.switch': { value: ['mode', 'conditions', false], cases: ['mode', 'conditions', false], rules: ['mode', 'conditions', true] },
};

/** Whether a setting takes `{{ }}` templates, as the runtime decides it. */
export const takesTemplates = (f: SettingsField) => f.template ?? ['text', 'textarea', 'code', 'number'].includes(f.type);

export interface FieldOptions {
  locked: boolean;
  locale: string;
  t: Translate;
  hasConnections: boolean;
  /** The step's settings when the form opened, so a saved select value its options lack still shows. */
  settings: Record<string, unknown>;
}

/** A step's settings as form fields: workflow types mapped to the `kwwb-` fields. */
export function formFields(manifest: StepManifest | undefined, o: FieldOptions): FieldDefinition[] {
  const out: FieldDefinition[] = [];
  for (const f of manifest?.settings ?? []) {
    if (f.type === 'connection' && !o.hasConnections) continue;
    const template = takesTemplates(f);
    let type = f.type;
    if (f.type === 'conditions') type = 'kwwb-conditions';
    else if (f.type === 'cases') type = 'kwwb-cases';
    else if (f.type === 'decisionForm') type = 'kwwb-decision-form';
    else if (f.type === 'cron') type = 'kwwb-cron';
    else if (f.type === 'connection') type = 'kwwb-connection';
    else if (f.source) type = 'kwwb-source';
    // A code setting is one too when it takes no templates, such as Run code's function, so it's coloured as code (G-38).
    else if (f.type === 'code' || ((f.type === 'text' || f.type === 'textarea') && template)) type = 'kwwb-template';
    // A step's own label first: a field name can mean different things in different steps.
    const label = fieldLabel(o.t, manifest!.type, f.name, f.props.label ?? f.name);
    const key = `field.${manifest!.type}.${f.name}`;
    const props: Record<string, unknown> = { ...f.props, label, disabled: o.locked || undefined };
    // The manifest's help, or the editor's for a built-in step that has none (LIB-09).
    const help = o.t(`${key}.help`, null, typeof f.props.helperText === 'string' ? f.props.helperText : '');
    if (help) props.helperText = help;
    const options = f.props.options?.map((x) => (typeof x === 'string' ? { label: x, value: x } : x)).map((x) => ({ ...x, label: o.t(`${key}.opt.${x.value}`, null, String(x.label)) }));
    if (options) props.options = options;
    if (f.source) props.kwSource = f.source;
    if (f.connection) props.kwConnection = f.connection;
    if (f.type === 'textarea' || f.type === 'code') props.kwMultiline = true;
    if (f.type === 'code') (props.kwCode = true), (props.kwPlain = !template);
    if (type === 'select' && options) {
      const cur = o.settings[f.name];
      const opts = options;
      props.options = cur !== undefined && cur !== '' && !opts.some((x) => String(x.value) === String(cur)) ? [...opts, { label: String(cur), value: String(cur) }] : opts;
    }
    const def: FieldDefinition = { id: f.id, name: f.name, type, props };
    if (f.defaultValue !== undefined) def.defaultValue = f.defaultValue;
    const shown = SHOWN_WHEN[manifest!.type]?.[f.name];
    if (shown) def.conditions = [{ when: { field: shown[0], operator: 'equals', value: shown[1] }, then: { action: shown[2] ? 'show' : 'hide' } }];
    out.push(def);
  }
  return out;
}

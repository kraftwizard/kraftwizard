/**
 * The editor's own New connection dialog, for a host with no
 * connection flow of its own: the auth schemes the connection type accepts
 * (`BUILT_IN_CONNECTIONS`, or every scheme for a type it doesn't list), and
 * the chosen scheme's fields (`AUTH_SCHEMES`), drawn by the form renderer.
 * The values go to the host's `connections.create`; the step stores only
 * the connection's ID.
 */
import { useId, useMemo, useRef, useState } from 'react';
import { KraftFormProvider, FormRenderer, type FieldDefinition, type FormHandle, type FormSchema } from '@kraftwizard/forms-core';
import { AUTH_SCHEMES, BUILT_IN_CONNECTIONS, type AuthSchemeId } from '@kraftwizard/workflow-core';
import { errorText, loadConnectionStrings } from '../../i18n';
import { useStrings } from '../../i18n/useStrings';
import { useBuilder } from '../context';
import { refreshConnections, registerInspectorFields } from '../inspector/fields';
import { connectionsOf } from '../inspector/state';
import { Pop } from './Pop';

registerInspectorFields();

export function ConnectionDialog({ type, stepId, field, reconnect }: { type: string; stepId: string; field: string; reconnect?: string }) {
  const { t, ui, props, actions, store } = useBuilder();
  const id = useId();
  const ref = useRef<FormHandle>(null);
  const kind = BUILT_IN_CONNECTIONS.find((c) => c.type === type);
  // In the order the connection type lists them: its preferred first.
  const schemes = kind ? AUTH_SCHEMES.filter((s) => kind.auth.includes(s.id)).sort((a, b) => kind.auth.indexOf(a.id) - kind.auth.indexOf(b.id)) : AUTH_SCHEMES;
  const [scheme, setScheme] = useState<AuthSchemeId>(schemes[0].id);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const ready = useStrings(loadConnectionStrings, t.locale, (e) => actions.report('chunk', e, 'connections'));
  const chosen = schemes.find((s) => s.id === scheme) ?? schemes[0];
  const kindLabel = t(`connd.type.${type}`, null, kind?.label ?? type);

  // The scheme's fields, in the editor's language: `auth.<field>`, and `auth.<field>.opt.<value>` for a choice.
  const schema = useMemo<FormSchema>(() => {
    const own: FieldDefinition[] = chosen.fields.map((f) => ({
      id: f.id,
      name: f.name,
      type: f.type,
      ...(f.defaultValue !== undefined ? { defaultValue: f.defaultValue } : {}),
      props: {
        ...f.props,
        label: t(`auth.${f.name}`, null, f.props.label),
        ...(f.props.helperText ? { helperText: t(`auth.${f.name}.help`, null, f.props.helperText) } : {}),
        ...(f.props.options ? { options: f.props.options.map((o) => (typeof o === 'string' ? { label: o, value: o } : { ...o, label: t(`auth.${f.name}.opt.${o.value}`, null, o.label) })) } : {}),
      },
    }));
    return { id: `kwwb-conn-${chosen.id}`, version: '1', fields: [{ id: 'conn-label', name: 'label', type: 'text', props: { label: t('connd.name'), required: true } }, ...own] };
    // `ready`: the dialog's strings load with it, and the labels are worked out again once they're here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, t, ready]);

  const create = async (values: Record<string, unknown>) => {
    const adapter = props.connections;
    if (!adapter?.create || busy) return;
    const { label, ...rest } = values;
    setBusy(true);
    setFailed(null);
    try {
      const conn = await adapter.create(
        { type, auth: chosen.id, label: String(label ?? '').trim(), values: Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v == null ? '' : String(v)])), ...(reconnect ? { reconnect } : {}) },
        props.context
      );
      refreshConnections(connectionsOf(store), adapter, type, conn ?? null, props.context, actions.report);
      if (conn) {
        // Only the ID goes into the step (TEN-05).
        const settings = store.getState().definition.nodes.find((n) => n.id === stepId)?.settings ?? {};
        actions.updateSettings(stepId, { ...settings, [field]: conn.id }, field);
        actions.toast(t('connf.created', { name: conn.label }), { tone: 'success' });
      }
      ui.set({ overlay: null });
    } catch (e) {
      actions.report('connections:create', e);
      setFailed(errorText(t, { code: String((e as { code?: unknown } | null)?.code ?? ''), message: e instanceof Error ? e.message : String(e) }).text);
      setBusy(false);
    }
  };

  // Its strings load with it; it opens once they have.
  if (!ready) return null;
  return (
    <Pop title={reconnect ? t('connd.reconnect') : t('connd.title')} icon="link" place="center" width={400}>
      <div className="kwwb-pop-body">
        <p id={`${id}-sub`}>{t('connd.sub', { type: kindLabel })}</p>
        {schemes.length > 1 ? (
          <label className="kw-label" style={{ display: 'grid', gap: 4 }}>
            {t('connd.scheme')}
            <select className="kw-input" value={chosen.id} onChange={(e) => setScheme(e.target.value as AuthSchemeId)} disabled={busy}>
              {schemes.map((s) => (
                <option key={s.id} value={s.id}>
                  {t(`auth.scheme.${s.id}`, null, s.label)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="kwwb-form" aria-describedby={`${id}-sub`}>
          {/* Keyed by scheme: another scheme starts with its own fields. */}
          <KraftFormProvider key={chosen.id} schema={schema} formRef={ref} idPrefix={`kwwb-conn${id.replace(/:/g, '')}-`} locale={t.locale} rootClassName="kwwb-form-root" handlers={{ onSubmit: create }}>
            <FormRenderer asForm={false} className="kwf-form" />
          </KraftFormProvider>
        </div>
        {chosen.kind === 'oauth2' ? <p className="kwwb-desc">{t('connd.oauth')}</p> : null}
        {failed ? (
          <p className="kwwb-json-msg is-bad" role="alert">
            {t('connd.failed', { msg: failed })}
          </p>
        ) : null}
        <div className="kwwb-pop-actions">
          <button type="button" className="kw-btn kw-btn-sm" onClick={() => ui.set({ overlay: null })} disabled={busy}>
            {t('shared.cancel')}
          </button>
          <button type="button" className="kw-btn kw-btn-primary kw-btn-sm" onClick={() => void ref.current?.submit()} disabled={busy} aria-busy={busy || undefined}>
            {t('connd.create')}
          </button>
        </div>
      </div>
    </Pop>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, useUi } from '../context';
import type { VersionInfo } from '../types';
import { versionDefinition } from '../useShown';
import { relTime, utc } from '../run/format';
import { PanelHead } from './PanelHead';
import { addMessages } from '../../i18n';
import { versionsMessages } from './Versions.messages';

addMessages(versionsMessages);

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; list: VersionInfo[] };

/** Published versions from the host: view, restore, make active, roll back, deactivate. */
export function Versions() {
  const { t, ui, store, props, permissions, registry, actions } = useBuilder();
  const nonce = useUi((s) => s.versionsNonce);
  const viewing = useUi((s) => s.viewing);
  const dirty = useEditor((s) => s.dirty);
  const draft = useEditor((s) => s.definition);
  const [state, setState] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState<number | null>(null);
  const [failed, setFailed] = useState<{ version: number; message: string } | null>(null);
  const locale = props.locale ?? 'en';
  const canEdit = permissions.edit && !props.readOnly;

  const hostRef = useRef(props.versions);
  hostRef.current = props.versions;

  const load = useCallback(
    (alive: () => boolean) => {
      const host = hostRef.current;
      if (!host) return;
      setState({ status: 'loading' });
      Promise.resolve()
        .then(() => host(props.context))
        .then(
          (list) => alive() && setState({ status: 'ready', list: Array.isArray(list) ? [...list].sort((a, b) => b.version - a.version) : [] }),
          (e) => {
            actions.report('versions', e);
            if (alive()) setState({ status: 'error' });
          }
        );
    },
    [actions, props]
  );

  // Loads on open, and again whenever the host or an action asks (versionsNonce).
  useEffect(() => {
    let on = true;
    load(() => on);
    return () => {
      on = false;
    };
  }, [load, nonce]);

  const reload = () => ui.set((s) => ({ versionsNonce: s.versionsNonce + 1 }));
  const envLabel = props.environments?.find((e) => e.id === props.environment)?.label;

  const view = (v: VersionInfo) => {
    store.select([]);
    ui.set({ viewing: v, inspectorOpen: false });
    requestAnimationFrame(() => actions.fit());
  };

  const restore = (v: VersionInfo) => {
    if (!canEdit || ui.get().run.running) return;
    const cur = store.getState().definition;
    const next: WorkflowDefinition = {
      ...versionDefinition(v, registry),
      id: cur.id,
      ...(cur.version !== undefined ? { version: cur.version } : {}),
      ...(cur.meta !== undefined ? { meta: cur.meta } : {}),
    };
    ui.set({ viewing: null });
    store.apply(next, { select: [] });
    actions.call('onRestoreVersion', props.onRestoreVersion, v);
    requestAnimationFrame(() => actions.fit());
    actions.toast(t('ver.restored', { v: v.version }), { action: { label: t('tb.undo'), run: () => store.undo() } });
    actions.announce(t('ver.restored', { v: v.version }));
  };

  const act = async (v: VersionInfo, fn: ((v: VersionInfo) => Promise<void> | void) | undefined, area: string, done: string) => {
    if (!fn) return;
    setBusy(v.version);
    setFailed(null);
    try {
      await fn(v);
      actions.toast(t(done, { v: v.version }), { tone: 'success' });
      actions.announce(t(done, { v: v.version }));
      reload();
    } catch (e) {
      actions.report(area, e);
      const message = t('ver.failed', { v: v.version, msg: e instanceof Error ? e.message : String(e ?? '') }, 'Couldn’t change v{v}: {msg}');
      setFailed({ version: v.version, message });
      actions.toast(message, { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  let body: React.ReactNode;
  if (state.status === 'loading') {
    body = (
      <div className="kwwb-lib-empty" role="status">
        <Icon name="loader" className="kw-i-sm kw-spin" /> {t('ver.loading')}
      </div>
    );
  } else if (state.status === 'error') {
    body = (
      <div className="kwwb-lib-empty" role="alert">
        {t('ver.error')}{' '}
        <button type="button" className="kwwb-linkbtn" onClick={reload}>
          {t('ver.retry')}
        </button>
      </div>
    );
  } else if (!state.list.length) {
    body = <div className="kwwb-lib-empty">{t('ver.empty')}</div>;
  } else {
    const activeV = state.list.find((v) => v.active)?.version;
    body = (
      <>
        {activeV == null ? (
          <p className="kwwb-ver-none" role="status">
            <Icon name="info" className="kw-i-sm" />
            {t('ver.noneActive')}
          </p>
        ) : null}
        {state.list.map((v) => {
          const older = activeV != null && v.version < activeV;
          const isViewing = viewing?.version === v.version;
          const label = `v${v.version}`;
          return (
            <div key={v.version} className={`kwwb-ver${isViewing ? ' is-viewing' : ''}`} role="group" aria-label={label} aria-busy={busy === v.version || undefined}>
              <div className="kwwb-ver-top">
                <b>{label}</b>
                <span className="kw-badge kw-flow">{t('ver.published')}</span>
                {v.active ? <span className="kw-badge kw-success kw-dot">{t('ver.active')}</span> : null}
              </div>
              <small>
                {v.by ?? '—'}
                {v.at ? (
                  <>
                    {' · '}
                    <time dateTime={v.at} title={utc(v.at)}>
                      {relTime(v.at, locale)}
                    </time>
                  </>
                ) : null}
              </small>
              {v.note ? <p>{v.note}</p> : null}
              <div className="kwwb-ver-acts">
                <button type="button" className="kw-btn kw-btn-sm" aria-pressed={isViewing} onClick={() => (isViewing ? ui.set({ viewing: null }) : view(v))} aria-label={`${t('ver.view')} ${label}`}>
                  <Icon name="eye" className="kw-i-sm" />
                  {t('ver.view')}
                </button>
                <button type="button" className="kw-btn kw-btn-sm" onClick={() => ui.set({ overlay: { kind: 'diff', from: v, versions: state.list } })} aria-label={`${t('ver.compare', null, 'Compare')}: ${label}`}>
                  <Icon name="split" className="kw-i-sm" />
                  {t('ver.compare', null, 'Compare')}
                </button>
                {canEdit ? (
                  <button type="button" className="kw-btn kw-btn-sm" onClick={() => restore(v)} aria-label={`${t('ver.restore')}: ${label}`}>
                    <Icon name="undo" className="kw-i-sm" />
                    {t('ver.restore')}
                  </button>
                ) : null}
                {!v.active && permissions.publish && props.onActivateVersion ? (
                  <button type="button" className="kw-btn kw-btn-sm" disabled={busy !== null} onClick={() => void act(v, props.onActivateVersion, 'activateVersion', 'ver.activated')} aria-label={`${older ? t('ver.rollback') : t('ver.activate')}: ${label}`}>
                    <Icon name={older ? 'history' : 'check'} className="kw-i-sm" />
                    {older ? t('ver.rollback') : t('ver.activate')}
                  </button>
                ) : null}
                {permissions.publish && props.onPromote
                  ? (props.environments ?? [])
                      .filter((env) => env.id !== props.environment)
                      .map((env) => (
                        <button
                          key={env.id}
                          type="button"
                          className="kw-btn kw-btn-sm"
                          disabled={busy !== null}
                          onClick={() => void act(v, (x) => props.onPromote!(x, env.id), 'promote', 'ver.promoted')}
                          aria-label={`${t('ver.promote', { env: env.label }, 'Promote to {env}')}: ${label}`}
                        >
                          <Icon name="upload" className="kw-i-sm" />
                          {t('ver.promote', { env: env.label }, 'Promote to {env}')}
                        </button>
                      ))
                  : null}
                {v.active && permissions.publish && props.onDeactivateVersion ? (
                  <button type="button" className="kw-btn kw-btn-sm" disabled={busy !== null} onClick={() => void act(v, props.onDeactivateVersion, 'deactivateVersion', 'ver.deactivated')} aria-label={`${t('ver.deactivate')}: ${label}`}>
                    <Icon name="pause" className="kw-i-sm" />
                    {t('ver.deactivate')}
                  </button>
                ) : null}
              </div>
              {failed?.version === v.version ? (
                <p role="alert" style={{ color: 'var(--kw-danger)' }}>
                  {failed.message}
                </p>
              ) : null}
            </div>
          );
        })}
      </>
    );
  }

  return (
    <>
      <PanelHead title={t('ver.title')}>
        <p className="kwwb-panel-sub">{t('ver.sub')}</p>
        {envLabel ? (
          <p className="kwwb-panel-sub" data-role="environment">
            <span className="kw-badge kw-flow">{t('ver.env', { env: envLabel }, 'Environment: {env}')}</span>
          </p>
        ) : null}
      </PanelHead>
      <div className="kwwb-panel-body kwwb-pad" data-role="versions">
        <div className={`kwwb-ver is-draft${viewing ? '' : ' is-viewing'}`}>
          <div className="kwwb-ver-top">
            <b>{t('ver.current')}</b>
            <span className="kw-badge">{t('ver.draft')}</span>
            {dirty ? <span className="kw-badge kw-warning">{t('ver.unsaved')}</span> : null}
          </div>
          <small>
            {typeof draft.version === 'number' ? `v${draft.version} · ` : ''}
            {t('tpl.steps', { n: draft.nodes.length })}
          </small>
          {viewing ? (
            <div className="kwwb-ver-acts">
              <button type="button" className="kw-btn kw-btn-sm" onClick={() => ui.set({ viewing: null })}>
                {t('ver.back')}
              </button>
            </div>
          ) : null}
        </div>
        {body}
      </div>
    </>
  );
}

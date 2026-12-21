import { useEffect, useRef, useState } from 'react';
import { migrate, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, useUi } from '../context';
import { colorOf } from '../steps';
import { NODE_H, NODE_W } from '../../editor/operations';
import { PanelHead } from './PanelHead';
import { addMessages } from '../../i18n';
import { templatesMessages } from './Templates.messages';

addMessages(templatesMessages);

const BLANK = '__blank';

/** A small picture of a template's steps, laid out as on the canvas. */
export function TemplateThumb({ def }: { def: WorkflowDefinition }) {
  const { manifestOf } = useBuilder();
  const nodes = def.nodes ?? [];
  if (!nodes.length) return null;
  const xs = nodes.map((n) => n.x ?? 0);
  const ys = nodes.map((n) => n.y ?? 0);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) + NODE_W - minX;
  const h = Math.max(...ys) + NODE_H - minY;
  const s = Math.min(220 / w, 46 / h);
  const ox = (240 - w * s) / 2 - minX * s;
  const oy = (58 - h * s) / 2 - minY * s;
  return (
    <svg viewBox="0 0 240 58" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      {nodes.map((n) => (
        <rect
          key={n.id}
          x={((n.x ?? 0) * s + ox).toFixed(1)}
          y={((n.y ?? 0) * s + oy).toFixed(1)}
          width={(NODE_W * s).toFixed(1)}
          height={Math.max(3, NODE_H * s).toFixed(1)}
          rx={2}
          style={{ fill: `color-mix(in srgb, ${colorOf(manifestOf(n.type))} 60%, transparent)` }}
        />
      ))}
    </svg>
  );
}

/** Start from one of the host's templates. Replacing the canvas is one undo step. */
export function Templates() {
  const { t, props, registry, allowed, readOnly, store, ui, actions, manifestOf } = useBuilder();
  const count = useEditor((s) => s.definition.nodes.length);
  const running = useUi((s) => s.run.running);
  const [asking, setAsking] = useState<string | null>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  // Templates as a list, or from the host's loader when the panel opens (EMB-11), with loading and error states.
  const [loaded, setLoaded] = useState<{ status: 'loading' | 'ready' | 'error'; list: WorkflowDefinition[] }>(() => ({ status: typeof props.templates === 'function' ? 'loading' : 'ready', list: [] }));
  const [tries, setTries] = useState(0);
  const source = props.templates;
  useEffect(() => {
    if (typeof source !== 'function') return;
    let on = true;
    setLoaded({ status: 'loading', list: [] });
    Promise.resolve()
      .then(() => source(props.context))
      .then(
        (l) => on && setLoaded({ status: 'ready', list: Array.isArray(l) ? l : [] }),
        (e) => {
          actions.report('templates', e);
          if (on) setLoaded({ status: 'error', list: [] });
        }
      );
    return () => {
      on = false;
    };
  }, [source, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = typeof source === 'function' ? loaded.list : (source ?? []);

  useEffect(() => {
    if (asking) confirmRef.current?.focus();
  }, [asking]);

  const blocked = (d: WorkflowDefinition) => (allowed ? [...new Set((d.nodes ?? []).filter((n) => !allowed.has(n.type)).map((n) => manifestOf(n.type)?.label ?? n.type))] : []);

  const load = (key: string) => {
    setAsking(null);
    if (readOnly || ui.get().run.running) {
      actions.toast(t('ro.blocked'));
      return;
    }
    const tpl = key === BLANK ? null : list.find((x) => x.id === key);
    if (key !== BLANK && (!tpl || blocked(tpl).length)) return;
    const cur = store.getState().definition;
    const base: WorkflowDefinition = tpl ? migrate(tpl, registry).definition : { id: cur.id, schemaVersion: cur.schemaVersion, name: cur.name, nodes: [], edges: [] };
    const next: WorkflowDefinition = {
      ...base,
      id: cur.id,
      ...(cur.version !== undefined ? { version: cur.version } : {}),
      ...(cur.meta !== undefined ? { meta: cur.meta } : {}),
    };
    store.apply(next, { select: [] });
    const name = tpl ? tpl.name : t('tpl.blank');
    if (ui.get().size !== 'xl') ui.set({ panel: null });
    requestAnimationFrame(() => actions.fit());
    actions.toast(t('tpl.loaded', { name }), {
      action: {
        label: t('tb.undo'),
        run: () => {
          store.undo();
          requestAnimationFrame(() => actions.fit());
        },
      },
    });
    actions.announce(t('tpl.loaded', { name }));
  };

  const pick = (key: string) => (count ? setAsking(key) : load(key));
  const askingName = asking === BLANK ? t('tpl.blank') : list.find((x) => x.id === asking)?.name ?? '';

  const confirm = asking ? (
    <div className="kwwb-pop" role="group" aria-label={t('tpl.replace')} style={{ position: 'static', margin: '0 0 10px', width: 'auto' }}>
      <div className="kwwb-pop-head">
        <Icon name="template" className="kw-i-sm" />
        <b>{t('tpl.replace')}</b>
      </div>
      <div className="kwwb-pop-body">
        <p>{t('tpl.replaceText', { name: askingName, n: count })}</p>
        <div className="kwwb-pop-actions">
          <button type="button" className="kw-btn kw-btn-sm" onClick={() => setAsking(null)}>
            {t('shared.cancel')}
          </button>
          <button type="button" ref={confirmRef} className="kw-btn kw-btn-primary kw-btn-sm" onClick={() => load(asking)}>
            {t('tpl.use')}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <PanelHead title={t('tpl.title')}>
        <p className="kwwb-panel-sub">{t('tpl.sub')}</p>
      </PanelHead>
      <div className="kwwb-panel-body kwwb-pad">
        {confirm}
        {loaded.status === 'loading' && typeof source === 'function' ? (
          <div className="kwwb-lib-empty" role="status">
            <Icon name="loader" className="kw-i-sm kw-spin" /> {t('tpl.loading', null, 'Loading templates…')}
          </div>
        ) : loaded.status === 'error' && typeof source === 'function' ? (
          <div className="kwwb-lib-empty" role="alert">
            {t('tpl.error', null, 'Couldn’t load the templates.')}{' '}
            <button type="button" className="kwwb-linkbtn" onClick={() => setTries((n) => n + 1)}>
              {t('src.retry')}
            </button>
          </div>
        ) : !list.length ? (
          <div className="kwwb-lib-empty">{t('tpl.empty')}</div>
        ) : null}
        {list.map((tp) => {
          const trig = (tp.nodes ?? []).find((n) => registry.get(n.type)?.trigger);
          const tm = trig && manifestOf(trig.type);
          const no = blocked(tp);
          const n = (tp.nodes ?? []).length;
          const reason = no.length ? t('tpl.locked', { types: no.join(', ') }, 'Uses steps that aren’t available here: {types}') : '';
          return (
            <button
              key={tp.id}
              type="button"
              className="kwwb-tpl"
              data-tpl={tp.id}
              aria-disabled={readOnly || running || !!no.length || undefined}
              title={reason || undefined}
              style={no.length ? { opacity: 0.6, cursor: 'not-allowed' } : undefined}
              onClick={() => {
                if (no.length) actions.toast(reason, { tone: 'error' });
                else pick(tp.id);
              }}
            >
              <span className="kwwb-tpl-thumb">
                <TemplateThumb def={tp} />
              </span>
              <span className="kwwb-tpl-meta">
                <span className="kw-badge kw-flow">{t('tpl.steps', { n })}</span>
                {tm ? <span className="kw-badge">{t(`step.${tm.type}`, null, tm.label)}</span> : null}
                {no.length ? (
                  <span className="kw-badge kw-warning">
                    <Icon name="lock" className="kw-i-xs" />
                    {t('tpl.unavailable', null, 'Not available')}
                  </span>
                ) : null}
              </span>
              <b>{tp.name}</b>
              {tp.description ? <p>{tp.description}</p> : null}
              {reason ? <span className="kw-sr-only">{reason}</span> : null}
            </button>
          );
        })}
        <button type="button" className="kwwb-tpl" data-tpl={BLANK} aria-disabled={readOnly || running || undefined} onClick={() => pick(BLANK)}>
          <span className="kwwb-tpl-meta">
            <span className="kw-badge">{t('tpl.blankBadge', null, 'Empty')}</span>
          </span>
          <b>{t('tpl.blank')}</b>
          <p>{t('tpl.blankText')}</p>
        </button>
      </div>
    </>
  );
}

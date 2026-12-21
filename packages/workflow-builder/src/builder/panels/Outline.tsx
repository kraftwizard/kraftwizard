import { descendants, indexGraph, portOf, portsOf, topoOrder } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor } from '../context';
import { colorOf } from '../steps';
import { PanelHead } from './PanelHead';
import { useShownDefinition } from '../useShown';

/** Steps in run order, each with the branch it sits on; select one to jump to it. */
export function Outline() {
  const { t, actions, manifestOf } = useBuilder();
  const d = useShownDefinition();
  const selection = useEditor((s) => s.selection);
  const issues = useEditor((s) => s.issues);

  const index = indexGraph(d);
  const trig = d.nodes.find((n) => manifestOf(n.type)?.trigger);
  const reach = trig ? descendants(d, trig.id, index) : new Set<string>();
  const order = topoOrder(d, index);
  const connected = order.filter((id) => reach.has(id) || id === trig?.id).map((id) => index.byId.get(id)!);
  const loose = d.nodes.filter((n) => !connected.includes(n));

  // The branch a step is directly on: the port of a step with several outputs leading straight to it.
  const branchOf = (id: string) => {
    const inc = index.in.get(id) ?? [];
    if (inc.length !== 1) return null;
    const parent = index.byId.get(inc[0].from);
    const m = parent && manifestOf(parent.type);
    const ports = m ? portsOf(m, parent.settings) : [];
    if (ports.length < 2) return null;
    const p = ports.find((x) => x.id === portOf(inc[0]));
    return p ? { port: p.id, label: t(`port.${parent!.type}.${p.id}`, null, t(`port.${p.id}`, null, p.label ?? p.id)) } : null;
  };

  const row = (n: (typeof d.nodes)[number]) => {
    const m = manifestOf(n.type);
    const br = branchOf(n.id);
    const bad = issues.some((i) => i.nodeId === n.id && i.level === 'error');
    const sel = selection.includes(n.id);
    return (
      <button
        key={n.id}
        type="button"
        className={`kwwb-ol-row${sel ? ' is-sel' : ''}`}
        style={{ ['--c' as string]: colorOf(m) }}
        aria-current={sel}
        onClick={() => actions.select(n.id, { reveal: true })}
      >
        <span className="kwwb-mini-tile" aria-hidden="true">
          <Icon name={m?.icon ?? 'help'} />
        </span>
        <span className="kwwb-ol-text">
          <b>{n.name ?? n.id}</b>
          <small>
            {n.id} · {m ? t(`step.${m.type}`, null, m.label) : n.type}
          </small>
        </span>
        {br ? <span className={`kwwb-ol-branch is-${br.port}`}>{br.label}</span> : null}
        {bad ? <span className="kwwb-ol-dot" title={t('outline.attention')} /> : null}
      </button>
    );
  };

  return (
    <>
      <PanelHead title={t('outline.title')}>
        <p className="kwwb-panel-sub">{t('outline.sub')}</p>
      </PanelHead>
      <div className="kwwb-panel-body">
        {!d.nodes.length ? (
          <div className="kwwb-lib-empty">{t('outline.empty')}</div>
        ) : (
          <>
            <div className="kwwb-ol-title">{t('outline.order')}</div>
            {connected.length ? connected.map(row) : <div className="kwwb-lib-empty">{t('outline.noTrigger')}</div>}
            {loose.length ? (
              <>
                <div className="kwwb-ol-title">{t('outline.loose')}</div>
                {loose.map(row)}
              </>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}

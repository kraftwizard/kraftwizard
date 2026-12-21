import { useMemo, useState } from 'react';
import { ancestors, portOf, portsOf } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor } from '../context';
import { colorOf, GROUP_ORDER } from '../steps';
import { Pop } from './Pop';

/** Search-and-pick a step to add after a step, into a connection, or on its own. */
export function QuickAdd({ from, port, edgeId, branch }: { from?: string; port?: string; edgeId?: string; branch?: boolean }) {
  const { t, registry, allowed, actions, ui } = useBuilder();
  const hasTrigger = useEditor((s) => s.definition.nodes.some((n) => registry.get(n.type)?.trigger));
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const middle = !!(from || edgeId);
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return registry
      .list()
      .filter((m) => (!allowed || allowed.has(m.type)) && !(m.trigger && (middle || hasTrigger)))
      .filter((m) => !ql || `${m.label} ${t(`step.${m.type}`, null, m.label)} ${m.type} ${m.group}`.toLowerCase().includes(ql))
      .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
  }, [registry, allowed, q, middle, hasTrigger, t]);
  const pick = (type: string) => actions.addStep(type, { from, port, edgeId, branch });
  const title = edgeId ? t('quick.insert') : t('quick.add');
  let lastGroup = '';
  return (
    <Pop title={title} icon="plus" place="center" width={340}>
      <div className="kwwb-pop-search">
        <Icon name="search" className="kw-i-sm" />
        <input
          className="kw-input"
          type="search"
          value={q}
          placeholder={t('lib.search')}
          aria-label={t('lib.search')}
          role="combobox"
          aria-expanded="true"
          aria-controls="kwwb-quick-list"
          aria-activedescendant={list[idx] ? `kwwb-q-${list[idx].type}` : undefined}
          onChange={(e) => {
            setQ(e.target.value);
            setIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setIdx((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % Math.max(1, list.length));
            } else if (e.key === 'Enter' && list[idx]) {
              e.preventDefault();
              pick(list[idx].type);
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              ui.set({ overlay: null });
            }
          }}
        />
      </div>
      <div className="kwwb-pop-list" role="listbox" id="kwwb-quick-list" aria-label={title}>
        {list.length ? (
          list.map((m, i) => {
            const head = m.group !== lastGroup ? <div className="kwwb-pop-group">{t(`group.${m.group}`, null, m.group)}</div> : null;
            lastGroup = m.group;
            return (
              <div key={m.type}>
                {head}
                <button
                  type="button"
                  id={`kwwb-q-${m.type}`}
                  className="kwwb-pop-item"
                  role="option"
                  aria-selected={i === idx}
                  style={{ ['--c' as string]: colorOf(m) }}
                  onClick={() => pick(m.type)}
                  tabIndex={-1}
                >
                  <span className="kwwb-lib-tile" aria-hidden="true">
                    <Icon name={m.icon} className="kw-i-sm" />
                  </span>
                  {t(`step.${m.type}`, null, m.label)}
                </button>
              </div>
            );
          })
        ) : (
          <p className="kwwb-lib-empty">{t('quick.none')}</p>
        )}
      </div>
    </Pop>
  );
}

/** "Connect to…": pick the step an output leads to, without dragging (a11y). */
export function ConnectTo({ from, port: initial }: { from: string; port: string }) {
  const { t, registry, actions, ui, manifestOf } = useBuilder();
  const def = useEditor((s) => s.definition);
  const [port, setPort] = useState(initial);
  const node = def.nodes.find((n) => n.id === from);
  const m = node && manifestOf(node.type);
  if (!node || !m) return null;
  const ports = [...portsOf(m, node.settings), ...(m.trigger ? [] : [{ id: 'error', label: t('port.error', null, 'On error') }])];
  const before = ancestors(def, from);
  const targets = def.nodes.filter((n) => n.id !== from && !registry.get(n.type)?.trigger && !before.has(n.id));
  // An output that already leads somewhere can lead to more steps, as parallel branches (FLW-14).
  const leads = def.edges.filter((e) => e.from === from && portOf(e) === port).map((e) => e.to);
  const used = leads.length > 0;
  const free = targets.filter((n) => !leads.includes(n.id));
  return (
    <Pop title={t('conn.title', { name: node.name ?? node.id })} icon="link" place="center" width={340}>
      {ports.length > 1 ? (
        <div className="kwwb-pop-body">
          <label className="kw-label">{t('conn.output')}</label>
          <div className="kw-seg" role="radiogroup" aria-label={t('conn.output')}>
            {ports.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={p.id === port} onClick={() => setPort(p.id)}>
                {t(`port.${node.type}.${p.id}`, null, t(`port.${p.id}`, null, p.label ?? p.id))}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="kwwb-pop-list">
        {used ? <p className="kwwb-lib-empty">{t('conn.parallel', { names: leads.map((id) => `“${def.nodes.find((n) => n.id === id)?.name ?? id}”`).join(', ') })}</p> : null}
        {free.length
          ? free.map((n) => {
              const tm = manifestOf(n.type);
              return (
                <button
                  key={n.id}
                  type="button"
                  className="kwwb-pop-item"
                  style={{ ['--c' as string]: colorOf(tm) }}
                  onClick={() => {
                    if (actions.connect(from, port, n.id)) ui.set({ overlay: null });
                  }}
                >
                  <span className="kwwb-lib-tile" aria-hidden="true">
                    <Icon name={tm?.icon ?? 'zap'} className="kw-i-sm" />
                  </span>
                  {n.name ?? n.id}
                  <code>{n.id}</code>
                </button>
              );
            })
          : null}
        {!free.length ? <p className="kwwb-lib-empty">{t('conn.none')}</p> : null}
        <button type="button" className="kwwb-pop-item" onClick={() => ui.set({ overlay: { kind: 'quickAdd', from, port, branch: used } })}>
          <span className="kwwb-lib-tile" aria-hidden="true">
            <Icon name="plus" className="kw-i-sm" />
          </span>
          {t('quick.connectNew')}
        </button>
      </div>
    </Pop>
  );
}

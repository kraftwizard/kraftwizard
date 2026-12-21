/**
 * The variable picker: what a step can read, grouped by
 * where it comes from — the loop item, each earlier step, variables, the run,
 * the app's constants and secret names — with sample values. Picking one
 * inserts `{{path}}` at the caret of the template field used last.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { WorkflowNode } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { useBuilder, VAR_MIME } from '../context';
import { colorOf } from '../steps';
import type { Completion } from './data';
import { addMessages } from '../../i18n';
import { variablePickerMessages } from './VariablePicker.messages';

addMessages(variablePickerMessages);

const FIXED: Record<string, { icon: string; color: string; key: string }> = {
  loop: { icon: 'repeat', color: '#c27c0e', key: 'vars.loop' },
  vars: { icon: 'braces', color: '#5a6475', key: 'vars.vars' },
  run: { icon: 'activity', color: '#5a6475', key: 'vars.run' },
  env: { icon: 'server', color: '#5a6475', key: 'vars.env' },
  secrets: { icon: 'key', color: '#5a6475', key: 'vars.secrets' },
};

/** A sample value, short. As `previewText` in ./data, which stays out of this chunk so the inspector's code stays in one piece. */
const previewText = (v: unknown, max = 60): string => {
  const s = typeof v === 'string' ? v : (JSON.stringify(v) ?? '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

/** `items`: what the step can read, as `variables()` lists it; `nodes`: the workflow's steps, to name the groups. */
export function VariablePicker({ onClose, onPick, items, nodes }: { onClose: () => void; onPick: (token: string) => void; items: Completion[]; nodes: WorkflowNode[] }) {
  const { t, rootRef, manifestOf, ui, dir } = useBuilder();
  const [q, setQ] = useState('');
  const [place, setPlace] = useState<React.CSSProperties>({ right: 12, top: 54 });
  const ref = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    search.current?.focus();
    const away = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (ref.current && !ref.current.contains(el) && !el?.closest?.('[data-vars-toggle]')) onClose();
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [onClose]);
  // Beside the inspector when it sits beside the canvas, so the settings stay in view to drag a variable onto (G-38).
  useLayoutEffect(() => {
    const box = rootRef.current?.querySelector('.kwwb')?.getBoundingClientRect();
    const insp = rootRef.current?.querySelector('.kwwb-insp')?.getBoundingClientRect();
    if (!box || !insp?.width || (ui.get().size !== 'xl' && ui.get().size !== 'lg')) return;
    setPlace(dir === 'rtl' ? { left: insp.right - box.left + 8, top: 54 } : { right: box.right - insp.left + 8, top: 54 });
  }, [rootRef, ui, dir]);

  const ql = q.trim().toLowerCase();
  const groups: Array<{ id: string; items: Completion[] }> = [];
  for (const c of items) {
    if (ql && !`${c.label} ${c.doc ?? ''} ${previewText(c.sample)}`.toLowerCase().includes(ql)) continue;
    const g = groups.find((x) => x.id === c.group);
    if (g) g.items.push(c);
    else groups.push({ id: c.group, items: [c] });
  }
  const head = (id: string) => {
    const fixed = FIXED[id];
    if (fixed) return { title: t(fixed.key), icon: fixed.icon, color: fixed.color, code: id === 'loop' ? 'item' : id };
    const n = nodes.find((x) => x.id === id);
    const m = n ? manifestOf(n.type) : undefined;
    return { title: n?.name ?? m?.label ?? id, icon: m?.icon ?? 'zap', color: colorOf(m), code: id };
  };

  const chipKeys = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const target = e.target as HTMLElement;
    if (!step || !target.classList.contains('kwwb-var-chip')) return;
    const chips = [...(ref.current?.querySelectorAll<HTMLElement>('.kwwb-var-chip') ?? [])];
    const i = chips.indexOf(target) + step;
    e.preventDefault();
    if (i < 0) search.current?.focus();
    else chips[Math.min(i, chips.length - 1)]?.focus();
  };

  const pop = (
    <div
      ref={ref}
      className="kwwb-pop"
      role="dialog"
      aria-label={t('vars.title')}
      style={{ width: 360, ...place }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="kwwb-pop-head">
        <Icon name="braces" className="kw-i-sm" />
        <b>{t('vars.title')}</b>
        <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" onClick={onClose} aria-label={t('shared.close')}>
          <Icon name="x" className="kw-i-sm" />
        </button>
      </div>
      <div className="kwwb-pop-search">
        <Icon name="search" className="kw-i-sm" />
        <input
          ref={search}
          className="kw-input"
          placeholder={t('vars.search')}
          aria-label={t('vars.search')}
          autoComplete="off"
          spellCheck={false}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown') return;
            const chip = ref.current?.querySelector<HTMLElement>('.kwwb-var-chip');
            if (chip) (e.preventDefault(), chip.focus());
          }}
        />
      </div>
      {/* The arrow keys go through the chips, and up from the first back to the search: Safari's Tab skips buttons. */}
      <div className="kwwb-pop-list" onKeyDown={chipKeys}>
        {groups.some((g) => g.id !== 'run') || ql ? null : <div className="kwwb-pop-empty">{t('vars.none')}</div>}
        {groups.map((g) => {
          const h = head(g.id);
          return (
            <div key={g.id} className="kwwb-vars-group" role="group" aria-label={h.title}>
              <div className="kwwb-vars-head">
                <span className="kwwb-mini-tile" style={{ ['--c' as string]: h.color }} aria-hidden="true">
                  <Icon name={h.icon} />
                </span>
                {h.title}
                <code>{h.code}</code>
              </div>
              <div className="kwwb-vars-chips">
                {g.items.map((c) => {
                  const short = c.label.startsWith(`${g.id}.`) ? c.label.slice(g.id.length + 1) : c.label.replace(/^(vars|run|env|secrets)\./, '');
                  const token = `{{${c.insert}}}`;
                  return (
                    <button
                      key={c.label}
                      type="button"
                      className="kwwb-var-chip"
                      title={g.id === 'secrets' ? t('vars.secretTip') : `${token} · ${previewText(c.sample)}`}
                      aria-label={token}
                      onClick={() => onPick(token)}
                      // Or dragged onto a setting, which inserts it there (G-38).
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(VAR_MIME, token);
                        e.dataTransfer.setData('text/plain', token);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                    >
                      {short}
                      {c.type ? <em>{t(`type.${c.type}`)}</em> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="kwwb-vars-foot">
        {t('vars.drag')} {t('vars.foot')}
      </div>
    </div>
  );
  const host = rootRef.current?.querySelector('.kwwb');
  return host ? createPortal(pop, host) : pop;
}

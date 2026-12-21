import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor } from '../context';
import { GROUP_ORDER } from '../steps';
import { PanelHead } from './PanelHead';
import { StepButton } from './StepButton';

/** The step library, built from the registry and filtered by the account's allowlist. */
export function Library() {
  const { t, registry, allowed, readOnly, actions, store } = useBuilder();
  const [q, setQ] = useState('');
  const hasTrigger = useEditor((s) => s.definition.nodes.some((n) => registry.get(n.type)?.trigger));
  const all = useMemo(() => registry.list().filter((m) => !allowed || allowed.has(m.type)), [registry, allowed]);
  const hidden = registry.list().length - all.length;
  const ql = q.trim().toLowerCase();
  const groups = [...GROUP_ORDER, ...new Set(all.map((m) => m.group).filter((g) => !GROUP_ORDER.includes(g)))]
    .map((g) => [g, all.filter((m) => m.group === g && (!ql || `${m.label} ${t(`step.${m.type}`, null, m.label)} ${m.description} ${m.type} ${g}`.toLowerCase().includes(ql)))] as const)
    .filter(([, items]) => items.length);

  const pick = (type: string) => {
    const sel = store.getState().selection[0];
    actions.addStep(type, sel ? { from: sel } : {});
  };

  // Picking from the keyboard (LIB-02): the arrows move between the search and the matches, Enter adds, Escape clears.
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const items = () => [...(list.current?.querySelectorAll<HTMLButtonElement>('.kwwb-lib-item') ?? [])];
  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items()[0]?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      items()
        .find((b) => !b.getAttribute('aria-disabled'))
        ?.click();
    } else if (e.key === 'Escape' && q) {
      // The search's own Escape: the editor's (closing, deselecting) waits for the next one.
      e.preventDefault();
      e.stopPropagation();
      setQ('');
    }
  };
  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = items();
    const at = all.indexOf(e.target as HTMLButtonElement);
    if (at < 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = at + (e.key === 'ArrowDown' ? 1 : -1);
      (next < 0 ? search.current : all[Math.min(next, all.length - 1)])?.focus();
    } else if (e.key === 'Enter') e.stopPropagation();
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setQ('');
      search.current?.focus();
    }
  };

  return (
    <>
      <PanelHead title={t('rail.steps')}>
        <label className="kwwb-search">
          <Icon name="search" className="kw-i-sm" />
          <span className="kw-sr-only">{t('lib.search')}</span>
          <input ref={search} onKeyDown={onSearchKey} className="kw-input" type="search" data-role="lib-search" placeholder={t('lib.search')} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" spellCheck={false} />
        </label>
      </PanelHead>
      <div className="kwwb-panel-body" data-role="lib-list" ref={list} onKeyDown={onListKey}>
        {groups.length ? (
          groups.map(([g, items]) => (
            <div key={g} className="kwwb-lib-group" role="group" aria-label={t(`group.${g}`, null, g)}>
              <div className="kwwb-lib-gtitle">
                {t(`group.${g}`, null, g)}
                <span>{items.length}</span>
              </div>
              {items.map((m) => {
                const oneTrigger = !!m.trigger && hasTrigger;
                return <StepButton key={m.type} manifest={m} disabled={readOnly || oneTrigger} reason={readOnly ? t('ro.blocked') : t('lib.oneTrigger')} onPick={() => pick(m.type)} />;
              })}
            </div>
          ))
        ) : (
          <div className="kwwb-lib-empty">
            {t('lib.empty', { q })}
            <br />
            {t('lib.emptyTry')}
          </div>
        )}
      </div>
      <div className="kwwb-lib-foot" data-role="lib-foot">
        {hidden ? (
          <p className="kwwb-lib-hidden">
            <Icon name="lock" className="kw-i-xs" />
            {t.n('lib.hidden', hidden)}
          </p>
        ) : null}
        {t('lib.foot')}
      </div>
    </>
  );
}

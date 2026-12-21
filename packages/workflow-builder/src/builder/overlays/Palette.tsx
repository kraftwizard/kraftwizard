/**
 * The command palette: Ctrl/⌘ K or `/` opens it. One search
 * finds steps on the canvas by name, type or ID and jumps to them; runs the
 * editor's commands; opens panels; inserts saved snippets; and adds a step
 * by type. It offers only what the person may do here: the
 * features, the allowed steps, read-only and the permissions decide, as they
 * do for the toolbar. A combobox over a listbox, driven from the keyboard.
 *
 * Also the dialog that names a selection to save as a snippet.
 */
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { addMessages } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, useUi, type PanelId } from '../context';
import { colorOf, GROUP_ORDER } from '../steps';
import { canSaveSnippet, insertSnippet, saveSnippet, snippetsOf } from '../snippets';
import { paletteMessages } from './Palette.messages';
import { Pop } from './Pop';

addMessages(paletteMessages);

type GroupId = 'steps' | 'commands' | 'panels' | 'snippets' | 'add';
const GROUPS: GroupId[] = ['steps', 'commands', 'panels', 'snippets', 'add'];
/** At most this many of a group show, so a 500-step workflow's search stays quick to read and to draw. */
const CAP = 50;

interface Item {
  id: string;
  group: GroupId;
  label: string;
  /** Smaller text after the label: a step's type and ID, a shortcut. */
  hint?: string;
  icon: string;
  color?: string;
  /** Matched along with the label and hint. */
  also?: string;
  run(): void;
}

const isMac = () => /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');

export function Palette() {
  const c = useBuilder();
  const { t, ui, store, registry, allowed, actions, readOnly, features, permissions, props, rootRef, manifestOf } = c;
  const def = useEditor((s) => s.definition);
  const canUndo = useEditor((s) => s.canUndo);
  const canRedo = useEditor((s) => s.canRedo);
  const selection = useEditor((s) => s.selection);
  const running = useUi((s) => s.run.running);
  const collabOn = useUi((s) => s.collab);
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // Where focus goes back to when the palette closes without moving it somewhere else.
  const back = useRef<{ el: Element | null; restore: boolean }>({ el: document.activeElement, restore: true });
  const base = useId().replace(/:/g, '');
  const listId = `${base}-list`;

  useEffect(() => {
    input.current?.focus();
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) ui.set({ overlay: null });
    };
    document.addEventListener('mousedown', away);
    const b = back.current;
    return () => {
      document.removeEventListener('mousedown', away);
      if (b.restore && b.el instanceof HTMLElement && document.contains(b.el)) b.el.focus();
    };
  }, [ui]);

  const k = isMac() ? '⌘' : 'Ctrl+';
  const locked = readOnly || running;
  const all = useMemo<Item[]>(() => {
    const out: Item[] = [];
    const cmd = (id: string, label: string, icon: string, run: () => void, hint?: string) => out.push({ id: `cmd:${id}`, group: 'commands', label, icon, run, hint });

    // Steps on the canvas: jump to one.
    for (const n of def.nodes) {
      const m = manifestOf(n.type);
      const type = m ? t(`step.${m.type}`, null, m.label) : t('node.unknown', { type: n.type });
      out.push({
        id: `step:${n.id}`,
        group: 'steps',
        label: n.name ?? m?.label ?? n.id,
        hint: `${type} · ${n.id}`,
        also: n.type,
        icon: m?.icon ?? 'help',
        color: colorOf(m),
        run: () => jump(n.id),
      });
    }

    // Commands, each where the toolbar or a key offers it.
    if (permissions.test && features.testRuns && def.nodes.length && !running) cmd('run', t('run.test'), 'play', () => void actions.testRun(), `${k}Enter`);
    if (!locked && canUndo) cmd('undo', t('tb.undo'), 'undo', actions.undo, `${k}Z`);
    if (!locked && canRedo) cmd('redo', t('tb.redo'), 'redo', actions.redo, isMac() ? '⇧⌘Z' : 'Ctrl+Y');
    if (!locked && features.autoLayout && def.nodes.length) cmd('tidy', t('tb.tidyTip'), 'grid', actions.tidy);
    cmd('fit', t('tb.fit'), 'fit', actions.fit, '⇧1');
    cmd('zoomIn', t('tb.zoomIn'), 'zoom-in', () => actions.zoomBy(1.2));
    cmd('zoomOut', t('tb.zoomOut'), 'zoom-out', () => actions.zoomBy(1 / 1.2));
    if (def.nodes.length) cmd('all', t('more.selectAll'), 'check-sq', () => store.select(def.nodes.map((n) => n.id)), `${k}A`);
    if (features.copyPaste && selection.length) cmd('copy', t('more.copy'), 'copy', () => void actions.copy(), `${k}C`);
    if (!locked && features.copyPaste) cmd('paste', t('more.paste'), 'copy', () => actions.paste(), `${k}V`);
    const one = selection.length === 1 ? def.nodes.find((n) => n.id === selection[0]) : undefined;
    if (!locked && features.duplicate && one && !registry.get(one.type)?.trigger && (!allowed || allowed.has(one.type))) cmd('dup', t('insp.dup'), 'copy', () => actions.duplicate(one.id), `${k}D`);
    if (!locked && features.delete && selection.length) cmd('del', selection.length === 1 ? t('insp.del') : t('insp.delAll', null, 'Delete all'), 'trash', () => actions.deleteSteps(selection), '⌫');
    if (!locked && canSaveSnippet(c) && selection.length) cmd('snippet', t('pal.saveSnippet'), 'layers', () => ui.set({ overlay: { kind: 'snippet' } }));
    // The step's own Insert variable button, when the inspector shows one (MAP-05): the keyboard way to map data.
    const vars = rootRef.current?.querySelector<HTMLButtonElement>('.kwwb-insp [data-vars-toggle]');
    if (!locked && vars) cmd('vars', t('insp.insertVar'), 'braces', () => requestAnimationFrame(() => (vars.focus(), vars.getAttribute('aria-expanded') !== 'true' && vars.click())));
    if (!locked && features.notes) cmd('note', t('more.note'), 'edit', () => void actions.addNote());
    if (def.nodes.length) cmd('problems', t('status.showProblems'), 'alert', () => ui.set({ overlay: { kind: 'problems' } }));
    if (features.importExport && !locked) cmd('import', t('more.import'), 'upload', () => ui.set({ overlay: { kind: 'import' } }));
    if (features.importExport) cmd('export', t('more.export'), 'download', () => ui.set({ overlay: { kind: 'export' } }));
    if (!readOnly) cmd('save', t('tb.save'), 'check', () => void actions.save(), `${k}S`);
    if (!readOnly && permissions.publish && props.onPublish) cmd('publish', t('tb.publish'), 'upload', () => ui.set({ overlay: { kind: 'publish' } }));
    cmd('keys', t('more.shortcuts'), 'help', () => ui.set({ overlay: { kind: 'shortcuts' } }), '?');

    // Panels, as the rail lists them.
    const panels: Array<[PanelId, string, string, boolean]> = [
      ['add', 'plus', t('rail.steps'), true],
      ['outline', 'layers', t('rail.outline'), true],
      ['templates', 'template', t('rail.templates'), features.templates && !readOnly],
      ['versions', 'history', t('rail.versions'), features.versions],
      ['tests', 'list-checks', t('rail.tests', null, 'Tests'), features.testCases && permissions.test && features.testRuns],
      ['comments', 'edit', t('rail.comments', null, 'Comments'), collabOn],
      ['copilot', 'wand', t('rail.copilot'), !!props.model && features.copilot && !readOnly && permissions.edit],
      ['settings', 'settings', t('rail.settings'), true],
    ];
    for (const [id, icon, name, on] of panels) if (on) out.push({ id: `panel:${id}`, group: 'panels', label: t('pal.open', { name }), icon, run: () => ui.set({ panel: id }) });

    // Snippets the host keeps.
    if (!locked)
      for (const s of snippetsOf(c))
        out.push({
          id: `snippet:${s.id}`,
          group: 'snippets',
          label: t('pal.insert', { name: s.name }),
          hint: s.nodes.map((n) => n.name ?? n.id).join(', '),
          icon: 'layers',
          run: () => void insertSnippet(c, s),
        });

    // Step types to add: the ones this account may use, and no second trigger (LIB-01, LIB-02).
    if (!locked) {
      const hasTrigger = def.nodes.some((n) => registry.get(n.type)?.trigger);
      const types = registry
        .list()
        .filter((m) => (!allowed || allowed.has(m.type)) && !(m.trigger && hasTrigger))
        .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
      for (const m of types) {
        const label = t(`step.${m.type}`, null, m.label);
        out.push({
          id: `add:${m.type}`,
          group: 'add',
          label: t('pal.addStep', { name: label }),
          hint: t(`group.${m.group}`, null, m.group),
          also: `${m.label} ${m.type} ${m.group} ${m.description}`,
          icon: m.icon,
          color: colorOf(m),
          // As the step library does: after the selected step, else under the last one.
          run: () => void actions.addStep(m.type, store.getState().selection[0] ? { from: store.getState().selection[0] } : {}),
        });
      }
    }
    return out;
    // `jump` reads only stable things.
  }, [c, def, canUndo, canRedo, selection, running, collabOn, locked, k]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every word of the search somewhere in an item. With no search: everything but the step types, which are many.
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = useMemo(() => {
    const out: Item[] = [];
    for (const g of GROUPS) {
      if (g === 'add' && !words.length) continue;
      let n = 0;
      for (const it of all) {
        if (it.group !== g || n >= CAP) continue;
        const text = `${it.label} ${it.hint ?? ''} ${it.also ?? ''}`.toLowerCase();
        if (words.every((w) => text.includes(w))) {
          out.push(it);
          n++;
        }
      }
    }
    return out;
  }, [all, words.join(' ')]); // eslint-disable-line react-hooks/exhaustive-deps
  const active = shown[Math.min(idx, shown.length - 1)];

  useEffect(() => {
    if (active) document.getElementById(`${base}-${active.id}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active, base]);

  function close(restore = true) {
    back.current.restore = restore;
    ui.set({ overlay: null });
  }
  function jump(id: string) {
    close(false);
    actions.select(id, { reveal: true });
    // Focus follows to the step, once it's drawn where the view moved to.
    const focus = () => [...(rootRef.current?.querySelectorAll<HTMLElement>('.react-flow__node') ?? [])].find((el) => el.dataset.id === id)?.focus({ preventScroll: true });
    requestAnimationFrame(focus);
    setTimeout(focus, 350);
  }
  function run(it: Item) {
    // Closed first, focus back where it was: a command may open a dialog of its own in the palette's place. A jump closes it itself.
    if (it.group !== 'steps') close();
    it.run();
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    const n = shown.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (n) setIdx((Math.min(idx, n - 1) + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
    } else if (e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      if (n) setIdx(Math.max(0, Math.min(n - 1, Math.min(idx, n - 1) + (e.key === 'PageDown' ? 8 : -8))));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active) run(active);
    } else if (e.key === 'Escape') {
      // The first Escape clears the search, the next closes; the editor's own Escape must not also clear the selection.
      e.preventDefault();
      e.stopPropagation();
      if (q) {
        setQ('');
        setIdx(0);
      } else close();
    } else if (e.key === 'Tab') {
      // A modal dialog with one control: focus stays in it.
      e.preventDefault();
    }
  };

  const title = t('pal.title');
  return (
    <div ref={ref} className="kwwb-pop kwwb-palette" role="dialog" aria-modal="true" aria-label={title} style={{ width: 560, left: '50%', top: '12%', transform: 'translateX(-50%)' }}>
      <div className="kwwb-pop-search">
        <Icon name="search" className="kw-i-sm" />
        <input
          ref={input}
          className="kw-input"
          type="text"
          value={q}
          placeholder={t('pal.search')}
          aria-label={t('pal.search')}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={active ? `${base}-${active.id}` : undefined}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => {
            setQ(e.target.value);
            setIdx(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <div className="kwwb-pop-list" id={listId} role="listbox" aria-label={t('pal.list')} onMouseDown={(e) => e.preventDefault()}>
        {shown.length ? (
          GROUPS.map((g) => {
            const items = shown.filter((it) => it.group === g);
            if (!items.length) return null;
            return (
              <div key={g} role="group" aria-labelledby={`${base}-g-${g}`}>
                <div className="kwwb-pop-group" id={`${base}-g-${g}`} role="presentation">
                  {t(`pal.${g}`)}
                </div>
                {items.map((it) => (
                  <div
                    key={it.id}
                    id={`${base}-${it.id}`}
                    className="kwwb-pop-item"
                    role="option"
                    aria-selected={it === active}
                    style={it.color ? { ['--c' as string]: it.color } : undefined}
                    onMouseMove={() => it !== active && setIdx(shown.indexOf(it))}
                    onClick={() => run(it)}
                  >
                    <span className="kwwb-lib-tile" aria-hidden="true">
                      <Icon name={it.icon} className="kw-i-sm" />
                    </span>
                    <span className="kwwb-pal-label">{it.label}</span>
                    {/* A space, so the option's name reads "Undo Ctrl+Z"; a flex row doesn't draw it. */}
                    {it.hint ? <> <span className="kwwb-pal-hint">{it.hint}</span></> : null}
                  </div>
                ))}
              </div>
            );
          })
        ) : (
          <p className="kwwb-pop-empty" role="presentation">
            {t('pal.none', { q: q.trim() })}
          </p>
        )}
      </div>
      <div className="kwwb-vars-foot" aria-hidden="true">
        {t('pal.foot')}
      </div>
    </div>
  );
}

/** Names the selection and saves it as a snippet through the host's `onSaveSnippet`. */
export function SaveSnippet() {
  const c = useBuilder();
  const { t, ui } = c;
  const ids = useEditor((s) => s.selection);
  const nodes = useEditor((s) => s.definition.nodes);
  const picked = ids.map((id) => nodes.find((n) => n.id === id)).filter((n): n is NonNullable<typeof n> => !!n);
  const [name, setName] = useState(() => picked[0]?.name ?? '');
  const [busy, setBusy] = useState(false);
  const id = `${useId().replace(/:/g, '')}-name`;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (!v || busy) return;
    setBusy(true);
    const ok = await saveSnippet(c, v);
    setBusy(false);
    if (ok) ui.set({ overlay: null });
  };
  return (
    <Pop title={t('snip.save')} icon="layers" place="center" width={360}>
      {picked.length && canSaveSnippet(c) ? (
        <form className="kwwb-pop-body" onSubmit={save}>
          <label className="kw-label" htmlFor={id}>
            {t('snip.name')}
          </label>
          <input id={id} className="kw-input" value={name} required autoComplete="off" onChange={(e) => setName(e.target.value)} />
          <p style={{ marginTop: 10 }}>
            {t('snip.what', { names: picked.map((n) => `“${n.name ?? n.id}”`).join(', ') })} {t('snip.help')}
          </p>
          <div className="kwwb-pop-actions">
            <button type="button" className="kw-btn kw-btn-sm" onClick={() => ui.set({ overlay: null })}>
              {t('shared.cancel')}
            </button>
            <button type="submit" className="kw-btn kw-btn-sm kw-btn-primary" disabled={busy || !name.trim()}>
              {t('snip.go')}
            </button>
          </div>
        </form>
      ) : (
        <p className="kwwb-pop-body">{t('snip.none')}</p>
      )}
    </Pop>
  );
}

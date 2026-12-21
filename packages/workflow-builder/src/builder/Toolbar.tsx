import { useRef } from 'react';
import { colorFor, initials } from '../collab/people';
import { Icon } from '../ui/Icon';
import { MenuButton, type MenuItem } from '../ui/Menu';
import { useMac } from '../ui/layout';
import { REDO_FOLD, ZOOM_FOLD, useToolbarFit } from './toolbarFit';
import { useBuilder, useEditor, useUi } from './context';
import { ZoomControls } from './ZoomControls';

/** Who else is editing. */
function Presence() {
  const { t } = useBuilder();
  const peers = useUi((s) => s.peers);
  if (!peers.length) return null;
  const people = [...new Map(peers.map((p) => [p.user.id, p.user])).values()];
  return (
    <div className="kwwb-presence" role="group" aria-label={t.n('cm.here', people.length)}>
      {people.slice(0, 4).map((u) => (
        <span key={u.id} className="kwwb-avatar" style={{ ['--c' as string]: colorFor(u) }} title={u.name}>
          {initials(u.name)}
        </span>
      ))}
      {people.length > 4 ? <span className="kwwb-avatar is-more">+{people.length - 4}</span> : null}
    </div>
  );
}

export function Toolbar() {
  const { t, props, actions, ui, readOnly, permissions, features, store } = useBuilder();
  const canUndo = useEditor((s) => s.canUndo);
  const canRedo = useEditor((s) => s.canRedo);
  const nodes = useEditor((s) => s.definition.nodes.length);
  const issues = useEditor((s) => s.issues);
  const dirty = useEditor((s) => s.dirty);
  const run = useUi((s) => s.run);
  const testMode = useUi((s) => s.testMode);
  const saving = useUi((s) => s.saving);
  const hide = new Set(props.toolbar?.hide ?? []);
  const full = props.chrome === 'full';
  // The server's labels while hydrating, then the Mac's (G-37).
  const mac = useMac();
  const k = mac ? '⌘' : 'Ctrl+';

  const errs = issues.filter((i) => i.level === 'error');
  const warns = issues.filter((i) => i.level === 'warning');
  const bad = new Set(errs.map((i) => i.nodeId ?? '__global')).size;
  const statusText = !nodes
    ? t('status.none')
    : bad
      ? t.n('status.attention', bad)
      : warns.length
        ? `${t('status.ready', { n: nodes })} · ${t.n('status.warnings', warns.length)}`
        : t('status.ready', { n: nodes });

  const live = !!props.onTestRun && features.liveTestRuns;
  const canTest = permissions.test && features.testRuns;

  const bar = useRef<HTMLDivElement>(null);
  useToolbarFit(bar, [statusText, dirty, saving, run.running, !!run.record, testMode, t, props.toolbar]);

  const more = (): MenuItem[] => {
    const items: MenuItem[] = [];
    const sel = store.getState().selection.length;
    // What the toolbar has folded away, as it folds: the narrowest size never shows them.
    const folded = (step: number) => ui.get().size === 'sm' || (bar.current?.dataset.fold?.length ?? 0) >= step;
    if (!hide.has('undo') && folded(REDO_FOLD)) {
      items.push({ id: 'redo', icon: 'redo', label: t('tb.redo'), sc: `${mac ? '⇧⌘' : 'Ctrl+Shift+'}Z`, disabled: !canRedo || run.running || readOnly }, { sep: true });
    }
    if (!hide.has('zoom') && folded(ZOOM_FOLD)) {
      items.push(
        { id: 'zoom-in', icon: 'zoom-in', label: t('tb.zoomIn'), sc: '+' },
        { id: 'zoom-out', icon: 'zoom-out', label: t('tb.zoomOut'), sc: '−' },
        { id: 'zoom-reset', label: t('tb.zoomReset'), sc: '0' },
        { id: 'fit', icon: 'fit', label: t('tb.fit'), sc: '⇧1' },
        { sep: true }
      );
    }
    if (features.importExport) {
      if (!readOnly) items.push({ id: 'import', icon: 'upload', label: t('more.import') });
      items.push({ id: 'export', icon: 'download', label: t('more.export') }, { sep: true });
    }
    if (features.copyPaste) {
      items.push({ id: 'copy', icon: 'copy', label: t('more.copy'), sc: `${k}C`, disabled: !sel });
      if (!readOnly) items.push({ id: 'paste', icon: 'copy', label: t('more.paste'), sc: `${k}V` });
      items.push({ id: 'all', icon: 'check-sq', label: t('more.selectAll'), sc: `${k}A` }, { sep: true });
    }
    if (features.autoLayout && !readOnly) items.push({ id: 'tidy', icon: 'grid', label: t('more.tidy') });
    if (features.notes && !readOnly) items.push({ id: 'note', icon: 'edit', label: t('more.note', null, 'Add a note') });
    items.push({ id: 'keys', icon: 'help', label: t('more.shortcuts'), sc: '?' });
    return items;
  };
  const onMore = (id: string) => {
    if (id === 'redo') actions.redo();
    else if (id === 'zoom-in') actions.zoomBy(1.2);
    else if (id === 'zoom-out') actions.zoomBy(1 / 1.2);
    else if (id === 'zoom-reset') actions.zoomTo(1);
    else if (id === 'fit') actions.fit();
    else if (id === 'import') ui.set({ overlay: { kind: 'import' } });
    else if (id === 'export') ui.set({ overlay: { kind: 'export' } });
    else if (id === 'copy') actions.copy();
    else if (id === 'paste') actions.paste();
    else if (id === 'all') store.select(store.getState().definition.nodes.map((n) => n.id));
    else if (id === 'tidy') actions.tidy();
    else if (id === 'note') actions.addNote();
    else if (id === 'keys') ui.set({ overlay: { kind: 'shortcuts' } });
  };

  return (
    <div ref={bar} className="kwwb-toolbar" role="toolbar" aria-label={t('aria.toolbar')}>
      {!hide.has('undo') ? (
        <>
          <div className="kwwb-tgroup">
            <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" onClick={actions.undo} disabled={!canUndo || run.running || readOnly} aria-label={t('tb.undo')} title={`${t('tb.undo')}  ${k}Z`}>
              <Icon name="undo" />
            </button>
            <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm kwwb-hide-sm kwwb-fold-redo" onClick={actions.redo} disabled={!canRedo || run.running || readOnly} aria-label={t('tb.redo')} title={`${t('tb.redo')}  ${mac ? '⇧⌘' : 'Ctrl+Shift+'}Z`}>
              <Icon name="redo" />
            </button>
          </div>
          <span className="kwwb-tsep kwwb-hide-sm kwwb-fold-redo" />
        </>
      ) : null}
      {!hide.has('zoom') ? (
        <ZoomControls />
      ) : null}
      {!hide.has('tidy') && features.autoLayout ? (
        <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm kwwb-hide-sm kwwb-fold-redo" onClick={actions.tidy} disabled={readOnly} aria-label={t('tb.tidyTip')} title={t('tb.tidyTip')}>
          <Icon name="grid" />
        </button>
      ) : null}
      {!hide.has('problems') ? (
        <button
          type="button"
          className={`kwwb-valid${!nodes ? '' : bad ? ' is-warn' : ' is-ok'}`}
          disabled={!nodes}
          aria-haspopup="dialog"
          aria-label={`${statusText}. ${t('status.showProblems')}`}
          onClick={() => ui.set({ overlay: { kind: 'problems' } })}
        >
          <Icon name={!nodes ? 'info' : bad ? 'alert' : 'check-circle'} />
          <span className="kwwb-valid-text">{statusText}</span>
        </button>
      ) : null}
      {full && !readOnly ? (
        <span className={`kwwb-dirty${dirty ? ' is-dirty' : ''}`} role="status" aria-live="polite">
          {saving ? (
            t('tb.saving')
          ) : dirty ? (
            <>
              <i aria-hidden="true" />
              {t('tb.dirty')}
            </>
          ) : null}
        </span>
      ) : null}
      <span className="kwwb-tspace" />
      {props.toolbar?.extra?.length ? (
        <div className="kwwb-textra">
          {props.toolbar.extra.map((x, i) => (
            <button key={i} type="button" className="kw-btn kw-btn-sm" title={x.tip} onClick={() => actions.call('toolbar', x.onClick)}>
              {x.icon ? <Icon name={x.icon} className="kw-i-sm" /> : null}
              <span className="kwwb-label-sm">{x.label}</span>
            </button>
          ))}
        </div>
      ) : null}
      <button type="button" className="kw-btn kw-btn-sm kwwb-only-narrow" onClick={() => ui.set((s) => ({ inspectorOpen: !s.inspectorOpen }))} aria-label={t('tb.properties')}>
        <Icon name="panel-right" className="kw-i-sm" />
        <span className="kwwb-label-sm">{t('tb.properties')}</span>
      </button>
      {!hide.has('run') && canTest ? (
        <div className="kwwb-runbtns">
          <button
            type="button"
            className={`kw-btn kw-btn-sm kwwb-run-btn${run.running ? ' is-running' : ''}`}
            onClick={() => void actions.testRun()}
            disabled={!nodes}
            // Named by what it shows, so speech input can say it (EMB-29); the shortcut is a property of its own.
            aria-keyshortcuts={mac ? 'Meta+Enter' : 'Control+Enter'}
            title={`${run.running ? t('run.inProgress') : testMode === 'live' ? t('run.live') : t('run.test')}  ${k}Enter`}
          >
            <Icon name={run.running ? 'loader' : 'play'} />
            <span className="kwwb-label-sm kwwb-label-main">{run.running ? t('run.running') : run.record ? t('run.again') : t('run.test')}</span>
            {testMode === 'live' && !run.running ? <span className="kwwb-live-tag">{t('run.liveTag')}</span> : null}
          </button>
          <MenuButton
            className="kw-btn kw-btn-sm kwwb-run-mode"
            label={t('run.options')}
            items={() => [
              { id: 'dry', radio: true, on: testMode === 'dry', icon: 'cpu', label: t('run.dry'), sub: t('run.dryHint') },
              { id: 'live', radio: true, on: testMode === 'live', icon: 'zap', label: t('run.live'), sub: live ? t('run.liveHint') : t('run.liveOff'), disabled: !live },
            ]}
            onPick={(id) => ui.set({ testMode: id as 'dry' | 'live' })}
          >
            <Icon name="chev-down" className="kw-i-sm" />
          </MenuButton>
        </div>
      ) : null}
      <Presence />
      {!hide.has('more') ? (
        <MenuButton className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" label={t('tb.more')} items={more} onPick={onMore}>
          <Icon name="more" />
        </MenuButton>
      ) : null}
      {full && !hide.has('save') ? (
        <button type="button" className={`kw-btn kw-btn-sm kwwb-save${!dirty ? ' is-saved' : ''}`} aria-label={dirty ? t('tb.save') : t('tb.saved')} onClick={() => void actions.save()} disabled={readOnly || saving}>
          <Icon name="check" className="kw-i-sm" />
          <span className="kwwb-label-sm">{dirty ? t('tb.save') : t('tb.saved')}</span>
        </button>
      ) : null}
      {full && !hide.has('publish') && permissions.publish && props.onPublish ? (
        <button type="button" className="kw-btn kw-btn-primary kw-btn-sm kwwb-publish" aria-label={t('tb.publish')} onClick={() => ui.set({ overlay: { kind: 'publish' } })} disabled={readOnly}>
          <Icon name="upload" className="kw-i-sm" />
          <span className="kwwb-label-sm kwwb-label-main">{t('tb.publish')}</span>
        </button>
      ) : null}
    </div>
  );
}

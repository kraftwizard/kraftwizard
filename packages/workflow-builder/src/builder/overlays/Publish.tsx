import { useEffect, useId, useState } from 'react';
import { issueText } from '../../i18n';
import type { InFlightWarning } from '../types';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor } from '../context';
import type { EditorIssue } from '../../editor/store';
import { Pop } from './Pop';

/** Publish with a note. Errors block it, each with Show; warnings are listed. */
export function Publish() {
  const { t, ui, actions, props, permissions, store } = useBuilder();
  const draftNow = () => store.getState().definition;
  const id = useId();
  const issues = useEditor((s) => s.issues);
  const nodes = useEditor((s) => s.definition.nodes);
  const version = useEditor((s) => s.definition.version);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  // Runs waiting at steps this version removes or changes (VER-12).
  const [inFlight, setInFlight] = useState<InFlightWarning[] | null>(null);
  useEffect(() => {
    // Without the view-runs permission, nothing about production runs (EMB-07).
    if (!props.inFlight || permissions.viewRuns === false) return;
    let on = true;
    Promise.resolve()
      .then(() => props.inFlight!(draftNow(), props.context))
      .then(
        (w) => on && setInFlight(w),
        (e) => {
          actions.report('inFlight', e);
          if (on) setInFlight([]);
        }
      );
    return () => {
      on = false;
    };
    // Once, when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const errs = issues.filter((i) => i.level === 'error');
  const warns = issues.filter((i) => i.level === 'warning');
  const name = (nid?: string) => (nid ? (nodes.find((n) => n.id === nid)?.name ?? nid) : '');
  const title = typeof version === 'number' ? t('pub.title', { v: version + 1 }) : t('tb.publish');

  const go = async () => {
    if (errs.length || busy) return;
    if (!props.onPublish) {
      ui.set({ overlay: null });
      actions.toast(t('pub.noHost'));
      return;
    }
    setBusy(true);
    const ok = await actions.publish(note.trim());
    setBusy(false);
    if (ok) {
      if (ui.get().overlay?.kind === 'publish') ui.set({ overlay: null });
      actions.toast(t('pub.ok', null, 'Published'), { tone: 'success' });
      actions.announce(t('pub.ok', null, 'Published'));
    }
  };

  const row = (i: EditorIssue, k: number) => (
    <li key={k}>
      {i.nodeId ? <b>{name(i.nodeId)}</b> : null} {issueText(t, i)}
      {i.level === 'error' && i.nodeId ? (
        <>
          {' '}
          <button type="button" className="kwwb-linkbtn" onClick={() => actions.showField(i.nodeId!, i.field)}>
            {t('problems.show')}
          </button>
        </>
      ) : null}
    </li>
  );

  return (
    <Pop title={title} icon="upload" width={360}>
      <div className="kwwb-pop-body">
        <p>{t('pub.text')}</p>
        {errs.length ? (
          <>
            <p className="kwwb-pub-warn" style={{ color: 'var(--kw-danger)' }} role="alert">
              <Icon name="alert" className="kw-i-sm" />
              {t.n('pub.blocked', errs.length)}
            </p>
            <ul className="kwwb-pub-list">{errs.map(row)}</ul>
          </>
        ) : null}
        {warns.length ? (
          <>
            <p className="kwwb-pub-warn">
              <Icon name="info" className="kw-i-sm" />
              {t.n('pub.warn', warns.length)}
            </p>
            <ul className="kwwb-pub-list">{warns.map(row)}</ul>
          </>
        ) : null}
        {props.inFlight && permissions.viewRuns !== false && !inFlight ? <p className="kwwb-panel-sub">{t('pub.inflightLoading')}</p> : null}
        {inFlight?.length ? (
          <>
            <p className="kwwb-pub-warn" data-role="inflight">
              <Icon name="hourglass" className="kw-i-sm" />
              {t('pub.inflight')}
            </p>
            <ul className="kwwb-pub-list">
              {inFlight.map((w) => (
                <li key={w.nodeId}>{t.n('pub.inflightRow', w.runs, { name: w.change === 'removed' ? w.nodeId : name(w.nodeId), change: t(w.change === 'removed' ? 'pub.removedWord' : 'pub.changedWord') })}</li>
              ))}
            </ul>
          </>
        ) : null}
        <label className="kw-label" htmlFor={`${id}-note`}>
          {t('pub.note')}
        </label>
        <textarea className="kw-input" id={`${id}-note`} rows={2} data-autofocus placeholder={t('pub.notePh')} value={note} onChange={(e) => setNote(e.target.value)} disabled={!!errs.length} />
        <div className="kwwb-pop-actions" style={{ marginTop: 12 }}>
          <button type="button" className="kw-btn kw-btn-sm" onClick={() => ui.set({ overlay: null })}>
            {t('shared.cancel')}
          </button>
          <button type="button" className="kw-btn kw-btn-primary kw-btn-sm" onClick={() => void go()} disabled={!!errs.length || busy || !permissions.publish} aria-busy={busy}>
            {t('pub.go')}
          </button>
        </div>
      </div>
    </Pop>
  );
}

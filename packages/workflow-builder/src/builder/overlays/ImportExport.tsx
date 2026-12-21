import { useId, useState } from 'react';
import { issueText } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { useBuilder } from '../context';
import { useShownDefinition } from '../useShown';
import { Pop } from './Pop';
import { prepareImport, type Prepared } from '../../editor/prepareImport';

const SHOWN = 8;

/** Import a definition: pasted, or from a .json file. One undo step; an invalid one shows its problems first. */
export function Import() {
  const { t, ui, store, registry, allowed, actions, readOnly } = useBuilder();
  const id = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  // An invalid definition waits here with its problems until the person imports it anyway (AI-01).
  const [held, setHeld] = useState<Prepared | null>(null);

  const go = (anyway = false) => {
    if (readOnly || ui.get().run.running) {
      actions.toast(t('ro.blocked'));
      return;
    }
    let r: Prepared;
    try {
      r = anyway && held ? held : prepareImport(text, { registry, allowed, current: store.getState().definition });
    } catch (e) {
      setError(t('import.bad', { msg: (e as Error).message }));
      return;
    }
    if (r.issues.length && !anyway) return setHeld(r);
    store.apply(r.definition, { select: [] });
    ui.set({ overlay: null });
    requestAnimationFrame(() => actions.fit());
    if (r.changes.length) actions.toast(t('import.migrated', { changes: r.changes.join('; ') }));
    if (r.refused.length) actions.toast(t('import.refused', { types: r.refused.join(', ') }), { tone: 'error' });
    const errs = store.getState().issues.filter((i) => i.level === 'error').length;
    const msg = errs ? t.n('import.issues', errs) : t('import.ok', { name: r.definition.name });
    actions.toast(
      msg,
      errs ? { tone: 'error', action: { label: t('problems.show'), run: () => ui.set({ overlay: { kind: 'problems' } }) } } : { tone: 'success', action: { label: t('tb.undo'), run: () => store.undo() } }
    );
    actions.announce(msg);
  };

  return (
    <Pop title={t('import.title')} icon="upload" width={420}>
      <div className="kwwb-pop-body">
        <p id={`${id}-sub`}>{t('import.sub')}</p>
        <textarea
          className="kw-input kw-mono kwwb-json"
          rows={9}
          spellCheck={false}
          data-autofocus
          aria-label={t('import.title')}
          aria-describedby={`${id}-sub ${id}-msg`}
          aria-invalid={!!error}
          placeholder='{ "id": "wf_…", "nodes": [], "edges": [] }'
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
            setHeld(null);
          }}
        />
        <p id={`${id}-msg`} className={`kwwb-json-msg${error ? ' is-bad' : ''}`} role="status">
          {error ?? ''}
        </p>
        {held ? (
          <div className="kwwb-json-msg is-bad" role="alert">
            <ul aria-label={t.n('import.held', held.issues.length)}>
              {held.issues.slice(0, SHOWN).map((i, k) => (
                <li key={k}>{issueText(t, i)}</li>
              ))}
              {held.issues.length > SHOWN ? <li>{t('input.more', { n: held.issues.length - SHOWN }, '…and {n} more')}</li> : null}
            </ul>
            {t('import.heldHint')}
          </div>
        ) : null}
        <div className="kwwb-pop-actions">
          <label className="kw-btn kw-btn-sm" style={{ position: 'relative' }}>
            <Icon name="file" className="kw-i-sm" />
            {t('import.file')}
            <input
              type="file"
              accept="application/json,.json"
              className="kw-sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                void f.text().then((txt) => {
                  setText(txt);
                  setError(null);
                });
              }}
            />
          </label>
          {held ? (
            <button type="button" className="kw-btn kw-btn-sm" onClick={() => go(true)}>
              {t('import.anyway')}
            </button>
          ) : null}
          <button type="button" className="kw-btn kw-btn-primary kw-btn-sm" onClick={() => go()} disabled={!text.trim()}>
            {t('import.go')}
          </button>
        </div>
      </div>
    </Pop>
  );
}

/** Export the definition shown (the draft, or the version being viewed) as JSON. Connection IDs stay; there are no secrets in it. */
export function Export() {
  const { t, actions } = useBuilder();
  const d = useShownDefinition();
  const json = JSON.stringify(d, null, 2);
  const file = `${d.id || 'workflow'}.json`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json);
      actions.toast(t('export.copied', null, 'Copied the JSON'), { tone: 'success' });
    } catch {
      actions.toast(t('export.copyFailed', null, 'Couldn’t copy — select the text and copy it instead'), { tone: 'error' });
    }
  };
  const download = () => {
    try {
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = file;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(url);
        a.remove();
      }, 400);
      actions.toast(t('export.done', { file }), { tone: 'success' });
    } catch (e) {
      actions.report('export', e);
    }
  };

  return (
    <Pop title={t('more.export')} icon="download" width={420}>
      <div className="kwwb-pop-body">
        <textarea className="kw-input kw-mono kwwb-json" rows={10} readOnly spellCheck={false} aria-label={t('more.export')} value={json} onFocus={(e) => e.currentTarget.select()} />
        <div className="kwwb-pop-actions" style={{ marginTop: 12 }}>
          <button type="button" className="kw-btn kw-btn-sm" onClick={() => void copy()}>
            <Icon name="copy" className="kw-i-sm" />
            {t('export.copy', null, 'Copy JSON')}
          </button>
          <button type="button" className="kw-btn kw-btn-primary kw-btn-sm" onClick={download}>
            <Icon name="download" className="kw-i-sm" />
            {t('export.download', { file }, 'Download {file}')}
          </button>
        </div>
      </div>
    </Pop>
  );
}

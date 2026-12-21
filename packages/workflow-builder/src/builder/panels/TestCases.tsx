/**
 * Saved test cases: save the last test run as one — its input,
 * outcomes, pinned outputs, the steps it ran and skipped and how it ended —
 * then run them all, here or before publishing. Loaded when first opened.
 */
import { useState } from 'react';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, useUi } from '../context';
import { PanelHead } from './PanelHead';
import { addMessages } from '../../i18n';
import { testsMessages } from './TestCases.messages';

addMessages(testsMessages);

export function TestCases() {
  const { t, actions, readOnly, props } = useBuilder();
  const tests = useEditor((s) => s.definition.tests ?? []);
  const results = useUi((s) => s.testResults);
  const run = useUi((s) => s.run);
  const [busy, setBusy] = useState(false);
  const canSave = !readOnly && !run.running && !!run.record && run.record.status !== 'paused';
  const resultOf = (id: string) => results?.find((r) => r.id === id);
  return (
    <>
      <PanelHead title={t('tc.title')} />
      <div className="kwwb-panel-body kwwb-pad">
        <p className="kwwb-panel-sub">{t('tc.intro')}</p>
        {props.requireTestCases ? <p className="kwwb-panel-sub">{t('tc.required')}</p> : null}
        <div className="kwwb-io-acts" style={{ justifyContent: 'flex-start', gap: 6 }}>
          <button type="button" className="kw-btn kw-btn-sm" disabled={!canSave} title={canSave ? undefined : t('tc.saveHint')} onClick={() => actions.saveTestCase()}>
            <Icon name="plus" className="kw-i-sm" />
            {t('tc.save')}
          </button>
          <button
            type="button"
            className="kw-btn kw-btn-sm kw-btn-primary"
            disabled={!tests.length || busy || run.running}
            onClick={async () => {
              setBusy(true);
              try {
                await actions.runTestCases();
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name="play" className="kw-i-sm" />
            {busy ? t('tc.running') : t('tc.run')}
          </button>
        </div>
        {!tests.length ? <p className="kwwb-lib-empty">{t('tc.none')}</p> : null}
        <div className="kwwb-tc-list" role="list" aria-busy={busy}>
          {tests.map((tc) => {
            const r = resultOf(tc.id);
            return (
              <div key={tc.id} className="kwwb-tc" role="listitem" aria-label={tc.name}>
                <div className="kwwb-tc-head">
                  {r ? <span className={`kw-badge kw-dot ${r.pass ? 'kw-success' : 'kw-danger'}`}>{r.pass ? t('tc.pass') : t('tc.fail')}</span> : null}
                  <input className="kw-input" aria-label={t('tc.caseName')} value={tc.name} readOnly={readOnly} onChange={(e) => actions.renameTestCase(tc.id, e.target.value)} />
                  {!readOnly ? (
                    <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" aria-label={t('tc.delete', { name: tc.name })} onClick={() => actions.deleteTestCase(tc.id)}>
                      <Icon name="trash" className="kw-i-sm" />
                    </button>
                  ) : null}
                </div>
                {r && !r.pass ? (
                  <ul className="kwwb-tc-fail">
                    {r.failures.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

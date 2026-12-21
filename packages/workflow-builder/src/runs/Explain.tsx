/**
 * Explain a failed run: asks the host's model why the run failed and
 * how to fix it, sending only the redacted account `explainContext` builds,
 * which the person can read. The answer is plain text. Loaded when a failed
 * run is shown with a `model`.
 */
import { useEffect, useRef, useState } from 'react';
import type { RunRecord, WorkflowDefinition } from '@kraftwizard/workflow-core';
import { Icon } from '../ui/Icon';
import { useBuilder } from '../builder/context';
import { addMessages } from '../i18n';
import { explainMessages } from './Explain.messages';
import { explainContext, explainRequest, readExplainAnswer, type Explanation } from '../ai/explain';
import type { ModelAdapter } from '../ai/types';

addMessages(explainMessages);

/** Answers by run, so switching tabs or steps doesn't lose one. */
const answers = new Map<string, Explanation>();

export default function Explain({ record, definition, model, onPick }: { record: RunRecord; definition: WorkflowDefinition; model: ModelAdapter; onPick: (stepId: string) => void }) {
  const { t, registry, actions } = useBuilder();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<Explanation | null>(() => answers.get(record.id) ?? null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  // Another run: its own explanation, if it has one.
  const shownFor = useRef(record.id);
  useEffect(() => {
    if (shownFor.current === record.id) return;
    shownFor.current = record.id;
    abort.current?.abort();
    setAnswer(answers.get(record.id) ?? null);
    setError(null);
    setBusy(false);
  }, [record.id]);
  const context = explainContext(record, definition, registry);

  const go = async () => {
    abort.current?.abort();
    const ctl = (abort.current = new AbortController());
    setBusy(true);
    setError(null);
    try {
      const res = await model(explainRequest(context, t.locale, ctl.signal));
      if (ctl.signal.aborted) return;
      const a = readExplainAnswer(res.text, definition);
      answers.set(record.id, a);
      setAnswer(a);
    } catch (e) {
      if (ctl.signal.aborted) return;
      setError(t('ex.failed', { msg: e instanceof Error ? e.message : String(e) }));
      actions.report('explain', e);
    } finally {
      if (abort.current === ctl) setBusy(false);
    }
  };

  const stepName = answer?.stepId ? (definition.nodes.find((n) => n.id === answer.stepId)?.name ?? answer.stepId) : null;
  return (
    <div className="kwwb-explain">
      <div className="kwwb-copilot-acts">
        <button type="button" className="kw-btn kw-btn-sm" disabled={busy} onClick={() => void go()}>
          <Icon name={busy ? 'loader' : 'wand'} className="kw-i-sm" />
          {busy ? t('ex.working') : answer ? t('ex.again') : t('ex.go')}
        </button>
        {busy ? (
          <button type="button" className="kw-btn kw-btn-sm kw-btn-ghost" onClick={() => abort.current?.abort()}>
            {t('ex.cancel')}
          </button>
        ) : null}
      </div>
      <div role="status" aria-live="polite" className="kw-sr-only">
        {busy ? t('ex.working') : answer ? t('ex.title') : ''}
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {answer ? (
        <section aria-label={t('ex.title')}>
          <h4>{t('ex.cause')}</h4>
          <p>{answer.cause}</p>
          {answer.fix ? (
            <>
              <h4>{t('ex.fix')}</h4>
              <p>{answer.fix}</p>
            </>
          ) : null}
          {answer.stepId && stepName ? (
            <button type="button" className="kwwb-linkbtn" onClick={() => onPick(answer.stepId!)}>
              {t('ex.show', { name: stepName })}
            </button>
          ) : null}
          <p className="kwwb-explain-note">{t('ex.note')}</p>
        </section>
      ) : null}
      <details>
        <summary>{t('ex.sent')}</summary>
        <pre>{JSON.stringify(context, null, 2)}</pre>
      </details>
    </div>
  );
}

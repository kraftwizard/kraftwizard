/** The controls of a step's Options (see StepOptions), loaded when the section is first opened. */
import type { NodeOptions, WorkflowNode } from '@kraftwizard/workflow-core';
import { useBuilder, useEditor } from '../context';
import { useStep } from './state';

export function StepOptionsBody({ node, id }: { node: WorkflowNode; id: string }) {
  const { t, actions } = useBuilder();
  const { locked } = useStep();
  const workflowRetries = useEditor(s => s.definition.settings?.retries);
  const opts: NodeOptions = node.options ?? {};
  const set = (patch: Partial<NodeOptions>, key: string) => {
    const next: NodeOptions = { ...opts, ...patch };
    for (const k of Object.keys(next) as Array<keyof NodeOptions>)
      if (next[k] === undefined || next[k] === '') delete next[k];
    actions.updateNode(
      node.id,
      { options: Object.keys(next).length ? next : undefined },
      `opt:${key}`
    );
  };
  const retries = opts.retries ?? workflowRetries ?? 3;
  return (
    <div className="kwwb-opts-body" id={`${id}-body`}>
      <p className="kwwb-desc">{t('insp.optsDesc')}</p>
      <div className="kw-field">
        <label className="kw-label" htmlFor={`${id}-retries`}>
          {t('opt.retries')}
        </label>
        <select
          id={`${id}-retries`}
          className="kw-select"
          disabled={locked}
          value={String(retries)}
          onChange={e => set({ retries: Number(e.target.value) }, 'retries')}
        >
          {[0, 1, 2, 3, 5, 8].map(n => (
            <option key={n} value={n}>
              {n === 0 ? t('opt.none') : t.n('opt.n', n)}
            </option>
          ))}
        </select>
      </div>
      {retries > 0 ? (
        <div className="kw-field">
          <span className="kw-label" id={`${id}-backoff`}>
            {t('opt.backoff')}
          </span>
          <div className="kw-seg" role="radiogroup" aria-labelledby={`${id}-backoff`}>
            {(['exponential', 'fixed'] as const).map(b => (
              <button
                key={b}
                type="button"
                role="radio"
                disabled={locked}
                aria-checked={(opts.backoff ?? 'exponential') === b}
                onClick={() => set({ backoff: b }, 'backoff')}
              >
                {b === 'exponential' ? t('opt.exp') : t('opt.fixed')}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="kw-field">
        <label className="kw-label" htmlFor={`${id}-timeout`}>
          {t('opt.timeout')}
        </label>
        <input
          id={`${id}-timeout`}
          className="kw-input"
          type="number"
          min={1}
          inputMode="numeric"
          disabled={locked}
          value={opts.timeout ?? ''}
          placeholder={t('set.timeoutPh')}
          onChange={e =>
            set(
              { timeout: e.target.value === '' ? undefined : Math.max(1, Number(e.target.value)) },
              'timeout'
            )
          }
        />
      </div>
      <div className="kw-field">
        <label className="kw-label" htmlFor={`${id}-onerror`}>
          {t('opt.onError')}
        </label>
        <select
          id={`${id}-onerror`}
          className="kw-select"
          disabled={locked}
          value={opts.onError ?? 'stop'}
          onChange={e => set({ onError: e.target.value as 'stop' | 'continue' }, 'onError')}
        >
          <option value="stop">{t('opt.stop')}</option>
          <option value="continue">{t('opt.continue')}</option>
        </select>
      </div>
      <div className="kw-field kwwb-opts-switch">
        <button
          type="button"
          role="switch"
          id={`${id}-off`}
          className="kw-switch"
          aria-checked={!!node.disabled}
          aria-describedby={`${id}-offtext`}
          disabled={locked}
          onClick={() =>
            actions.updateNode(node.id, { disabled: node.disabled ? undefined : true })
          }
        />
        <label htmlFor={`${id}-off`}>
          <b>{t('opt.disabled')}</b>
          <small id={`${id}-offtext`}>{t('opt.disabledText')}</small>
        </label>
      </div>
      <div className="kw-field">
        <label className="kw-label" htmlFor={`${id}-notes`}>
          {t('opt.notes')}
        </label>
        <textarea
          id={`${id}-notes`}
          className="kw-textarea"
          rows={3}
          disabled={locked}
          value={opts.notes ?? ''}
          placeholder={t('opt.notesPh')}
          onChange={e => set({ notes: e.target.value }, 'notes')}
        />
      </div>
    </div>
  );
}

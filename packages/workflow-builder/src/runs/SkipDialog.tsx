/**
 * Skipping a failed step: the operator enters the output later
 * steps should see, as JSON, checked against the step's output schema
 * before it goes to the host's `onSkip`. The runtime checks it again.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { portsOf, sampleFromSchema, schemaIssues, type StepManifest, type WorkflowNode } from '@kraftwizard/workflow-core';
import type { Translate } from '../i18n';

export function SkipDialog({
  node,
  manifest,
  t,
  busy,
  onCancel,
  onSubmit,
}: {
  node: WorkflowNode;
  manifest: StepManifest;
  t: Translate;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (output: unknown, port: string) => void;
}) {
  const ports = portsOf(manifest, node.settings);
  const [text, setText] = useState(() => JSON.stringify(sampleFromSchema(manifest.output), null, 2));
  const [port, setPort] = useState(ports[0]?.id ?? 'out');
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => area.current?.focus(), []);
  const parsed = useMemo((): { value?: unknown; problems: string[] } => {
    try {
      const value = JSON.parse(text) as unknown;
      return { value, problems: schemaIssues(manifest.output, value) };
    } catch (e) {
      return { problems: [t('skip.json', null, 'That isn’t valid JSON') + `: ${(e as Error).message}`] };
    }
  }, [text, manifest, t]);
  const title = t('skip.title', { name: node.name ?? node.id }, `Skip “${node.name ?? node.id}”`);
  const errId = 'kwwb-skip-err';
  return (
    <div className="kwwb-pop kwwb-decide" role="dialog" aria-label={title} onKeyDown={(e) => e.key === 'Escape' && onCancel()}>
      <div className="kwwb-pop-head">
        <b>{title}</b>
      </div>
      <div className="kwwb-pop-body">
        <p className="kwwb-desc">{t('skip.text', null, 'The run continues from here as if the step had returned this output. Later steps read it as usual.')}</p>
        <label className="kw-label" htmlFor="kwwb-skip-output">
          {t('skip.output', null, 'Output')}
        </label>
        <textarea
          id="kwwb-skip-output"
          ref={area}
          className="kw-textarea kwwb-mono"
          rows={10}
          value={text}
          spellCheck={false}
          aria-invalid={parsed.problems.length > 0 || undefined}
          aria-describedby={parsed.problems.length ? errId : undefined}
          onChange={(e) => setText(e.target.value)}
        />
        {parsed.problems.length ? (
          <ul className="kwwb-skip-problems" id={errId}>
            {parsed.problems.slice(0, 5).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
        {ports.length > 1 ? (
          <>
            <label className="kw-label" htmlFor="kwwb-skip-port">
              {t('skip.port', null, 'Continue from')}
            </label>
            <select id="kwwb-skip-port" className="kw-select" value={port} onChange={(e) => setPort(e.target.value)}>
              {ports.map((p) => (
                <option key={p.id} value={p.id}>
                  {t(`port.${node.type}.${p.id}`, null, t(`port.${p.id}`, null, p.label || p.id))}
                </option>
              ))}
            </select>
          </>
        ) : null}
      </div>
      <div className="kwwb-pop-foot">
        <button type="button" className="kw-btn kw-btn-sm" onClick={onCancel} disabled={busy}>
          {t('shared.cancel')}
        </button>
        <button type="button" className="kw-btn kw-btn-sm kw-btn-primary" disabled={busy || parsed.problems.length > 0} onClick={() => onSubmit(parsed.value, port)}>
          {t('skip.go', null, 'Skip and continue')}
        </button>
      </div>
    </div>
  );
}

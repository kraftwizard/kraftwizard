/**
 * Deciding an approval that has a decision form: the form, drawn by
 * the MIT form renderer, and the decision. The answers go to the host's
 * `onDecide`, and the runtime checks them again against the same form.
 */
import { useEffect, useRef } from 'react';
import { KraftFormProvider, FormRenderer, type FormHandle, type FormSchema } from '@kraftwizard/forms-core';
import type { DecisionForm } from '@kraftwizard/workflow-core';
import { registerInspectorFields } from '../builder/inspector/fields';
import type { Translate } from '../i18n';

registerInspectorFields();

export function DecisionDialog({
  form,
  decision,
  t,
  busy,
  onCancel,
  onSubmit,
}: {
  form: DecisionForm;
  decision: 'approved' | 'rejected';
  t: Translate;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (values: Record<string, unknown>) => void;
}) {
  const ref = useRef<FormHandle>(null);
  const box = useRef<HTMLDivElement>(null);
  const schema: FormSchema = { id: form.id ?? 'decision', version: form.version ?? '1', fields: form.fields as FormSchema['fields'] };
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('input, textarea, select, button')?.focus();
  }, []);
  const title = decision === 'approved' ? t('ins.approve') : t('ins.reject');
  // The renderer's own submit shows every field's errors, and calls onSubmit only when the answers pass.
  const submit = () => ref.current?.submit();
  return (
    <div className="kwwb-pop kwwb-decide" role="dialog" aria-label={title} ref={box} onKeyDown={(e) => e.key === 'Escape' && onCancel()}>
      <div className="kwwb-pop-head">
        <b>{title}</b>
      </div>
      <div className="kwwb-pop-body kwwb-form">
        <KraftFormProvider schema={schema} formRef={ref} idPrefix="kwwb-decide-" locale={t.locale} rootClassName="kwwb-form-root" handlers={{ onSubmit: (values) => onSubmit(values) }}>
          <FormRenderer asForm={false} className="kwf-form" />
        </KraftFormProvider>
      </div>
      <div className="kwwb-pop-foot">
        <button type="button" className="kw-btn kw-btn-sm" onClick={onCancel} disabled={busy}>
          {t('shared.cancel')}
        </button>
        <button type="button" className={`kw-btn kw-btn-sm${decision === 'approved' ? ' kw-btn-primary' : ''}`} onClick={() => void submit()} disabled={busy} aria-busy={busy || undefined}>
          {title}
        </button>
      </div>
    </div>
  );
}

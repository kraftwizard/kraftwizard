/**
 * A request's decision form, drawn with the MIT forms renderer, and the two
 * buttons that decide it. Approving checks the form here first; the server
 * checks both decisions again and its issues come back onto the fields.
 */
import { useRef, useState } from 'react';
import { KraftForm, type FormHandle, type FormSchema } from '@kraftwizard/forms-core';
import type { DecisionForm as Form } from '@kraftwizard/workflow-core';
import { ApiError } from './api';
import { useFormTheme } from './scheme';

interface Props {
  form?: Form;
  /** Approve and Reject, or only the one a link asked for. */
  decisions?: Array<'approved' | 'rejected'>;
  labels?: Partial<Record<'approved' | 'rejected', string>>;
  onDecide(decision: 'approved' | 'rejected', values: Record<string, unknown>): Promise<unknown>;
}

const EMPTY: Form = { fields: [] };

export function DecisionForm({ form = EMPTY, decisions = ['approved', 'rejected'], labels = {}, onDecide }: Props) {
  const ref = useRef<FormHandle>(null);
  const formTheme = useFormTheme();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const schema = { id: form.id ?? 'decision', version: form.version ?? '1.0.0', fields: form.fields } as FormSchema;

  const decide = async (decision: 'approved' | 'rejected') => {
    const handle = ref.current;
    if (decision === 'approved' && handle && !(await handle.validate())) return;
    setBusy(true);
    setError(null);
    try {
      await onDecide(decision, handle?.getValues() ?? {});
    } catch (err) {
      // The server's issues go onto their fields; anything else shows below the form.
      if (err instanceof ApiError && err.issues.length && handle) handle.setErrors(Object.fromEntries(err.issues.map((i) => [i.field, i.message])));
      else setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="decision">
      {form.fields.length > 0 && <KraftForm schema={schema} formRef={ref} submitLabel={false} {...formTheme} />}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="buttons">
        {decisions.includes('approved') && (
          <button type="button" className="primary" disabled={busy} onClick={() => void decide('approved')}>
            {labels.approved ?? 'Approve'}
          </button>
        )}
        {decisions.includes('rejected') && (
          <button type="button" disabled={busy} onClick={() => void decide('rejected')}>
            {labels.rejected ?? 'Reject'}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * The decision form editor for Request approval: the questions an
 * approver answers with the decision. It writes a `@kraftwizard/forms-core` form
 * schema to the step's `form` setting; an empty list clears it.
 */
import { FieldWrapper } from '@kraftwizard/forms-components';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { DECISION_FIELD_TYPES, type DecisionField, type DecisionForm } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { useBuilder } from '../context';

const TYPE_LABELS: Record<string, string> = {
  text: 'Short text',
  textarea: 'Long text',
  email: 'Email',
  number: 'Number',
  select: 'Dropdown',
  radio: 'Choice',
  checkbox: 'Yes / no',
  date: 'Date',
};

/** A field name from its label: `Approved amount` → `approvedAmount`, unique in the form. */
export function nameFromLabel(label: string, taken: Set<string>): string {
  const words = label.normalize('NFKD').replace(/[^\w\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
  let base = words.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join('').replace(/^[^A-Za-z_]+/, '') || 'answer';
  base = base.slice(0, 40);
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base}${i}`;
  return name;
}

const optionsText = (f: DecisionField) => (f.props?.options ?? []).map((o) => (typeof o === 'string' ? o : o.label)).join(', ');

export function DecisionFormField({ field, value, onChange, error, disabled, readOnly }: FieldComponentProps) {
  const { t } = useBuilder();
  const form = value && typeof value === 'object' && Array.isArray((value as DecisionForm).fields) ? (value as DecisionForm) : { fields: [] };
  const fields = form.fields;
  const off = disabled || readOnly;
  const set = (next: DecisionField[]) => onChange(next.length ? { ...form, id: form.id ?? 'decision', version: form.version ?? '1', fields: next } : null);
  const patch = (i: number, p: Partial<DecisionField>, props?: DecisionField['props']) =>
    set(fields.map((f, k) => (k === i ? { ...f, ...p, props: { ...f.props, ...props } } : f)));
  const add = () => {
    const label = t('dform.newLabel');
    const name = nameFromLabel(label, new Set(fields.map((f) => f.name)));
    set([...fields, { id: `q_${name}`, name, type: 'text', props: { label } }]);
  };

  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} asGroup>
      {(a11y) => (
        <div className="kwwb-dform" role="group" aria-labelledby={a11y.labelId} id={a11y.inputId}>
          {fields.length === 0 ? <p className="kwwb-dform-empty">{t('dform.empty')}</p> : null}
          {fields.map((f, i) => (
            <div key={i} className="kwwb-dform-row">
              <input
                className="kw-input"
                aria-label={t('dform.label', { n: i + 1 }, `Question ${i + 1}`)}
                value={f.props?.label ?? ''}
                disabled={off}
                onChange={(e) => patch(i, {}, { label: e.target.value })}
                onBlur={(e) => {
                  // A new question takes its name from its label, once.
                  if (f.name.startsWith('question') || f.name === 'answer') {
                    const name = nameFromLabel(e.target.value, new Set(fields.filter((_, k) => k !== i).map((x) => x.name)));
                    if (name !== f.name) patch(i, { name, id: `q_${name}` });
                  }
                }}
              />
              <select className="kw-select" aria-label={t('dform.type', { n: i + 1 }, `Answer type for question ${i + 1}`)} value={f.type} disabled={off} onChange={(e) => patch(i, { type: e.target.value as DecisionField['type'] })}>
                {DECISION_FIELD_TYPES.map((ty) => (
                  <option key={ty} value={ty}>
                    {t(`dform.t.${ty}`, null, TYPE_LABELS[ty])}
                  </option>
                ))}
              </select>
              <label className="kwwb-dform-req">
                <input type="checkbox" checked={!!f.props?.required} disabled={off} onChange={(e) => patch(i, {}, { required: e.target.checked })} />
                {t('dform.required')}
              </label>
              <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" aria-label={t('dform.remove', { n: i + 1 }, `Remove question ${i + 1}`)} disabled={off} onClick={() => set(fields.filter((_, k) => k !== i))}>
                <Icon name="x" className="kw-i-sm" />
              </button>
              {f.type === 'select' || f.type === 'radio' ? (
                <input
                  className="kw-input kwwb-dform-opts"
                  aria-label={t('dform.options', { n: i + 1 }, `Options for question ${i + 1}, separated by commas`)}
                  placeholder={t('dform.optionsPh')}
                  defaultValue={optionsText(f)}
                  disabled={off}
                  onBlur={(e) => patch(i, {}, { options: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })}
                />
              ) : null}
              <code className="kwwb-dform-name" title={t('dform.nameTip')}>
                values.{f.name}
              </code>
            </div>
          ))}
          {!off && fields.length < 30 ? (
            <button type="button" className="kwwb-linkbtn" onClick={add}>
              <Icon name="plus" className="kw-i-sm" />
              {t('dform.add')}
            </button>
          ) : null}
        </div>
      )}
    </FieldWrapper>
  );
}

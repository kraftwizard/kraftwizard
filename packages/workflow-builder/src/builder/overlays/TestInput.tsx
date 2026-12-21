import { useId, useMemo, useRef, useState } from 'react';
import { KraftFormProvider, FormRenderer, type FormHandle, type FormSchema } from '@kraftwizard/forms-core';
import { sampleDecisionValues, schemaIssues, type DecisionForm } from '@kraftwizard/workflow-core';
import { useBuilder, useEditor, useUi } from '../context';
import { formTestInput, outputSchemaOf, startForm } from '../inspector/data';
import { registerInspectorFields } from '../inspector/fields';
import { Pop } from './Pop';

registerInspectorFields();

const pretty = (v: unknown) => JSON.stringify(v ?? {}, null, 2);
const REQUIRED = ': is required';
const SHOWN = 6;

/** The input test runs start with: the manual start's input form when it has one, else JSON. */
export function TestInput() {
  const definition = useEditor((s) => s.definition);
  const form = startForm(definition);
  return form ? <FormInput form={form} /> : <JsonInput />;
}

/**
 * A manual start's input form, drawn by the form renderer as the decision
 * dialog draws an approval's: the answers are the test input, and
 * the renderer checks them as the runtime will.
 */
function FormInput({ form }: { form: DecisionForm }) {
  const { t, ui, props, actions } = useBuilder();
  const id = useId();
  const ref = useRef<FormHandle>(null);
  const current = useUi((s) => s.testInput);
  const edited = current !== (props.sampleInput ?? null);
  const schema = useMemo<FormSchema>(() => ({ id: form.id ?? 'start', version: form.version ?? '1', fields: form.fields as FormSchema['fields'] }), [form]);
  // What the last test run used, else answers that pass the form.
  const initial = useMemo(() => ({ ...sampleDecisionValues(form), ...(current && typeof current === 'object' && !Array.isArray(current) ? current : {}) }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const apply = (values: Record<string, unknown>) => {
    ui.set({ testInput: values, overlay: null });
    actions.call('onSampleInputChange', props.onSampleInputChange, values);
    actions.toast(t('input.applied'));
  };
  const reset = () => {
    ui.set({ testInput: props.sampleInput ?? null, overlay: null });
    actions.call('onSampleInputChange', props.onSampleInputChange, null);
  };
  return (
    <Pop title={t('input.title')} icon="braces" width={420}>
      <div className="kwwb-pop-body">
        <p id={`${id}-sub`}>{t('input.formSub', null, 'Test runs start with these answers to the trigger’s input form.')}</p>
        <div className="kwwb-form" aria-describedby={`${id}-sub`}>
          {/* The renderer's own submit shows every field's errors, and calls apply only when the answers pass. */}
          <KraftFormProvider schema={schema} initialValues={initial} formRef={ref} idPrefix={`kwwb-start${id.replace(/:/g, '')}-`} locale={t.locale} rootClassName="kwwb-form-root" handlers={{ onSubmit: apply }}>
            <FormRenderer asForm={false} className="kwf-form" />
          </KraftFormProvider>
        </div>
        <div className="kwwb-pop-actions">
          <button type="button" className="kw-btn kw-btn-sm" onClick={reset} disabled={!edited}>
            {t('input.reset')}
          </button>
          <button type="button" className="kw-btn kw-btn-primary kw-btn-sm" onClick={() => void ref.current?.submit()}>
            {t('input.apply')}
          </button>
        </div>
      </div>
    </Pop>
  );
}

/** The input as JSON, checked against what the trigger sends. */
function JsonInput() {
  const { t, ui, props, actions, registry } = useBuilder();
  const id = useId();
  const current = useUi((s) => s.testInput);
  const definition = useEditor((s) => s.definition);
  // Without input from the host, a form trigger's is generated from its form (MAP-06).
  const [text, setText] = useState(() => pretty(current ?? props.sampleInput ?? formTestInput(definition, registry, props.formSchema)));
  const edited = current !== (props.sampleInput ?? null);

  let error: string | null = null;
  let parsed: unknown = undefined;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    error = t('input.bad', { msg: (e as Error).message });
  }
  // Checked against what the trigger sends (its form's fields for a form trigger). Only a warning: partial input still tests what it reaches (TST-05).
  const trigger = definition.nodes.find((n) => registry.get(n.type)?.trigger);
  const issues = error || !trigger ? [] : schemaIssues(outputSchemaOf(trigger, registry, props.formSchema), parsed).map((i) => i.replace(/^output(?=[:[])/, t('io.payload', null, 'test input')));
  const missing = issues.filter((i) => i.endsWith(REQUIRED)).map((i) => i.slice(0, -REQUIRED.length));
  const lines = [...(missing.length ? [t('input.missing', { fields: missing.join(', ') }, 'Missing fields the trigger expects: {fields}')] : []), ...issues.filter((i) => !i.endsWith(REQUIRED))];

  const source = edited ? t('input.edited') : props.sampleInput !== undefined ? t('input.fromHost') : '';
  const apply = () => {
    if (error) return;
    ui.set({ testInput: parsed, overlay: null });
    actions.call('onSampleInputChange', props.onSampleInputChange, parsed);
    actions.toast(t('input.applied'));
  };
  const reset = () => {
    ui.set({ testInput: props.sampleInput ?? null, overlay: null });
    actions.call('onSampleInputChange', props.onSampleInputChange, null);
  };

  return (
    <Pop title={t('input.title')} icon="braces" width={420}>
      <div className="kwwb-pop-body">
        <p id={`${id}-sub`}>{t('input.sub', { source }).trim()}</p>
        <textarea
          className="kw-input kw-mono kwwb-json"
          rows={10}
          spellCheck={false}
          data-autofocus
          aria-label={t('input.title')}
          aria-describedby={`${id}-sub ${id}-msg`}
          aria-invalid={!!error}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div id={`${id}-msg`} className={`kwwb-json-msg${error ? ' is-bad' : lines.length ? ' is-warn' : ''}`} role="status">
          {error ??
            (lines.length ? (
              <>
                {t('input.unfit', null, 'This doesn’t match what the trigger sends. You can still use it to test.')}
                <ul>
                  {lines.slice(0, SHOWN).map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                  {lines.length > SHOWN ? <li>{t('input.more', { n: lines.length - SHOWN }, '…and {n} more')}</li> : null}
                </ul>
              </>
            ) : null)}
        </div>
        <div className="kwwb-pop-actions">
          <button type="button" className="kw-btn kw-btn-sm" onClick={reset} disabled={!edited}>
            {t('input.reset')}
          </button>
          <button type="button" className="kw-btn kw-btn-primary kw-btn-sm" onClick={apply} disabled={!!error}>
            {t('input.apply')}
          </button>
        </div>
      </div>
    </Pop>
  );
}

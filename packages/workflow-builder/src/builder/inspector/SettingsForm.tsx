/**
 * A step's settings, drawn by the MIT forms renderer from the manifest
 *. Every change becomes `updateSettings` with the field's name as
 * the coalesce key, so typing into one field is one undo step. Changes made
 * elsewhere — undo, redo, a pasted definition — load into the form.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useIsoLayoutEffect } from '../../ui/layout';
import { KraftFormProvider, FormRenderer, type FormHandle, type FormSchema } from '@kraftwizard/forms-core';
import type { StepManifest, WorkflowNode } from '@kraftwizard/workflow-core';
import { useBuilder, useUi } from '../context';
import { formFields, registerInspectorFields } from './fields';
import { useStep } from './state';
import { Later, later } from '../lazy';

const HookUrl = later(() => import('./HookUrl').then((m) => m.HookUrl));

registerInspectorFields();

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

function initialValues(manifest: StepManifest | undefined, settings: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of manifest?.settings ?? []) if (f.defaultValue !== undefined) out[f.name] = f.defaultValue;
  return { ...out, ...settings };
}

/** The DOM id prefix of a step's settings fields, so a field can be found by name. */
export const fieldIdPrefix = (uid: string, nodeId: string) => `kwwb-${uid}-${nodeId.replace(/[^\w-]/g, '_')}-`;

export function SettingsForm({ node, manifest }: { node: WorkflowNode; manifest: StepManifest | undefined }) {
  const { actions, store, props, t, uid } = useBuilder();
  const { locked } = useStep();
  const hasConnections = !!props.connections;
  const formRef = useRef<FormHandle>(null);
  const emitted = useRef(node.settings);
  const last = useRef<Record<string, unknown> | null>(null);
  const quiet = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const prefix = fieldIdPrefix(uid, node.id);

  // The settings as they were when the step was opened decide extra select options only.
  const opened = useRef(node.settings);
  // The address your app gives the webhook trigger stands in for its path, and settings your app fills are hidden.
  const url = node.type === 'trigger.webhook' ? props.webhookUrl?.({ workflowId: store.getState().definition.id, stepId: node.id, ...(props.context ? { context: props.context } : {}) }) : null;
  const hidden = [...(props.hiddenSettings?.[node.type] ?? []), ...(props.webhookUrl && node.type === 'trigger.webhook' ? ['path'] : [])].join('\u0000');
  const fields = useMemo(
    () => formFields(manifest, { locked, locale: t.locale, t, hasConnections, settings: opened.current ?? {} }).filter((f) => !hidden.split('\u0000').includes(String(f.name))),
    [manifest, locked, t, hasConnections, hidden]
  );
  const schema = useMemo<FormSchema>(() => ({ id: `kwwb-step-${node.id}`, version: '1', fields, settings: { validateOnChange: true } }), [fields, node.id]);
  const initial = useMemo(() => initialValues(manifest, node.settings ?? {}), []); // eslint-disable-line react-hooks/exhaustive-deps

  useIsoLayoutEffect(() => {
    last.current = formRef.current?.getValues() ?? null;
  }, [schema]);

  // Undo, redo and other edits from outside the form load into it.
  useEffect(() => {
    if (node.settings === emitted.current) return;
    emitted.current = node.settings;
    quiet.current = true;
    try {
      formRef.current?.reset(initialValues(manifest, node.settings ?? {}));
      last.current = formRef.current?.getValues() ?? null;
    } finally {
      quiet.current = false;
    }
  }, [node.settings, manifest]);

  const onChange = (values: Record<string, unknown>) => {
    if (quiet.current || locked) return;
    const prev = last.current ?? {};
    last.current = values;
    const changed = Object.keys(values).filter((k) => !same(values[k], prev[k]));
    if (!changed.length) return;
    const cur = store.getState().definition.nodes.find((n) => n.id === node.id)?.settings ?? {};
    const next = { ...cur };
    for (const k of changed) next[k] = values[k];
    emitted.current = next;
    actions.updateSettings(node.id, next, changed.length === 1 ? changed[0] : changed.sort().join('+'));
  };

  // "Show" in the problems list: scroll to the field and focus it.
  const focus = useUi((s) => s.focusField);
  useEffect(() => {
    if (!focus || focus.nodeId !== node.id) return;
    const f = manifest?.settings.find((x) => x.name === focus.field);
    if (!f) return;
    const frame = requestAnimationFrame(() => {
      const el = box.current?.ownerDocument.getElementById(`${prefix}${f.id}`);
      if (!el) return;
      const target = el.matches('input, select, textarea, button') ? el : (el.querySelector<HTMLElement>('input, select, textarea, button') ?? el);
      target.focus({ preventScroll: true });
      target.scrollIntoView?.({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus, node.id, manifest, prefix]);

  return (
    <div className="kwwb-form" ref={box} data-role="settings-form">
      {url ? (
        <Later>
          <HookUrl id={`${prefix}hook-url`} url={url} />
        </Later>
      ) : null}
      <KraftFormProvider
        schema={schema}
        initialValues={initial}
        formRef={formRef}
        idPrefix={prefix}
        locale={t.locale}
        handlers={{ onChange }}
        rootClassName="kwwb-form-root"
      >
        <FormRenderer asForm={false} className="kwf-form kwwb-fields" />
      </KraftFormProvider>
    </div>
  );
}

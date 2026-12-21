/**
 * @kraftwizard/workflow-builder/element — the editor, run list and run
 * inspector as custom elements, for Vue, Angular and plain JavaScript hosts
 *. React and React DOM are still peers: the elements render with them.
 */
import type { ComponentType } from 'react';
import { canonicalJson } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '../builder/WorkflowBuilder';
import type { WorkflowBuilderHandle, WorkflowBuilderProps } from '../builder/types';
import { RunInspector } from '../runs/RunInspector';
import { RunList } from '../runs/RunList';
import type { RunInspectorHandle, RunInspectorProps, RunListHandle, RunListProps } from '../runs/types';
import { elementClass, eventName, type AttributeSpec, type ElementSpec } from './define';

export { eventName };

// Every prop and handle method, checked against the components' types: adding one there fails here until it is listed.
const BUILDER_PROPS = {
  definition: 1, licenseKey: 1, chrome: 1, height: 1, theme: 1, accent: 1, wheel: 1, className: 1, registry: 1, allowedSteps: 1, permissions: 1,
  readOnly: 1, features: 1, toolbar: 1, locale: 1, messages: 1, dir: 1, sampleInput: 1, sampleLabel: 1, showRunPanel: 1, handlers: 1, samples: 1,
  onTestRun: 1, onSampleInputChange: 1, onContinueTestRun: 1, requireTestCases: 1, revision: 1, onSave: 1, saveTimeout: 1, onSaveError: 1, onPublish: 1, changeDebounce: 1, onBeforeDelete: 1,
  inFlight: 1, onDirtyChange: 1, onChange: 1, versions: 1, onRestoreVersion: 1, onActivateVersion: 1, onDeactivateVersion: 1, environments: 1,
  environment: 1, onPromote: 1, templates: 1, snippets: 1, onSaveSnippet: 1, dataSources: 1, formSchema: 1, connections: 1, onRequestConnection: 1, webhookUrl: 1, hiddenSettings: 1, context: 1, env: 1, secrets: 1, collab: 1, sensitive: 1, workflowFields: 1,
  validate: 1, onSelect: 1, onValidate: 1, onError: 1, onOpenDocs: 1, onEvent: 1, model: 1,
} satisfies Record<keyof WorkflowBuilderProps, 1>;
const BUILDER_METHODS = {
  getDefinition: 1, setDefinition: 1, applyDefinition: 1, testRun: 1, fit: 1, validate: 1, select: 1, focus: 1, isDirty: 1, markSaved: 1, setRevision: 1, save: 1,
  publish: 1, setTestInput: 1, reloadVersions: 1, undo: 1, redo: 1, canUndo: 1, canRedo: 1, getSelection: 1, getViewport: 1, setViewport: 1,
  addStep: 1, updateStep: 1, removeStep: 1, connectionReady: 1,
} satisfies Record<keyof WorkflowBuilderHandle, 1>;

const LIST_PROPS = {
  load: 1, subscribe: 1, onOpen: 1, permissions: 1, context: 1, selectedId: 1, filters: 1, versions: 1, height: 1, theme: 1, accent: 1, className: 1, locale: 1, messages: 1,
  dir: 1, registry: 1, onError: 1,
} satisfies Record<keyof RunListProps, 1>;
const LIST_METHODS = { reload: 1, select: 1 } satisfies Record<keyof RunListHandle, 1>;

const INSPECTOR_PROPS = {
  run: 1, definition: 1, events: 1, stepId: 1, height: 1, theme: 1, accent: 1, className: 1, licenseKey: 1, locale: 1, messages: 1, dir: 1,
  sensitive: 1, registry: 1, permissions: 1, wheel: 1, subscribe: 1, model: 1, onRetry: 1, onSkip: 1, onRerun: 1, onCancel: 1, onPause: 1, onResume: 1,
  onDecide: 1, onUseInput: 1, onSelect: 1, onOpenRun: 1, onError: 1, context: 1, loadOutput: 1,
} satisfies Record<keyof RunInspectorProps, 1>;
const INSPECTOR_METHODS = { select: 1, setRun: 1, fit: 1, exportRun: 1 } satisfies Record<keyof RunInspectorHandle, 1>;

const text = (prop: string): AttributeSpec => ({ prop, type: 'string' });
const flag = (prop: string): AttributeSpec => ({ prop, type: 'boolean' });
const size: AttributeSpec = { prop: 'height', type: 'size' };
const LOOK = { height: size, theme: text('theme'), accent: text('accent'), locale: text('locale'), dir: text('dir') };

const SPECS: Record<'builder' | 'list' | 'inspector', ElementSpec> = {
  builder: {
    props: Object.keys(BUILDER_PROPS),
    methods: Object.keys(BUILDER_METHODS),
    // The editor reads `definition` once; a new one set on the element replaces the workflow, as `setDefinition` does.
    // One equal to the editor's own is a two-way binding handing back a change, and keeps undo and unsaved changes (G-20).
    // `kw-change`'s detail is the definition, as v-model and [(definition)] need; the source is the `onChange` property's.
    details: { onChange: ([definition]) => definition },
    later: { definition: (h, value) => void (value !== h.getDefinition() && canonicalJson(value) !== canonicalJson(h.getDefinition()) && h.setDefinition(value)) },
    attributes: {
      ...LOOK,
      'license-key': text('licenseKey'),
      chrome: text('chrome'),
      wheel: text('wheel'),
      'read-only': flag('readOnly'),
      'sample-label': text('sampleLabel'),
      'show-run-panel': flag('showRunPanel'),
      'require-test-cases': flag('requireTestCases'),
      environment: text('environment'),
    },
  },
  list: { props: Object.keys(LIST_PROPS), methods: Object.keys(LIST_METHODS), attributes: { ...LOOK, 'selected-id': text('selectedId') } },
  inspector: {
    props: Object.keys(INSPECTOR_PROPS),
    methods: Object.keys(INSPECTOR_METHODS),
    attributes: { ...LOOK, 'license-key': text('licenseKey'), 'step-id': text('stepId'), wheel: text('wheel') },
  },
};

/** `<kw-workflow-builder>`: every `WorkflowBuilder` prop as a property, and its handle's methods. */
export type WorkflowBuilderElement = HTMLElement & Omit<Partial<WorkflowBuilderProps>, 'className' | 'dir' | 'validate'> & Omit<WorkflowBuilderHandle, 'focus' | 'validate'> & {
  /** Set it to pass the `validate` prop; call it to run the handle's `validate()`. */
  validate: WorkflowBuilderHandle['validate'] & WorkflowBuilderProps['validate'];
};
/** `<kw-run-list>`: every `RunList` prop as a property, and its handle's methods. */
export type RunListElement = HTMLElement & Omit<Partial<RunListProps>, 'className' | 'dir'> & RunListHandle;
/** `<kw-run-inspector>`: every `RunInspector` prop as a property, and its handle's methods. */
export type RunInspectorElement = HTMLElement & Omit<Partial<RunInspectorProps>, 'className' | 'dir'> & RunInspectorHandle;

/** Options for {@link defineWorkflowElements}. */
export interface DefineOptions {
  /** The tag prefix: `kw` gives `<kw-workflow-builder>`, `<kw-run-list>` and `<kw-run-inspector>`. */
  prefix?: string;
}

/**
 * Registers the elements. Safe to call more than once, and on the server,
 * where it does nothing. Returns the tag names.
 */
export function defineWorkflowElements(options: DefineOptions = {}): { builder: string; runList: string; runInspector: string } {
  const prefix = options.prefix ?? 'kw';
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(prefix)) throw new Error(`[KraftWizard] "${prefix}" isn't a valid custom element prefix.`);
  const tags = { builder: `${prefix}-workflow-builder`, runList: `${prefix}-run-list`, runInspector: `${prefix}-run-inspector` };
  if (typeof customElements === 'undefined') return tags;
  const define = (tag: string, component: unknown, spec: ElementSpec) => {
    if (!customElements.get(tag)) customElements.define(tag, elementClass(component as ComponentType<Record<string, unknown>>, spec));
  };
  define(tags.builder, WorkflowBuilder, SPECS.builder);
  define(tags.runList, RunList, SPECS.list);
  define(tags.runInspector, RunInspector, SPECS.inspector);
  return tags;
}

/** The DOM event each callback prop also fires, e.g. `onSave` → `kw-save`. */
export const ELEMENT_EVENTS: Readonly<Record<'builder' | 'runList' | 'runInspector', readonly string[]>> = {
  builder: SPECS.builder.props.filter((p) => /^on[A-Z]/.test(p)).map(eventName),
  runList: SPECS.list.props.filter((p) => /^on[A-Z]/.test(p)).map(eventName),
  runInspector: SPECS.inspector.props.filter((p) => /^on[A-Z]/.test(p)).map(eventName),
};

declare global {
  interface HTMLElementTagNameMap {
    'kw-workflow-builder': WorkflowBuilderElement;
    'kw-run-list': RunListElement;
    'kw-run-inspector': RunInspectorElement;
  }
}

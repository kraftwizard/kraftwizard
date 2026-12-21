import React, { memo, useMemo, useEffect, useCallback, useRef, useState } from 'react';
import { PortalContainerProvider, useKraftFormContext, useFormStore } from '../context';
import { useStore } from 'zustand';
import { useStoreWithEqualityFn } from 'zustand/traditional';
import { shallow } from 'zustand/shallow';
import type { FieldDefinition, FieldActionsSpec } from '../types/schema';
import type { FieldComponentProps, FormStore } from '../types';
import { resolveFieldState, type FieldState } from '../engine/effectiveField';
import { evaluateFieldConditions } from '../engine/conditionalEngine';
import { resolveDefaultValue } from '../registry';
import { executeAction, executeDebouncedAction } from '../engine/actionsEngine';
import type { ActionContext, FieldAction } from '../engine/actionsEngine';
import {
  groupFieldsByRow,
  isExplicitRow,
  getFieldWidthStyle,
  getRowStyle,
  getFieldStyleOverrides,
} from './layout';
import { buildRefToIdMap, buildRefToKeyMap, getFieldKey, walkFields } from '../utils/fieldKey';
import { getIn, overlaySections, readOwn } from '../utils/valuePath';
import { useRenderMode } from './RenderModeContext';
import { SectionScopeContext, useSectionScope, type SectionScope } from './SectionScope';
import { RenderBoundary } from './RenderBoundary';
import { useT } from '../hooks/useT';
import { isDevelopment } from '../utils/env';
import { isSensitiveField } from '../utils/sensitiveValues';
import { safeSchemaClassName, safeSchemaStyle } from '../security/style';

/**
 * Props for FormRenderer component
 */
export interface FormRendererProps {
  /** Override fields to render (defaults to schema.fields) */
  fields?: FieldDefinition[];
  /** Custom class name for the form wrapper */
  className?: string;
  /** Render form element or just fields */
  asForm?: boolean;
  /**
   * Take over the native submit (if asForm is true): the handler receives the
   * DOM event, and the form is neither validated nor submitted. For the
   * values of a valid form, use `handlers.onSubmit` on the provider.
   */
  onSubmit?: (e: React.FormEvent) => void;
  /**
   * Draw a Submit button after the fields when the form has inputs and no
   * field submits it — no submit button, no wizard. `true` labels it with the
   * locale's "Submit"; a string labels it with that. Off by default here;
   * `<KraftForm>` turns it on.
   */
  submitLabel?: string | boolean;
  /**
   * Rendered inside the form and its provider, before the fields: a notice,
   * a hidden field of the host's own. Hooks such as `useKraftForm` work in it.
   */
  beforeFields?: React.ReactNode;
  /**
   * Rendered inside the form and its provider, after the fields and before
   * the Submit button `submitLabel` draws: a bot check, a status line.
   */
  afterFields?: React.ReactNode;
}

/**
 * FormRenderer Component
 * Renders the form fields from the schema using registered components
 */
export const FormRenderer = memo(function FormRenderer({
  fields: overrideFields,
  className = 'kwf-form',
  asForm = true,
  onSubmit,
  submitLabel = false,
  beforeFields,
  afterFields,
}: FormRendererProps) {
  const { schema, debug, registry } = useKraftFormContext();
  const { mode } = useRenderMode();
  const store = useFormStore();

  const fields = overrideFields ?? schema.fields;

  // Get submit action from store
  const submitForm = useStore(store, (s) => s.submit);
  const resetForm = useStore(store, (s) => s.reset);
  const submitCount = useStore(store, (s) => s.submitCount);
  const isSubmitting = useStore(store, (s) => s.isSubmitting);
  // Errors the user can see: one on a hidden field, or on a key no field
  // holds, said "needs attention" with nothing to attend to (F-13).
  const errorCount = useStore(store, (s) => s.visibleErrorCount());
  const t = useT();
  const rootRef = useRef<HTMLDivElement & HTMLFormElement>(null);
  const [formPortal, setFormPortal] = useState<HTMLElement | null>(null);

  /**
   * After a failed submit, take the user to the problem.
   *
   * A blocked submit used to do nothing visible when the offending field was
   * off-screen, in a collapsed panel, an inactive tab or a closed modal. The
   * containers reveal themselves (see `useDescendantHasError`); once they
   * have rendered, focus and scroll to the first invalid control, and say
   * how many need attention.
   */
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    if (mode !== 'runtime' || submitCount === 0 || isSubmitting || errorCount === 0) {
      if (errorCount === 0) setAnnouncement('');
      return;
    }
    const message =
      errorCount === 1
        ? t('ui.fieldNeedsAttention', '1 field needs attention')
        : t('ui.fieldsNeedAttention', `${errorCount} fields need attention`, { count: errorCount });
    // A live region reads out a change. The same count after a second failed
    // submit was the same text, so nothing was said; alternate submits end
    // in an invisible space, so the text changes every time.
    setAnnouncement(submitCount % 2 === 0 ? `${message}\u00a0` : message);
    /**
     * Focus and scroll to the first invalid control; whether focus is on it
     * now. A collapsed panel keeps its fields in the page, hidden, and a
     * hidden control takes no focus: found before the panel opened, it was
     * taken for done, and focus went nowhere.
     */
    const focusFirstInvalid = (): boolean => {
      const invalid = rootRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (!invalid) return false;
      // A checkbox group, a repeater, a table or a matrix marks its
      // container invalid, and a container cannot take focus: focus went
      // nowhere. Its first control takes it instead.
      const target = invalid.matches(FOCUSABLE) ? invalid : invalid.querySelector<HTMLElement>(FOCUSABLE) ?? invalid;
      target.focus({ preventScroll: true });
      const focused = document.activeElement;
      if (focused !== target && !target.contains(focused)) return false;
      const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView?.({ block: 'center', behavior: still ? 'auto' : 'smooth' });
      return true;
    };
    // Two frames: one for containers to open, one for their content to lay
    // out. A container opens by its own state update, which a busy page can
    // commit later than that — then the invalid control wasn't there yet, or
    // was there but hidden, and focus went nowhere. Until it takes focus,
    // watch the form: a control appearing, or a container's state or
    // visibility changing.
    let second = 0;
    let observer: MutationObserver | undefined;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const stopWatching = () => {
      observer?.disconnect();
      observer = undefined;
      if (giveUp !== undefined) clearTimeout(giveUp);
      document.removeEventListener('focusin', stopWatching, true);
    };
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (focusFirstInvalid() || !rootRef.current || typeof MutationObserver === 'undefined') return;
        observer = new MutationObserver(() => {
          if (focusFirstInvalid()) stopWatching();
        });
        observer.observe(rootRef.current, { subtree: true, childList: true, attributes: true });
        // Not for ever: an error that never renders (a field without a
        // control) leaves nothing to wait for. And not once the respondent
        // has put focus somewhere themselves — taking it back would be
        // snatching it; a focus that doesn't land fires no focusin.
        giveUp = setTimeout(stopWatching, REVEAL_WAIT_MS);
        document.addEventListener('focusin', stopWatching, true);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      stopWatching();
    };
    // Only on a completed submit attempt — not on every error change while
    // the user fixes fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitCount, isSubmitting]);

  // Handle form submission
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSubmit) {
      onSubmit(e);
    } else {
      // A failure has been reported through onError and `submitError`; left
      // uncaught it became an unhandled rejection as well.
      submitForm().catch(() => {});
    }
  };

  // A schema with no submit button left the user no way to send the form;
  // every host had to add one, and check for a schema's own first.
  const defaultSubmit = useMemo((): FieldDefinition | null => {
    if (!submitLabel || !asForm || mode === 'design') return null;
    let inputs = false;
    let submits = false;
    walkFields(fields, (field) => {
      const descriptor = registry.get(field.type);
      if (!descriptor) return;
      if (descriptor.isInput !== false) inputs = true;
      if (descriptor.submitsForm?.({ ...descriptor.defaultProps, ...field.props })) submits = true;
    });
    if (!inputs || submits) return null;
    const label = typeof submitLabel === 'string' ? submitLabel : t('common.submit', 'Submit');
    return { id: DEFAULT_SUBMIT_ID, type: 'button', props: { label, buttonType: 'submit', variant: 'primary' } };
  }, [submitLabel, asForm, mode, fields, registry, t]);

  const { header, footer, number, revision, issued } = schema.document ?? {};
  const facts = [
    number && `${t('ui.documentNumber', 'Document no.')} ${number}`,
    revision && `${t('ui.revision', 'Revision')} ${revision}`,
    issued && `${t('ui.issued', 'Issued')} ${issued}`,
  ].filter(Boolean);

  const renderedFields = (
    <>
      {header || facts.length ? (
        <header className="kwf-document-header">
          {header ? <p className="kwf-document-title">{header}</p> : null}
          {facts.length ? <p className="kwf-document-facts">{facts.join(' · ')}</p> : null}
        </header>
      ) : null}
      {beforeFields}
      <FieldRows fields={fields} basePath={EMPTY_PATH} />
      {afterFields}
      {defaultSubmit ? (
        registry.get('button') ? (
          <div className="kwf-form-submit">
            <FieldRenderer field={defaultSubmit} />
          </div>
        ) : (
          // Core alone, with no components registered: a plain button.
          <div className="kwf-form-submit">
            <button type="submit" className="kwf-button kwf-button-primary" disabled={isSubmitting}>
              {String(defaultSubmit.props?.label)}
            </button>
          </div>
        )
      ) : null}
      {footer ? <footer className="kwf-document-footer">{footer}</footer> : null}
    </>
  );

  if (debug) {
    console.log('[KraftWizard] Rendering form with fields:', fields);
  }

  // In design mode the real components render, but must not swallow the
  // clicks that select them. `kwf-design-mode` makes their inner controls
  // pointer-inert via CSS so events reach the builder's chrome instead.
  const rootClassName = mode === 'design' ? `${className} kwf-design-mode` : className;

  const status = (
    <div role="status" aria-live="polite" style={VISUALLY_HIDDEN}>
      {announcement}
    </div>
  );

  if (asForm) {
    return (
      <form
        ref={rootRef}
        className={rootClassName}
        onSubmit={handleSubmit}
        // A `type="reset"` button fires the native reset, which knows nothing
        // about the store: every input is controlled, so the form kept its
        // values. Reset the store instead.
        onReset={(e) => {
          e.preventDefault();
          resetForm();
        }}
        noValidate
      >
        {/* Popups — a modal's dialog above all — render inside the form, so
            a submit or reset button in a dialog has the form as its owner,
            Enter submits from its inputs, and the search for the first
            invalid field after a failed submit reaches into it. Portalled
            beside the form, a modal's Save button did nothing. */}
        <PortalContainerProvider node={formPortal}>{renderedFields}</PortalContainerProvider>
        {status}
        <div ref={setFormPortal} data-kwf-portal="" />
      </form>
    );
  }

  return (
    <div ref={rootRef} className={rootClassName}>
      {renderedFields}
      {status}
    </div>
  );
});

/** The id of the Submit button `submitLabel` draws, chosen not to meet a schema's own. */
const DEFAULT_SUBMIT_ID = '__kwf-submit';

/** Unregistered types already reported in development. */
const warnedUnknown = new Set<string>();

/** How long a failed submit waits for a container to reveal its invalid control. */
const REVEAL_WAIT_MS = 3000;

/** What can take focus, for moving it into an invalid container. */
const FOCUSABLE =
  'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/** Present to screen readers, invisible on screen. */
const VISUALLY_HIDDEN: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

/** Stable identity so the default `basePath` never re-triggers memoisation. */
const EMPTY_PATH: number[] = [];

/**
 * Lays a list of fields out in rows.
 *
 * Used for the top level *and* for every container's children, so `columnSpan`
 * means the same thing wherever a field sits. Previously only the top level was
 * grouped and container children were mapped straight to `FieldRenderer`, so a
 * 7/5 pair inside a Panel silently stacked full-width — the property was
 * editable in the designer and simply ignored at render time.
 */
const FieldRows = memo(function FieldRows({
  fields,
  basePath,
}: {
  fields: FieldDefinition[];
  basePath: number[];
}) {
  const { registry, resolveRef: formResolveRef } = useKraftFormContext();
  const store = useFormStore();
  const scope = useSectionScope();
  const { mode } = useRenderMode();
  const resolveRef = scope ? scope.resolveRef : formResolveRef;

  // Fields a condition hides are left out before rows are formed: grouped
  // first, a hidden field left an empty row with its margin, or a gap in a
  // grid row beside its neighbour. The design canvas shows every field. Only
  // the set of hidden ids is subscribed to, so typing re-renders no rows.
  const selectHidden = useCallback(
    (s: FormStore) => {
      if (mode === 'design') return '';
      // Hidden fields read as empty, as the store reads them (F-04).
      const values = scope ? overlaySections(s.conditionValues(), scope.path) : s.conditionValues();
      return fields
        .filter((field) => field.conditions?.length && !evaluateFieldConditions(field.conditions, values, resolveRef).visible)
        .map((field) => field.id)
        .join('\n');
    },
    [fields, mode, scope, resolveRef]
  );
  const hidden = useStore(store, selectHidden);
  const shown = useMemo(() => {
    if (!hidden) return fields;
    const ids = new Set(hidden.split('\n'));
    return fields.filter((field) => !ids.has(field.id));
  }, [fields, hidden]);

  // The shared layout helpers keep the renderer, the builder canvas, the
  // preview and the PDF exporter in agreement.
  const groupedFields = useMemo(() => groupFieldsByRow(shown), [shown]);

  /**
   * An inline-label control (checkbox, switch) sharing a row with fields whose
   * labels sit *above* them should line up with those fields' inputs. Left as
   * is, the switch sat level with its neighbour's label — 33px above the input
   * it belongs beside. The cell class adds the label's height above it.
   */
  const alignControl = (row: FieldDefinition[], field: FieldDefinition): boolean => {
    if (row.length < 2 || registry.get(field.type)?.labelPlacement !== 'inline') return false;
    return row.some((other) => {
      const d = registry.get(other.type);
      return other !== field && d?.isInput !== false && d?.labelPlacement !== 'inline';
    });
  };

  // Grouping reorders fields, so a field's position in its row is not its
  // position in the schema. Resolve the original index once rather than
  // calling `fields.indexOf` per field, which was quadratic.
  const indexOfField = useMemo(() => {
    const map = new Map<string, number>();
    fields.forEach((field, index) => map.set(field.id, index));
    return map;
  }, [fields]);

  return (
    <>
      {groupedFields.map((row) => {
        const explicit = isExplicitRow(row);

        return (
          <div
            // By the row's first field, so a row appearing above does not
            // hand every row below a different element.
            key={row[0].id}
            className={explicit ? 'kwf-form-row' : 'kwf-form-row-auto'}
            style={getRowStyle(explicit)}
          >
            {row.map((field) => (
              <div
                key={field.id}
                style={getFieldWidthStyle(field, explicit)}
                className={alignControl(row, field) ? 'kwf-form-cell--align-control' : undefined}
              >
                <FieldRenderer
                  field={field}
                  path={[...basePath, indexOfField.get(field.id) ?? 0]}
                />
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
});

/**
 * Props for FieldRenderer component
 */
interface FieldRendererProps {
  field: FieldDefinition;
  /**
   * Index path from the schema root, e.g. `[2, 0]`. Passed to `decorateField`
   * so the builder can address nested fields for selection and reordering
   * without re-walking the tree.
   */
  path?: number[];
}

/**
 * FieldRenderer Component
 * Renders a single field using the registered component
 * Handles conditional logic, lifecycle, and computed values
 */
/**
 * Whether two resolved states draw the same field. Each field works out its
 * state on every change to the form, but re-renders only when its own
 * outcome moves.
 */
function sameFieldState(a: FieldState, b: FieldState): boolean {
  return a.visible === b.visible && a.disabled === b.disabled && shallow(a.props, b.props);
}

/**
 * Fields re-render for their own reasons only. A parent passes `path` as a
 * fresh array on every render, which defeated `memo` by itself.
 */
function sameRendererProps(a: FieldRendererProps, b: FieldRendererProps): boolean {
  const pa = a.path ?? [];
  const pb = b.path ?? [];
  return a.field === b.field && pa.length === pb.length && pa.every((step, i) => step === pb[i]);
}

const FieldRenderer = memo(function FieldRenderer({ field, path = [] }: FieldRendererProps) {
  const {
    schema,
    registry,
    debug,
    resolveRef: formResolveRef,
    actionRegistry,
    reportRenderError,
    idPrefix,
    domId: formDomId,
    trustSchemaStyles,
  } = useKraftFormContext();
  const { decorateField, mode } = useRenderMode();
  const store = useFormStore();
  // Set while rendering an embedded form's section; `null` at the top level.
  const scope = useSectionScope();

  // Values are keyed by `name ?? id` so submitted payloads carry meaningful
  // keys instead of generated ids like `text-1738169400123`. Inside an
  // embedded form the key is the section's, `billing.street`.
  const localKey = getFieldKey(field);
  const fieldKey = scope ? `${scope.key}.${localKey}` : localKey;
  const resolveRef = scope ? scope.resolveRef : formResolveRef;

  const entry = registry.get(field.type);

  // The field as its conditions leave it — visible, disabled, the props a
  // rule sets — read exactly as the store reads it for validation. Worked out
  // from the whole form on every change, but the field re-renders only when
  // the outcome changes: it used to subscribe to every value, so a keystroke
  // anywhere re-rendered every field. Inside a section, the section's own
  // fields are laid over the values, so its conditions name their siblings by
  // their own keys.
  const selectFieldState = useCallback(
    (s: FormStore) =>
      resolveFieldState(field, scope ? overlaySections(s.conditionValues(), scope.path) : s.conditionValues(), resolveRef, entry),
    [field, scope, resolveRef, entry]
  );
  const conditionResult = useStoreWithEqualityFn(store, selectFieldState, sameFieldState);

  // Subscribe to field-specific state
  const readValue = useCallback(
    (s: FormStore) => (scope ? getIn(s.values, [...scope.path, localKey]) : s.values[localKey]),
    [scope, localKey]
  );
  const value = useStore(store, readValue);
  // Own entries only: a field named `__proto__` read `Object.prototype` as
  // its error, which React cannot render.
  const error = useStore(store, (s) => readOwn(s.errors, fieldKey));
  const touched = useStore(store, (s) => readOwn(s.touched, fieldKey));
  const isSubmitting = useStore(store, (s) => s.isSubmitting);
  const submitCount = useStore(store, (s) => s.submitCount);
  const setValue = useStore(store, (s) => s.setValue);
  const setTouched = useStore(store, (s) => s.setTouched);

  /**
   * Run the actions configured for a lifecycle event.
   *
   * `field.actions` was declared in the schema and populated by the builder's
   * Actions tab, but nothing ever executed it — a whole tab of configuration
   * with no runtime effect. This is where it becomes real.
   *
   * The store is read through `getState()` at call time rather than closed
   * over, so an action always sees current values.
   */
  const runActions = useCallback(
    (event: keyof FieldActionsSpec, eventValue: unknown, previousValue?: unknown) => {
      const specs = field.actions?.[event];
      if (!specs?.length) return;

      const state = store.getState();
      // A target an action inside an embedded form names is one of the
      // section's fields first, as its conditions are.
      const keyOf = (ref: string) => (scope ? scope.locate(ref).key : ref);
      const context: ActionContext = {
        fieldId: fieldKey,
        field,
        values: scope ? overlaySections(state.values, scope.path) : state.values,
        value: eventValue,
        previousValue,
        setValue: (ref, next) => state.setValue(keyOf(ref), next),
        getValue: (ref) =>
          scope
            ? getIn(store.getState().values, scope.locate(ref).path)
            : store.getState().values[resolveRef(ref)],
        setError: (ref, message) => state.setError(keyOf(ref), message),
        validateField: (ref) => state.validateField(keyOf(ref)),
        submitForm: state.submit,
        resetForm: state.reset,
        registry: actionRegistry,
        emptyValueOf: (ref) => {
          let target: FieldDefinition | undefined;
          walkFields(schema.fields, (each) => {
            if (!target && (each.id === ref || getFieldKey(each) === ref)) target = each;
          });
          return target ? resolveDefaultValue(registry.get(target.type), target) : '';
        },
        redacted: () => {
          const now = store.getState();
          const kept = now.getPartialValues();
          const path = scope ? [...scope.path, localKey] : [localKey];
          // Gone from what an unfinished response keeps although it has a
          // value: inside a sensitive container or section (or hidden).
          const dropped = getIn(now.values, path) !== undefined && getIn(kept, path) === undefined;
          return { values: kept, sensitive: isSensitiveField(field, registry) || dropped };
        },
        // By the field's id or name, as every other target is named.
        findElement: (ref) => {
          const id = scope ? scope.domId(ref) : formDomId(ref);
          return id ? document.getElementById(id) : null;
        },
      };

      // In list order, each finishing before the next starts: they were
      // started together, so [callApi, navigate] left the page before the
      // request was made. A debounced action is scheduled in its turn.
      void (async () => {
        for (const [slot, spec] of specs.entries()) {
          const action: FieldAction = {
            type: event as FieldAction['type'],
            handler: spec.type,
            data: spec.params,
            debounce: spec.debounce,
          };

          // Debouncing matters most on onChange, where an action would otherwise
          // fire on every keystroke.
          if (spec.debounce) {
            executeDebouncedAction(fieldKey, action, context, actionRegistry, slot);
          } else {
            await executeAction(action, context, actionRegistry);
          }
        }
      })();
    },
    [field, fieldKey, localKey, store, resolveRef, actionRegistry, scope, formDomId, schema, registry]
  );

  // Stable across renders, so a component that memoises on its props is not
  // handed a new field and new callbacks each time. The value before a change
  // is read at the moment of the change.
  const onChange = useCallback(
    (newValue: unknown) => {
      const previous = readValue(store.getState());
      setValue(fieldKey, newValue);
      runActions('onChange', newValue, previous);
    },
    [readValue, store, setValue, fieldKey, runActions]
  );
  const onBlur = useCallback(() => {
    setTouched(fieldKey, true);
    runActions('onBlur', readValue(store.getState()));
  }, [setTouched, fieldKey, runActions, readValue, store]);

  // Type defaults, the field's own props and whatever a rule sets, with
  // `disabled` decided by the last rule that speaks to it — so an `enable`
  // rule can enable a field its props disable. Inside a section the
  // component gets the section's key as its name and a prefixed id, so a
  // section embedded twice repeats neither: labels stay on their own inputs
  // and native radio groups stay apart.
  const mergedProps = conditionResult.props;
  // At the top level the id takes the form's prefix (the design canvas has
  // its own), and `name` is set to the key the id no longer gives. Unless
  // the host trusts its schemas, `style` and `className` lose what could
  // reach outside the field (see security/style.ts).
  const renderedField = useMemo(() => {
    const own = trustSchemaStyles
      ? { ...field, props: mergedProps }
      : {
          ...field,
          style: safeSchemaStyle(field.style),
          className: safeSchemaClassName(field.className),
          props:
            mergedProps.className === undefined
              ? mergedProps
              : { ...mergedProps, className: safeSchemaClassName(mergedProps.className) },
        };
    return scope
      ? { ...own, id: `${scope.idPrefix}${field.id}`, name: fieldKey }
      : mode === 'design' || !idPrefix
        ? own
        : { ...own, id: `${idPrefix}${field.id}`, name: fieldKey };
  }, [field, scope, fieldKey, mergedProps, mode, idPrefix, trustSchemaStyles]);

  // Computed values and `setValue` rules are not applied here: the store
  // derives them on every change, so they settle — a loop of rules no longer
  // ping-pongs until React aborts — and a field not on screen (a later wizard
  // step, a repeater row) is computed too.

  // If field is not visible, don't render — except on the design canvas,
  // where the values are placeholders and an author must still be able to
  // see and select a field to edit the very rule that hides it. "Show when…"
  // rules hide a field until they hold, which on the canvas is never.
  if (!conditionResult.visible && mode !== 'design') {
    if (debug) {
      console.log(`[KraftWizard] Field hidden by condition: ${field.id}`);
    }
    return null;
  }

  if (!entry) {
    // Types that ship behind their own entry point because they pull in an
    // optional peer. Without this hint the failure reads as "the library is
    // broken" rather than "one import is missing".
    const optionalTypeHint: Record<string, string> = {
      googleMap: "@kraftwizard/forms-components/google-map — run `npm i @react-google-maps/api`, then call registerGoogleMap()",
      map: "@kraftwizard/forms-components/google-map — run `npm i @react-google-maps/api`, then call registerGoogleMap()",
    };
    const hint = optionalTypeHint[field.type];

    // Said once per type in development too: a type nobody registered (or
    // registered too late, or on the server) renders as this notice.
    if (debug || hint || (isDevelopment() && !warnedUnknown.has(field.type))) {
      warnedUnknown.add(field.type);
      console.warn(
        hint
          ? `[KraftWizard] Field type "${field.type}" is not registered. It lives in ${hint}`
          : `[KraftWizard] No component registered for type: ${field.type}`
      );
    }

    return (
      <div className="kwf-field kwf-field-unknown">
        <span className="kwf-error-message">
          Unknown field type: {field.type}
          {hint ? ` — import it from ${hint.split(' — ')[0]}` : ''}
        </span>
      </div>
    );
  }

  const Component = entry.component;

  const fieldProps: FieldComponentProps = {
    field: renderedField,
    value,
    onChange,
    onBlur,
    // Show errors on touched fields, and on every field once a submit has been
    // attempted. Gating on `touched` alone meant submitting a blank required
    // form was blocked with no error visible anywhere.
    error: touched || submitCount > 0 ? error : undefined,
    disabled: conditionResult.disabled,
    readOnly: Boolean(mergedProps.readOnly),
    touched,
    isSubmitting,
  };

  if (debug) {
    console.log(`[KraftWizard] Rendering field: ${field.id}`, { value, error, touched, conditionResult });
  }

  const hasChildren = Boolean(field.children && field.children.length > 0);

  // Most containers get the same row layout as the top level, so `columnSpan`
  // works wherever a field sits. Containers that read their children
  // positionally or impose their own flow opt out via `ownsChildLayout` and
  // receive them as direct element children.
  //
  // A field that throws is replaced by a notice rather than taking the form
  // down; the store keeps every value, its own included.
  const control = (
    <RenderBoundary
      resetKey={field}
      onError={(failure) => reportRenderError(failure, field)}
      fallback={<FieldFailed />}
    >
      {hasChildren ? (
        <Component {...fieldProps}>
          {entry.ownsChildLayout ? (
            field.children!.map((child, childIndex) => (
              <FieldRenderer key={child.id} field={child} path={[...path, childIndex]} />
            ))
          ) : (
            <FieldRows fields={field.children!} basePath={path} />
          )}
        </Component>
      ) : (
        <Component {...fieldProps} />
      )}
    </RenderBoundary>
  );

  // Per-field colour overrides from the designer, applied as theme tokens so
  // they cascade into the label, the control and any nested field. Wrapped
  // here rather than in the row wrapper so a field inside a container is
  // styled too — and the extra node only exists when something was set.
  // A type that declares a `color` property of its own (a progress bar's
  // fill) means something else by it: taking it as the text colour too
  // painted the label in the bar's colour.
  const ownsColor = entry.properties?.some((spec) => spec.key === 'color') && field.props?.color !== undefined;
  const styleOverrides = getFieldStyleOverrides(ownsColor ? { ...field, props: { ...field.props, color: undefined } } : field);
  const styled =
    Object.keys(styleOverrides).length > 0 ? (
      <div style={styleOverrides}>{control}</div>
    ) : (
      control
    );

  // `onFocus` and `onClick` actions, which the designer offers and the
  // schema declares, never ran: components report changes and blurs only.
  // Focus entering the field and clicks inside it are caught around it, on
  // an element that takes no part in layout — and only where such an action
  // is configured.
  const listens = mode !== 'design' && Boolean(field.actions?.onFocus?.length || field.actions?.onClick?.length);
  const rendered = listens ? (
    <div
      className="kwf-field-events"
      style={{ display: 'contents' }}
      onFocus={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) runActions('onFocus', readValue(store.getState()));
      }}
      onClick={() => runActions('onClick', readValue(store.getState()))}
    >
      {styled}
    </div>
  ) : (
    styled
  );

  // In design mode the builder wraps each field with its own chrome —
  // selection outline, drag handle, drop zones. The real component still
  // renders underneath, which is what keeps the canvas honest: it shows the
  // published component, not a hand-written approximation of it.
  //
  // Not inside an embedded form: its fields belong to another schema, so the
  // designer selects the embed as a whole. Their index paths would otherwise
  // address fields of the form being designed.
  if (decorateField && !scope) {
    return (
      <>
        {decorateField({
          field,
          path,
          rendered,
          isContainer: entry.isContainer ?? hasChildren,
        })}
      </>
    );
  }

  return rendered;
}, sameRendererProps);

export { FieldRenderer };

/** Shown in place of a field that threw while rendering. */
function FieldFailed() {
  const t = useT();
  return (
    <div className="kwf-field kwf-field-failed">
      <span className="kwf-error-message" role="alert">
        {t('ui.fieldFailed', 'This field could not be shown.')}
      </span>
    </div>
  );
}

/**
 * Props for FormSection
 */
export interface FormSectionProps {
  /**
   * The field that holds the section — an embedded form — exactly as its
   * component received it. Its key names the section's record.
   */
  field: FieldDefinition;
  /** The section's fields: the embedded form's `fields`. */
  fields: FieldDefinition[];
}

/**
 * Render another form's fields as a section of this one.
 *
 * Each field binds to the record under `field`'s key — `{ billing: { street } }`
 * — and its error and touched state live under `billing.street`, the key the
 * store validates it by. Conditions inside the section read its own fields
 * first, then the host form's. The store must know the fields: inline ones
 * are compiled with it, and ones loaded later are handed over with
 * `registerSection` before they render.
 *
 * Rendering the fields with `FormRenderer` bound them to the host form's
 * top-level keys instead, where nothing validated them, and two copies of a
 * section shared one set of values.
 */
export function FormSection({ field, fields }: FormSectionProps) {
  const parent = useSectionScope();
  const { resolveRef: formResolveRef, domId: formDomId } = useKraftFormContext();

  // The field arrives as its renderer passed it: inside an enclosing section
  // its name is already that section's key for it, `billing.address`.
  const key = getFieldKey(field);
  const localKey = parent && key.startsWith(`${parent.key}.`) ? key.slice(parent.key.length + 1) : key;

  const scope = useMemo<SectionScope>(() => {
    const refToKey = buildRefToKeyMap({ fields });
    const refToId = buildRefToIdMap({ fields });
    const path = [...(parent?.path ?? []), localKey];
    const outerResolve = parent ? parent.resolveRef : formResolveRef;
    return {
      key,
      path,
      resolveRef: (ref) => refToKey.get(ref) ?? outerResolve(ref),
      locate: (ref) => {
        const own = refToKey.get(ref);
        if (own !== undefined) return { key: `${key}.${own}`, path: [...path, own] };
        if (parent) return parent.locate(ref);
        const formKey = formResolveRef(ref);
        return { key: formKey, path: [formKey] };
      },
      idPrefix: `${field.id}-`,
      domId: (ref) => {
        const id = refToId.get(ref);
        if (id !== undefined) return `${field.id}-${id}`;
        return parent ? parent.domId(ref) : formDomId(ref);
      },
    };
  }, [fields, parent, localKey, key, formResolveRef, formDomId, field.id]);

  return (
    <SectionScopeContext.Provider value={scope}>
      <FieldRows fields={fields} basePath={EMPTY_PATH} />
    </SectionScopeContext.Provider>
  );
}

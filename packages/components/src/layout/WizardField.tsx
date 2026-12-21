import React, { forwardRef, useEffect, useId, useRef, useState } from 'react';
import type { FieldComponentProps, FieldDefinition, FormStepInfo, ValueFieldLookup } from '@kraftwizard/forms-core';
import {
  useRevealOnFailedSubmit,
  useFormState,
  useKraftFormContext,
  useT,
  getFieldKey,
  walkValueFields,
  useRenderMode,
  useSectionScope,
  useChildConditions,
  useFormStore,
} from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { Heading, levelOf } from '../internal/heading';

/** What can take focus, for moving into an invalid field. */
const FOCUSABLE =
  'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Input types Enter does not submit from: it presses them instead. */
const NOT_IMPLICIT_SUBMIT = /* @__PURE__ */ new Set(['button', 'submit', 'reset', 'image', 'file']);

/**
 * Every value key inside a step, so the step can be validated as a unit.
 * A repeater's template fields are part of its own value, not the step's.
 * Inside an embedded form the store keys them by the section's key.
 */
function stepValueKeys(
  step: FieldDefinition | undefined,
  registry: ValueFieldLookup,
  sectionKey?: string
): string[] {
  if (!step?.children?.length) return [];
  const keys: string[] = [];
  walkValueFields(step.children, registry, (field) => {
    keys.push(sectionKey ? `${sectionKey}.${getFieldKey(field)}` : getFieldKey(field));
  });
  return keys;
}

/**
 * WizardField Component
 * Multi-step form wizard.
 *
 * The step indicator is a real tablist: each step is a `tab` with
 * `aria-selected` and `aria-controls`, and the content region is a
 * `tabpanel` labelled by the active step. Previously it was a row of plain
 * buttons with no relationship to the content they switched.
 */
export const WizardField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<number, 'wizard'>>(
  function WizardField({ field, value = 0, onChange, children }, ref) {
    const {
      label,
      showProgress = true,
      allowSkip = false,
      nextLabel: nextLabelProp,
      prevLabel: prevLabelProp,
      finishLabel: finishLabelProp,
    } = field.props ?? {};
    const t = useT();
    const nextLabel = (nextLabelProp as string | undefined) || t('ui.next', 'Next');
    const prevLabel = (prevLabelProp as string | undefined) || t('ui.previous', 'Previous');
    const finishLabel = (finishLabelProp as string | undefined) || t('ui.finish', 'Finish');

    // The wizard drives real form state, so it needs the store: advancing past
    // an invalid step is the single most common complaint about multi-step
    // forms, and it cannot be prevented from props alone.
    const { registry, reportStepChange } = useKraftFormContext();
    const sectionKey = useSectionScope()?.key;
    const store = useFormStore();
    const validateField = useFormState((s) => s.validateField);
    const submitForm = useFormState((s) => s.submit);
    const [advancing, setAdvancing] = useState(false);

    const uid = useId();
    // The id, which the renderer prefixes per form: the name is the same in
    // every copy of a schema, so a form rendered twice repeated its ids.
    const baseId = field.id ?? uid;
    const panelRef = useRef<HTMLDivElement>(null);
    // Where focus goes once a step change has rendered: its tab (arrow keys)
    // or its panel (Next and Previous). It stayed behind: arrow keys moved
    // the selection away from the focused tab, and after Next focus was on a
    // button with nothing said about the new step.
    const focusAfter = useRef<'tab' | 'panel' | null>(null);
    const tabId = (index: number) => `${baseId}-step-${index}`;
    const panelId = `${baseId}-panel`;

    // Extract wizard steps from children
    const steps = React.Children.toArray(children).filter(
      (child): child is React.ReactElement<{ field: FieldDefinition }> =>
        React.isValidElement(child) &&
        (child.props as { field?: { type?: string } })?.field?.type === 'wizardStep'
    );

    // In the designer every step must be reachable without filling anything
    // in, or an author can only ever edit step one. Validation and submission
    // are runtime concerns and are skipped there.
    const isDesign = useRenderMode().mode === 'design';
    const interactive = isDesign ? 'kwf-design-interactive' : undefined;

    /**
     * The steps a user can be on: those no condition hides (every step in
     * the designer).
     *
     * Each step's renderer returns nothing when its conditions hide it, but
     * the wizard listed steps by type alone: a personal account still saw
     * "2 Business" in the indicator, and Next landed on a blank page. Steps
     * are addressed by their position among all steps, so the one a user is
     * on stays put when another is shown or hidden.
     */
    const stepConditions = useChildConditions(steps.map((step) => step.props.field));
    const shown = steps
      .map((_, index) => index)
      .filter((index) => isDesign || stepConditions[index]?.visible !== false);

    // A step a condition hides gives way to the next shown one, or the last
    // shown before it.
    const requested = Math.min(Math.max(value ?? 0, 0), Math.max(steps.length - 1, 0));
    const currentStep = shown.includes(requested)
      ? requested
      : (shown.find((index) => index > requested) ??
        [...shown].reverse().find((index) => index < requested) ??
        requested);
    const position = shown.indexOf(currentStep);
    const isFirstStep = position <= 0;
    const isLastStep = position === shown.length - 1;
    const stepAt = (offset: number): number | undefined => shown[position + offset];

    /** A step's caption: a label a rule sets, its own, or its number. */
    const stepLabelOf = (index: number, number: number): string => {
      const fromRule = stepConditions[index]?.propsOverride?.label;
      const own = steps[index].props.field.props?.label;
      return String(fromRule || own || t('ui.stepNumber', `Step ${number}`, { n: number }));
    };

    /**
     * Validate everything in the current step before moving on.
     *
     * Fields are marked touched first, or a blank required field blocks the
     * step while showing no error — the user sees a Next button that does
     * nothing and no explanation. They are marked directly: `setTouched`
     * validates as well, so every validator — a server check included — ran
     * twice per click.
     */
    const validateCurrentStep = async (): Promise<boolean> => {
      const stepElement = steps[currentStep];
      const keys = stepValueKeys(stepElement?.props.field, registry, sectionKey);
      if (keys.length === 0) return true;

      store.setState((s) => ({ touched: { ...s.touched, ...Object.fromEntries(keys.map((key) => [key, true])) } }));
      const results = await Promise.all(keys.map((key) => validateField(key)));
      return results.every(Boolean);
    };

    /** A step as the host is told of it. */
    const stepInfo = (index: number): FormStepInfo => ({
      wizard: getFieldKey(field),
      index,
      id: steps[index]?.props.field.id ?? String(index),
      label: stepLabelOf(index, shown.indexOf(index) + 1),
    });

    /**
     * Show step `index` because the respondent moved there, and tell the
     * host (`onStepChange`). Code setting the wizard's value isn't a move.
     */
    const move = (index: number) => {
      if (!isDesign && index !== currentStep) reportStepChange?.(stepInfo(currentStep), stepInfo(index));
      onChange(index);
    };

    /** Go to `index`, then put focus on its tab or its panel. */
    const goTo = (index: number, focus: 'tab' | 'panel') => {
      focusAfter.current = focus;
      move(index);
    };

    const handleNext = async () => {
      const following = stepAt(1);
      if (isDesign) {
        if (following !== undefined) onChange(following);
        return;
      }
      if (advancing) return;
      setAdvancing(true);
      try {
        // `validateOnStep: false` opts out for a wizard used purely as
        // progressive disclosure over optional fields.
        const gate = field.props?.validateOnStep !== false;
        if (gate && !(await validateCurrentStep())) {
          // Take the user to the problem; a blocked Next focused nothing.
          requestAnimationFrame(() => {
            const invalid = panelRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
            const target = invalid?.matches(FOCUSABLE) ? invalid : invalid?.querySelector<HTMLElement>(FOCUSABLE) ?? invalid;
            target?.focus();
          });
          return;
        }

        if (following === undefined) {
          // Finish previously called handleNext, which no-ops on the last
          // step — so the button did nothing at all. Inside a form it submits
          // that form, so Finish takes the same path as a submit button:
          // the renderer's `onSubmit`, the error count read out, focus on
          // the first invalid field. Calling the store's submit skipped all
          // of it. A failing onSubmit has been reported through onError;
          // uncaught, it was an unhandled rejection as well.
          const form = panelRef.current?.closest('form');
          if (form) form.requestSubmit();
          else await submitForm().catch(() => {});
        } else {
          goTo(following, 'panel');
        }
      } finally {
        setAdvancing(false);
      }
    };

    // After a failed submit, go to the first step holding an error — it may
    // be an earlier step whose fields changed, invisible from the last one.
    useRevealOnFailedSubmit(field, (childIndex) => {
      const id = field.children?.[childIndex]?.id;
      const index = steps.findIndex((step) => step.props.field.id === id);
      if (index >= 0 && index !== currentStep) move(index);
    });

    /**
     * Enter in a step's input is Next, not a submit of the whole form.
     *
     * Both wizard buttons are `type="button"`, so a browser's implicit
     * submission went to the form: Enter in a one-input step validated every
     * step, showed errors on steps not yet visited and jumped past the step
     * gate. On the last step Next is Finish, which submits. A field that
     * handles Enter itself (a list choosing an option) prevents the default,
     * and is left alone.
     */
    const handlePanelKeyDown = (e: React.KeyboardEvent) => {
      if (isDesign || e.key !== 'Enter' || e.defaultPrevented || e.nativeEvent.isComposing) return;
      const target = e.target as HTMLElement;
      if (!(target instanceof HTMLInputElement) || NOT_IMPLICIT_SUBMIT.has(target.type)) return;
      e.preventDefault();
      void handleNext();
    };

    const handlePrevious = () => {
      const preceding = stepAt(-1);
      if (preceding !== undefined) goTo(preceding, isDesign ? 'tab' : 'panel');
    };

    const canReach = (index: number) =>
      isDesign || allowSkip || shown.indexOf(index) <= position;

    const handleStepClick = (index: number) => {
      if (canReach(index)) move(index);
    };

    /**
     * Arrow keys move between steps as a tablist's do — in reading order, so
     * reversed right to left — and Home and End go to the first and last
     * step that can be reached; focus moves with the selection.
     */
    const handleTabKeyDown = (e: React.KeyboardEvent) => {
      const rtl = (e.currentTarget as HTMLElement).closest('[dir]')?.getAttribute('dir') === 'rtl';
      const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
      const back = rtl ? 'ArrowRight' : 'ArrowLeft';
      let next: number | undefined;
      if (e.key === forward) next = stepAt(1);
      else if (e.key === back) next = stepAt(-1);
      else if (e.key === 'Home') next = shown[0];
      else if (e.key === 'End') next = [...shown].reverse().find(canReach);
      else return;
      if (next === undefined || !canReach(next)) return;
      e.preventDefault();
      goTo(next, 'tab');
    };

    useEffect(() => {
      const target = focusAfter.current;
      focusAfter.current = null;
      if (target === 'tab') document.getElementById(tabId(currentStep))?.focus();
      else if (target === 'panel') panelRef.current?.focus();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentStep]);

    return (
      <div ref={ref} className={cn('kwf-wizard', field.className)} style={field.style}>
        {label && (
          <Heading level={levelOf(field.props?.headingLevel, 3)} className="text-lg font-semibold text-kwf-text mb-4">
            {label}
          </Heading>
        )}

        {showProgress && shown.length > 0 && (
          // One column per step — circle with its caption directly beneath —
          // and a connector between columns. The caption used to live in a
          // separate `justify-between` row of equal-width cells, which only
          // lines up with the circles when every connector is the same width
          // as a cell: with one step the caption sat in the middle of the page
          // while its circle sat at the left edge.
          <div
            className="kwf-wizard-steps flex items-start mb-6"
            role="tablist"
            aria-label={label || t('ui.wizardSteps', 'Steps')}
            onKeyDown={handleTabKeyDown}
          >
            {shown.map((index, order) => {
              const stepField = steps[index].props.field;
              const stepLabel = stepLabelOf(index, order + 1);
              const isActive = index === currentStep;
              const isCompleted = order < position;
              const reachable = canReach(index);

              return (
                <React.Fragment key={stepField.id}>
                  <div className="flex flex-col items-center gap-2 min-w-0 max-w-[9rem]">
                    <button
                      type="button"
                      role="tab"
                      id={tabId(index)}
                      aria-selected={isActive}
                      aria-controls={panelId}
                      aria-current={isActive ? 'step' : undefined}
                      tabIndex={isActive ? 0 : -1}
                      onClick={() => handleStepClick(index)}
                      disabled={!reachable}
                      className={cn(
                        'flex items-center justify-center w-8 h-8 shrink-0 rounded-full text-sm font-medium transition-colors',
                        isCompleted || isActive
                          ? 'bg-kwf-primary-solid text-kwf-on-primary'
                          : 'bg-kwf-surface text-kwf-text-secondary border border-kwf-border',
                        reachable && 'cursor-pointer hover:opacity-80',
                        interactive
                      )}
                    >
                      {isCompleted ? (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          className="w-4 h-4"
                          aria-hidden="true"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : (
                        <span aria-hidden="true">{order + 1}</span>
                      )}
                      <span className="sr-only">
                        {stepLabel}
                        {/* Said, not only drawn: the tick is hidden from assistive tech. */}
                        {isCompleted ? `, ${t('ui.completed', 'completed')}` : ''}
                      </span>
                    </button>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'text-xs text-center leading-snug truncate max-w-full',
                        isActive ? 'text-kwf-primary font-medium' : 'text-kwf-text-secondary'
                      )}
                      title={stepLabel}
                    >
                      {stepLabel}
                    </span>
                  </div>
                  {order < shown.length - 1 && (
                    <div
                      aria-hidden="true"
                      // `mt-4` puts the connector on the circles' centre line.
                      className={cn(
                        'flex-1 h-0.5 mt-4 mx-2 min-w-4',
                        order < position ? 'bg-kwf-primary-solid' : 'bg-kwf-border'
                      )}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}

        <div
          ref={panelRef}
          className="kwf-wizard-content"
          role="tabpanel"
          id={panelId}
          aria-labelledby={steps.length > 0 ? tabId(currentStep) : undefined}
          tabIndex={0}
          onKeyDown={handlePanelKeyDown}
        >
          {steps[currentStep]}
        </div>

        <div className="kwf-wizard-nav flex justify-between mt-6 pt-4 border-t border-kwf-border">
          <button
            type="button"
            onClick={handlePrevious}
            disabled={isFirstStep}
            className={cn(
              'px-4 py-2 text-sm font-medium rounded-kwf transition-colors',
              // `text-kwf-disabled` was a *surface* token used as text — the
              // label was drawn in the background colour at 1.07:1.
              isFirstStep
                ? 'text-kwf-text-disabled cursor-not-allowed'
                : 'text-kwf-text hover:bg-kwf-surface',
              interactive
            )}
          >
            {prevLabel}
          </button>
          <button
            type="button"
            onClick={() => void handleNext()}
            disabled={advancing}
            className={cn(
              'px-4 py-2 text-sm font-medium rounded-kwf transition-colors',
              // Finish is the primary action like Next, not a separate green
              // one: white on the dark theme's success colour was ~1.9:1.
              'bg-kwf-primary-solid text-kwf-on-primary hover:bg-kwf-primary-solid-hover',
              interactive
            )}
          >
            {isLastStep ? finishLabel : nextLabel}
          </button>
        </div>
      </div>
    );
  }
);

/**
 * WizardStepField Component
 * Individual step within WizardField
 */
export const WizardStepField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<void, 'wizardStep'>>(
  function WizardStepField({ field, children }, ref) {
    const { label, description } = field.props ?? {};

    return (
      <div ref={ref} className={cn('kwf-wizard-step', field.className)} style={field.style}>
        {(label || description) && (
          <div className="mb-4">
            {label && (
              <Heading level={levelOf(field.props?.headingLevel, 4)} className="text-base font-medium text-kwf-text">
                {label}
              </Heading>
            )}
            {description && (
              <p className="text-sm text-kwf-text-secondary mt-1">{description}</p>
            )}
          </div>
        )}
        {children}
      </div>
    );
  }
);

export default WizardField;

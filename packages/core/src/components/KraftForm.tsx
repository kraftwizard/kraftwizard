import { KraftFormProvider, type KraftFormProviderProps } from '../context';
import { FormRenderer, type FormRendererProps } from '../renderer';
import { RenderBoundary } from '../renderer/RenderBoundary';
import { t } from '../engine/i18nEngine';
import { isDevelopment } from '../utils/env';

/**
 * Props for KraftForm component
 * Combines provider and renderer props
 */
export interface KraftFormProps extends KraftFormProviderProps, Omit<FormRendererProps, 'fields' | 'onSubmit'> {
  /**
   * Called with the form's values once they pass validation — shorthand for
   * `handlers.onSubmit`.
   *
   * It was the renderer's native submit handler: it received the DOM event
   * and replaced validation, so `onSubmit={(values) => save(values)}`
   * type-checked and saved an event object from a form never validated.
   */
  onSubmit?: (values: Record<string, unknown>) => void | Promise<unknown>;
  /**
   * The Submit button drawn when the schema has no submit button and no
   * wizard: `true` (the default) labels it with the locale's "Submit", a
   * string with that, and `false` draws none.
   */
  submitLabel?: string | boolean;
  /**
   * Replaces the rendered form: render `<FormRenderer />` (or your own
   * layout) yourself. To add content beside the fields instead, use
   * `beforeFields` and `afterFields`, or drive the form through `formRef`.
   */
  children?: React.ReactNode;
}

let warnedBothSubmits = false;

/**
 * KraftWizard Component
 * All-in-one component that wraps provider and renderer
 *
 * @example
 * ```tsx
 * <KraftForm
 *   schema={myFormSchema}
 *   initialValues={{ name: 'John' }}
 *   handlers={{
 *     onSubmit: (values) => console.log(values),
 *   }}
 * />
 * ```
 */
export function KraftForm({
  className,
  asForm,
  onSubmit,
  submitLabel = true,
  beforeFields,
  afterFields,
  children,
  ...providerProps
}: KraftFormProps) {
  if (onSubmit && providerProps.handlers?.onSubmit && !warnedBothSubmits && isDevelopment()) {
    warnedBothSubmits = true;
    console.warn('[KraftWizard] Both onSubmit and handlers.onSubmit were given; onSubmit is used.');
  }
  const handlers = onSubmit ? { ...providerProps.handlers, onSubmit } : providerProps.handlers;
  // A form that cannot render at all (a schema with no field list, say)
  // fails inside its own root rather than unmounting the host page.
  const locale = providerProps.locale ?? providerProps.schema?.settings?.locale;
  const failed = t('ui.formFailed', undefined, locale);
  return (
    <RenderBoundary
      resetKey={providerProps.schema}
      onError={(error) => providerProps.handlers?.onRenderError?.(error)}
      fallback={
        <div className="kwf-root">
          <span className="kwf-error-message" role="alert">
            {failed === 'ui.formFailed' ? 'This form could not be shown.' : failed}
          </span>
        </div>
      }
    >
      {/* Spread the rest through rather than listing each prop.

          Enumerating them meant every prop added to the provider had to be
          added here too, and four never were: `sanitize`, `colorScheme`,
          `actions` and `allowedApiHosts`. Each failed silently —
          `<KraftForm sanitize={sanitize}>` type-checked, rendered, and left
          HTML fields escaping their content, which is the documented opt-in
          for the whole security story. */}
      <KraftFormProvider {...providerProps} handlers={handlers}>
        {children ?? (
          <FormRenderer
            className={className}
            asForm={asForm}
            submitLabel={submitLabel}
            beforeFields={beforeFields}
            afterFields={afterFields}
          />
        )}
      </KraftFormProvider>
    </RenderBoundary>
  );
}

export default KraftForm;

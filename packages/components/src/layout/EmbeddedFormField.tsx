import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useIsomorphicLayoutEffect } from '../internal/useIsomorphicLayoutEffect';
import {
  FormSection,
  getFieldKey,
  isFormSchema,
  migrateSchema,
  useKraftFormContext,
  useFormStore,
  useRenderMode,
  useT,
  type FieldComponentProps,
  type FormSchema,
} from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * How deep embedded forms may nest. A real form rarely embeds more than one
 * level; anything deeper is most likely a loop the URLs disguise.
 */
const MAX_EMBED_DEPTH = 5;

/** The URLs of the forms embedded around this point, outermost first. */
const EmbedChainContext = /* @__PURE__ */ createContext<readonly string[]>([]);

// The section must be registered before its fields can be edited; on the
// server there is nothing to edit, and React warns about layout effects.

type Remote = { url: string; schema?: FormSchema; error?: string };

/**
 * EmbeddedFormField - Embed another form's fields as a section of this one.
 *
 * The child schema is supplied inline via `props.formSchema` or fetched from
 * `props.formUrl`. Its values form a record under this field's own key —
 * `{ billing: { street } }` — so the same section can be embedded twice, and
 * its fields are seeded, validated and submitted with the rest of the form:
 * a required field inside blocks submit like any other, reported as
 * `billing.street`.
 *
 * Previously the fields rendered straight into the host form's top-level
 * keys, which the store had never compiled: they had no rules and no
 * defaults, and two copies of a section shared values and DOM ids.
 *
 * Loading is bounded. A form that embeds itself, directly or through other
 * URLs, is shown once; nesting stops at `MAX_EMBED_DEPTH`; and a response
 * that is not a form schema (an API envelope, an error body) is reported
 * rather than rendered. Such a response used to make the renderer draw the
 * host form's own fields — the embed included — recursing until the tab froze.
 */
export function EmbeddedFormField({ field }: FieldComponentProps<void, 'embeddedForm'>) {
  const {
    label,
    formUrl,
    formSchema: providedSchema,
    showBorder = true,
  } = field.props ?? {};

  const t = useT();
  const isDesign = useRenderMode().mode === 'design';
  const store = useFormStore();
  const chain = useContext(EmbedChainContext);
  const sectionKey = getFieldKey(field);

  // An inline schema is checked as a fetched one is: a bare `{ id }` has no
  // fields, and "no fields" used to mean "render the host form's".
  const inline = useMemo(
    () =>
      providedSchema === undefined
        ? undefined
        : isFormSchema(providedSchema)
          ? migrateSchema(providedSchema)
          : null,
    [providedSchema]
  );

  // The URL comes from schema data, so it goes through the form's fetch
  // policy: the page's own origin, or a host the form allows. Requests are
  // shared while fresh — a section embedded twice (billing and shipping) or
  // re-mounted by a wizard step is fetched once.
  const { schemaFetch } = useKraftFormContext();
  const { url, refused } = providedSchema === undefined ? schemaFetch.check(formUrl) : {};

  // Refused before anything is fetched or rendered.
  const refusal =
    refused ??
    (chain.length >= MAX_EMBED_DEPTH
      ? t('ui.embedTooDeep', 'Embedded forms are nested too deeply to show this one.')
      : url && chain.includes(url)
        ? t('ui.embedCycle', 'This form embeds itself, so it is not shown again here.')
        : undefined);

  const notAForm = t('ui.embedNotAForm', 'The embedded form cannot be shown: it is not a form schema.');

  const [remote, setRemote] = useState<Remote | null>(null);

  useEffect(() => {
    if (!url || refusal) return;
    let cancelled = false;
    setRemote({ url });

    schemaFetch.json(url).then(
      (data) => {
        if (cancelled) return;
        if (!isFormSchema(data)) {
          setRemote({ url, error: notAForm });
          return;
        }
        const loaded = migrateSchema(data);
        // The store learns the fields before they render, so the first
        // keystroke and the first submit already validate them.
        store.getState().registerSection(sectionKey, loaded.fields);
        setRemote({ url, schema: loaded });
      },
      (err: unknown) => {
        if (!cancelled) {
          setRemote({ url, error: err instanceof Error ? err.message : 'Failed to load form' });
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [url, refusal, notAForm, store, sectionKey, schemaFetch]);

  // An inline section is compiled with the store; this keeps it current when
  // the schema changes afterwards (the designer editing it) or the store is
  // rebuilt. Values already entered are kept.
  useIsomorphicLayoutEffect(() => {
    if (inline) store.getState().registerSection(sectionKey, inline.fields);
  }, [inline, store, sectionKey]);

  const current = remote && remote.url === url ? remote : null;
  const schema = refusal ? undefined : (inline ?? current?.schema);
  const error = refusal ?? (inline === null ? notAForm : current?.error);
  const loading = Boolean(url) && !error && !schema;

  return (
    <div
      className={cn(
        'kwf-embedded-form',
        showBorder && 'kwf-embedded-form-bordered',
        field.props?.className,
        field.className
      )}
      style={field.style}
    >
      {label && <span className="kwf-label">{label}</span>}

      {loading && (
        <div className="kwf-embedded-form-loading" role="status">
          <div className="kwf-embedded-form-spinner" />
          <span>{t('ui.loadingForm', 'Loading form…')}</span>
        </div>
      )}

      {error && (
        <div className="kwf-embedded-form-error" role="alert">
          <span className="kwf-embedded-form-error-icon" aria-hidden="true">
            &#9888;
          </span>
          <span>{error}</span>
        </div>
      )}

      {schema && !error && (
        <div className="kwf-embedded-form-content">
          <EmbedChainContext.Provider value={[...chain, url ?? `inline:${field.id}`]}>
            <FormSection field={field} fields={schema.fields} />
          </EmbedChainContext.Provider>
        </div>
      )}

      {/* For the author only: a published form showed it to the people
          filling it in. */}
      {isDesign && !loading && !error && !schema && (
        <div className="kwf-embedded-form-placeholder">
          <span className="kwf-embedded-form-hint">
            Set a form URL or an inline schema to embed a form.
          </span>
        </div>
      )}
    </div>
  );
}

export default EmbeddedFormField;

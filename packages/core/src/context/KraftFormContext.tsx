import React, { createContext, useContext, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { FieldDefinition, FormSchema } from '../types/schema';
import { useStore } from 'zustand';
import type { FormEventHandlers, FormStepInfo, FormStore } from '../types';
import { createFormStore, type FormStoreInstance } from '../store';
import { componentRegistry } from '../registry';
import { buildRefToIdMap, buildRefToKeyMap } from '../utils/fieldKey';
import { RenderModeContext } from '../renderer/RenderModeContext';
import { ActionRegistry, globalActionRegistry, type ActionHandler } from '../engine/actionsEngine';
import { getTextDirection, resolveLocale } from '../engine/i18nEngine';
import { localesVersion, subscribeToLocales } from '../engine/localeRegistry';
import { migrateSchema } from '../utils/migrateSchema';
import { translateSchema } from '../utils/translations';
import { validateSchema } from '../utils/validateSchema';
import { isDevelopment } from '../utils/env';
import { shared } from '../utils/singleton';
import { isSafeStyleValue } from '../security/style';
import { createSchemaFetch, type SchemaFetch } from '../security/fetch';
import { useFormEvents } from './formEvents';

/** A theme token's name: `primary`, or a whole custom property `--kwf-primary`. */
const TOKEN_NAME = /^(--)?[a-zA-Z0-9-]+$/;

/**
 * KraftWizard context value
 */
interface KraftFormContextValue {
  /** Form schema */
  schema: FormSchema;
  /** Zustand store instance */
  store: FormStoreInstance;
  /** Resolved theme name, or `'custom'` when tokens were supplied directly. */
  theme: string;
  /** Locale */
  locale: string;
  /**
   * Changes when a locale is registered after the form opened (Spanish or
   * French arriving on first use), so what is translated is translated again.
   */
  localesVersion: number;
  /** Which way the form reads: its `settings.direction`, else its locale's. */
  direction: 'ltr' | 'rtl';
  /** Debug mode */
  debug: boolean;
  /** Component registry */
  registry: typeof componentRegistry;
  /**
   * Action scope for this form — custom handlers, pending debounce timers and
   * `callApi` policy. Per-form rather than module-global so two forms on a page
   * cannot cancel each other's debounced actions.
   */
  actionRegistry: ActionRegistry;
  /**
   * Resolves a schema reference (a field `id` or `name`) to the key its value
   * is stored under. Conditional rules are authored against either, so the
   * renderer and the store must agree on this mapping.
   */
  resolveRef: (ref: string) => string;
  /** Pass a render error caught for a field to the host's `onRenderError`. */
  reportRenderError: (error: unknown, field?: FieldDefinition) => void;
  /** Prepended to every field's DOM id in this form. */
  idPrefix: string;
  /** The DOM id of the field a reference (an `id` or a `name`) names. */
  domId: (ref: string) => string | undefined;
  /** Apply schema `style` and `className` as they are, unfiltered. */
  trustSchemaStyles: boolean;
  /** Fetches what the schema names (options, embedded forms) under this form's host policy. */
  schemaFetch: SchemaFetch;
  /**
   * Tell the host a respondent moved between wizard steps (`onStepChange`),
   * and keep the step for an unfinished response. A wizard component calls
   * it when the respondent moves, never when code sets its value.
   */
  reportStepChange: (from: FormStepInfo, to: FormStepInfo) => void;
}

/** What `formRef` gives a host: the form's values and its main actions. */
export interface FormHandle {
  /** The current values, keyed by field name. */
  getValues: () => Record<string, unknown>;
  /** Set some values, as if the user had entered them. */
  setValues: (values: Record<string, unknown>) => void;
  /**
   * Return to the initial values — or load `values`, which then become what
   * a later reset returns to.
   */
  reset: (values?: Record<string, unknown>) => void;
  /** Validate every field; resolves to whether the form is valid. */
  validate: () => Promise<boolean>;
  /** Validate and submit, as the submit button does. */
  submit: () => Promise<void>;
  /**
   * Show errors from elsewhere — your server rejecting a submission — keyed
   * by field name (`lines.0.sku` inside a repeater). Each stays on its field
   * until the user changes that field, and until then it blocks submit; an
   * `undefined` message clears one.
   */
  setErrors: (errors: Record<string, string | undefined>) => void;
}

/**
 * KraftWizard context
 */
const KraftFormContext = shared('context:form', () => createContext<KraftFormContextValue | null>(null));

/**
 * KraftWizard provider props
 */
export interface KraftFormProviderProps {
  /** Form schema */
  schema: FormSchema;
  /**
   * The values the form starts from, and returns to on reset. Values that
   * arrive after the form is shown — a record fetched for editing — are
   * loaded while the user has not edited it yet; after that, their input is
   * kept. `formRef.current.reset(values)` loads values at any time.
   */
  initialValues?: Record<string, unknown>;
  /**
   * A handle for driving the form from outside it: read or set its values,
   * load a record, validate, submit.
   */
  formRef?: React.Ref<FormHandle>;
  /**
   * Prepended to the DOM id of every field. Defaults to one unique to this
   * form (`kwf-r1-`), so two forms whose fields share ids — `f1` in both —
   * repeat none. Pass `''` to use the field ids as they are.
   */
  idPrefix?: string;
  /** Event handlers */
  handlers?: FormEventHandlers;
  /**
   * Theme name, or a map of `--kwf-*` token overrides (without the prefix).
   * Overrides `schema.settings.theme` when both are present.
   */
  theme?: string | Record<string, string>;
  /** Locale for i18n */
  locale?: string;
  /** Enable debug mode */
  debug?: boolean;
  /**
   * Force light or dark. Left unset, the theme follows the OS via
   * `prefers-color-scheme`.
   */
  colorScheme?: 'light' | 'dark';
  /**
   * Sanitizer for field types that render raw HTML.
   *
   * Without one, those fields render escaped text — secure by default. Opt in
   * with `@kraftwizard/sanitize-dompurify`:
   *
   * ```tsx
   * import { sanitize } from '@kraftwizard/sanitize-dompurify';
   * <KraftForm schema={schema} sanitize={sanitize} />
   * ```
   */
  sanitize?: (html: string) => string;
  /**
   * Apply each field's `style` and `className` exactly as the schema gives
   * them. Off by default: schemas are treated as untrusted, so a field keeps
   * sizing, spacing, colour, type and flex/grid styles, and loses
   * positioning (`position`, `inset`, `z-index`, transforms and their
   * utility classes) and anything that loads a resource (`url(…)`). Turn it
   * on only for schemas you write yourself.
   */
  trustSchemaStyles?: boolean;
  /**
   * Custom field actions available to this form only, by name. Schemas reach
   * them through `field.actions`. Globally registered actions stay visible;
   * a name declared here shadows the global one.
   */
  actions?: Record<string, ActionHandler>;
  /**
   * Hosts the `callApi` action may contact from this form. Unset inherits the
   * global allowlist, which is empty — meaning `callApi` is off until a host
   * opts in. See `setAllowedApiHosts`.
   */
  allowedApiHosts?: string[];
  /**
   * Loads what the schema names by URL — remote options (`optionsUrl`) and
   * embedded forms (`formUrl`) — returning the parsed JSON. Use it to send
   * headers or credentials. URLs on another host than the page's are
   * fetched only when `allowedApiHosts` names the host.
   */
  fetcher?: (url: string) => Promise<unknown>;
  /** How long a response loaded for the schema is reused, in milliseconds. Five minutes by default; 0 to fetch every time. */
  fetchCacheTtl?: number;
  /**
   * Extra classes for the provider's own root element.
   *
   * The provider renders a real element (it carries `data-kwf-theme`, `dir` and
   * the theme's custom properties), which means it sits in the middle of the
   * host's layout. Without a way to style it, dropping a form into a flex or
   * grid container silently breaks the chain — the child that was supposed to
   * be the flex item no longer is.
   */
  rootClassName?: string;
  /**
   * The nonce of your Content-Security-Policy's `style-src`, for the `<style>`
   * elements the components' popups add (a select list's, and the scroll
   * lock of selects, menus and dialogs). With it, `style-src-elem` needs
   * neither a hash nor `'unsafe-inline'`. Unset, an enclosing
   * `StyleNonceProvider`'s is used.
   */
  nonce?: string;
  /**
   * How long after the respondent's last change or step an unfinished
   * response is reported through `handlers.onPartial`, in milliseconds. Two
   * seconds by default.
   */
  partialDebounceMs?: number;
  /** Children */
  children?: React.ReactNode;
}

const subscribeToRegistry = (listener: () => void) => componentRegistry.subscribe(listener);
// A locale registered after the form opened: Spanish or French arriving.
const readLocalesVersion = () => localesVersion();
const readRegistryVersion = () => componentRegistry.getVersion();

/**
 * KraftWizard Provider Component
 * Wraps the form and provides context to all child components
 */
/**
 * A short digest of what the store compiles from a schema — its fields and
 * settings — so the store is rebuilt when they change and kept when a
 * re-render passes an equal schema. An unserialisable schema (a cycle)
 * digests to a fresh token, so it is simply rebuilt.
 */
let unserialisable = 0;
function fingerprint(schema: FormSchema): string {
  let text: string;
  try {
    text = JSON.stringify([schema.fields, schema.settings ?? null]);
  } catch {
    return `x${++unserialisable}`;
  }
  // FNV-1a, 32 bits: collisions only cost a missed rebuild of an identical-looking form.
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36) + text.length.toString(36);
}

export function KraftFormProvider({
  schema: schemaProp,
  initialValues,
  formRef,
  idPrefix: idPrefixProp,
  handlers,
  theme,
  locale: localeProp,
  debug = false,
  colorScheme,
  sanitize,
  trustSchemaStyles = false,
  actions,
  allowedApiHosts,
  fetcher,
  fetchCacheTtl,
  rootClassName,
  nonce,
  partialDebounceMs,
  children,
}: KraftFormProviderProps) {
  // Brought up to the current schema contract once, here, so everything
  // below — store, renderer, conditions — reads one shape.
  const migrated = useMemo(() => migrateSchema(schemaProp), [schemaProp]);

  // In development, say what is wrong with a schema before it misbehaves: a
  // duplicate name merges two fields' values, a misspelt rule type checks
  // nothing, a reference to no field never matches.
  useEffect(() => {
    if (!debug && !isDevelopment()) return;
    const { issues } = validateSchema(migrated);
    if (issues.length === 0) return;
    console.warn(
      `[KraftWizard] Schema "${migrated.id}" has ${issues.length} problem${issues.length === 1 ? '' : 's'}:\n` +
        issues.map((issue) => `  ${issue.severity} at ${issue.path || 'schema'}: ${issue.message}`).join('\n')
    );
  }, [migrated, debug]);

  // The schema can declare its own locale (`settings.locale`, which the
  // designer's language picker writes). It was ignored — every form ran as
  // 'en' unless the host also passed the prop. An explicit prop still wins.
  const locale = localeProp ?? migrated.settings?.locale ?? 'en';
  // The schema's own text in that language (`translations`), for the store,
  // the renderer and a server's render alike; the same object without any.
  const schema = useMemo(() => translateSchema(migrated, locale), [migrated, locale]);
  const direction: 'ltr' | 'rtl' =
    schema.settings?.direction ?? (getTextDirection(locale) === 'rtl' ? 'rtl' : 'ltr');
  // Read by the store at validation time, so a language switch translates
  // the next error message without rebuilding the store (and losing input).
  const localeRef = useRef(locale);
  localeRef.current = locale;

  // Handlers are read through a ref so that an inline arrow prop does not
  // force the store to be rebuilt on every render.
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const submittedRef = useRef(false);

  // Rebuild the store when the schema changes.
  //
  // This was previously a `useRef` initialised once, so a schema swapped at
  // runtime kept the old store: new fields had no default values and the
  // compiled field map was stale. It was then keyed on id + version only, so
  // a host changing a form's content without bumping its version — a feature
  // flag, a tenant's extra field, a CMS edit — still validated against the
  // old fields: a removed required field blocked submit invisibly, and a new
  // one went unchecked. The key now includes the fields and settings
  // themselves, and a re-render with an equal schema still keeps the store.
  const contentKey = useMemo(() => fingerprint(schema), [schema]);
  // And when a field type is registered or removed: the store compiles each
  // field from its type, and a type registered after the form first rendered
  // was missed — a wizard's step submitted as a value, an email field went
  // unchecked — until the schema's version changed.
  const registryVersion = useSyncExternalStore(subscribeToRegistry, readRegistryVersion, readRegistryVersion);
  const schemaKey = `${schema.id}@${schema.version}#${contentKey}~${registryVersion}`;
  const prevStoreRef = useRef<{ id: string; store: FormStoreInstance } | null>(null);

  const store = useMemo(() => {
    // An edit to the same form keeps what the user has typed — over the
    // host's initial values, which are for a form's first render. A
    // different form starts from its own.
    const prev = prevStoreRef.current;
    const carried = prev && prev.id === schema.id ? prev.store.getState().values : undefined;

    const next = createFormStore(schema, {
      // What the user typed is carried over, but a reset still goes back to
      // the host's values: carried input was the reset target, so Reset
      // restored what had been typed.
      initialValues,
      values: carried,
      // And where they are: what they have touched, the errors shown.
      from: prev && prev.id === schema.id ? prev.store : undefined,
      onSubmit: async (values) => {
        const result = await handlersRef.current?.onSubmit?.(values);
        // Submitted: the response is finished, so no partial follows it.
        submittedRef.current = true;
        return result;
      },
      onChange: (values) => handlersRef.current?.onChange?.(values),
      onError: (errors) => handlersRef.current?.onError?.(errors),
      locale: () => localeRef.current,
    });

    prevStoreRef.current = { id: schema.id, store: next };
    return next;
    // `initialValues` is deliberately excluded: it is usually a fresh object
    // literal, and rebuilding the store on it would discard user input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schemaKey]);

  // Initial values that change after the form is shown — the usual "fetch
  // the record, then edit it" flow — were ignored, and the form stayed empty.
  // They are loaded while the user has not edited the form; once they have,
  // their input wins. Compared by content: an inline object literal is new on
  // every render.
  const initialKey = useMemo(() => {
    try {
      return JSON.stringify(initialValues ?? null);
    } catch {
      return undefined;
    }
  }, [initialValues]);
  const loadedKey = useRef(initialKey);
  useEffect(() => {
    if (initialKey === undefined || initialKey === loadedKey.current) return;
    loadedKey.current = initialKey;
    if (!store.getState().isDirty) store.getState().reset(initialValues);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKey, store]);

  useImperativeHandle(
    formRef,
    (): FormHandle => ({
      getValues: () => store.getState().values,
      setValues: (values) => store.getState().setValues(values),
      reset: (values) => store.getState().reset(values),
      validate: () => store.getState().validateForm(),
      submit: () => store.getState().submit(),
      setErrors: (errors) => store.getState().setErrors(errors),
    }),
    [store]
  );

  // Error messages are text in the language they were made in. On a switch,
  // the fields showing one are checked again, so they read in the new
  // language — they stayed in the old one until each field was checked again.
  // An error from elsewhere (an action, the server) survives the check.
  // And when the form's language arrives after it opened (Spanish or French,
  // loaded on first use): its strings and errors were English until then.
  const localeVersion = useSyncExternalStore(subscribeToLocales, readLocalesVersion, readLocalesVersion);
  // Asking for the language fetches it, if it is one that loads on first use.
  useEffect(() => void resolveLocale(locale), [locale]);
  const shown = `${locale}#${localeVersion}`;
  const shownLocale = useRef(shown);
  useEffect(() => {
    if (shownLocale.current === shown) return;
    shownLocale.current = shown;
    const { errors, validateField } = store.getState();
    for (const [key, message] of Object.entries(errors)) {
      if (message) void validateField(key);
    }
  }, [shown, store]);

  const resolveRef = useMemo(() => {
    const refToKey = buildRefToKeyMap(schema);
    return (ref: string) => refToKey.get(ref) ?? ref;
  }, [schema]);

  // Field ids were the DOM ids as written, so two forms using `f1` — as the
  // examples do — or one form shown twice had duplicate ids, and a label
  // could name another form's input.
  const generatedPrefix = `kwf-${useId().replace(/[^A-Za-z0-9_-]/g, '')}-`;
  const idPrefix = idPrefixProp ?? generatedPrefix;
  const domId = useMemo(() => {
    const refToId = buildRefToIdMap(schema);
    return (ref: string) => {
      const id = refToId.get(ref);
      return id === undefined ? undefined : `${idPrefix}${id}`;
    };
  }, [schema, idPrefix]);

  // One action scope per mounted form, parented to the global one so
  // `registerAction()` at app startup still reaches every form.
  const actionRegistry = useMemo(() => new ActionRegistry(globalActionRegistry), []);

  // Registering during render (rather than in an effect) means an action is
  // available on the very first `onDidMount` event, which is what a schema
  // author expects.
  //
  // What is registered calls through `actionsRef`, so each call runs the
  // handler from the latest render. The first render's handlers used to be
  // kept: `save: () => api.save(userId)` saved for the first user.
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const registeredNames = actions ? Object.keys(actions).join('|') : '';
  const registered = useRef<string[]>([]);
  useMemo(() => {
    const names = actions ? Object.keys(actions) : [];
    // A name no longer passed stops being this form's action.
    for (const name of registered.current) {
      if (!names.includes(name)) actionRegistry.unregister(name);
    }
    for (const name of names) {
      actionRegistry.register(name, (ctx) => actionsRef.current?.[name]?.(ctx));
    }
    registered.current = names;
    // Re-run only when the *set* of names changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionRegistry, registeredNames]);

  useMemo(() => {
    if (allowedApiHosts) actionRegistry.setAllowedApiHosts(allowedApiHosts);
  }, [actionRegistry, allowedApiHosts]);

  // Read through refs, so a new inline fetcher keeps the cache.
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const ttlRef = useRef(fetchCacheTtl);
  ttlRef.current = fetchCacheTtl;
  const schemaFetch = useMemo(
    () =>
      createSchemaFetch({
        allowedHosts: () => actionRegistry.getAllowedApiHosts(),
        fetcher: () => fetcherRef.current,
        ttl: () => ttlRef.current,
      }),
    [actionRegistry]
  );

  // A debounced action that fires after unmount would run against a dead store.
  useEffect(() => () => actionRegistry.clearTimers(), [actionRegistry]);

  // The `theme` prop was previously accepted and read by nothing. It now
  // stamps the attributes the scoped theme stylesheets key off, so two forms
  // on one page can use different themes and a theme can apply to a subtree.
  // An explicit prop wins; otherwise the schema's own setting applies, so a
  // theme designed in the builder travels with the form it belongs to.
  const effectiveTheme = theme ?? schema.settings?.theme ?? 'default';
  const customTokens =
    typeof effectiveTheme === 'object' && effectiveTheme !== null ? effectiveTheme : undefined;
  // A token map may name the theme it adjusts (`{ base: 'dark', primary: … }`),
  // so a named theme keeps its look with a brand colour on top.
  const themeName =
    typeof effectiveTheme === 'string'
      ? effectiveTheme
      : typeof customTokens?.base === 'string' && customTokens.base
        ? customTokens.base
        : 'custom';

  // Read through the ref, so a new inline handler does not re-render fields.
  const reportRenderError = useMemo(
    () => (error: unknown, field?: FieldDefinition) => handlersRef.current?.onRenderError?.(error, field),
    []
  );

  const events = useFormEvents({ store, schema, handlers: handlersRef, submitted: submittedRef, partialDebounceMs });
  const { reportStepChange } = events;

  const contextValue = useMemo<KraftFormContextValue>(
    () => ({
      schema,
      store,
      theme: themeName,
      locale,
      localesVersion: localeVersion,
      debug,
      registry: componentRegistry,
      actionRegistry,
      resolveRef,
      reportRenderError,
      idPrefix,
      domId,
      direction,
      trustSchemaStyles,
      schemaFetch,
      reportStepChange,
    }),
    [schema, store, themeName, locale, localeVersion, debug, actionRegistry, resolveRef, reportRenderError, idPrefix, domId, direction, trustSchemaStyles, schemaFetch, reportStepChange]
  );

  // The sanitizer reaches HTML-rendering components through the render-mode
  // context. Nesting is fine: the builder wraps this provider in its own
  // RenderModeProvider for design mode, and the inner one wins.
  //
  // An explicit `sanitize` wins; otherwise an enclosing provider's is kept, so
  // a host can configure it once around a builder or a page of forms.
  const parentSanitize = useContext(RenderModeContext).sanitize;
  const effectiveSanitize = sanitize ?? parentSanitize;
  const renderMode = useMemo(
    () => ({ mode: 'runtime' as const, sanitize: effectiveSanitize }),
    [effectiveSanitize]
  );

  const rootStyle = useMemo(() => {
    if (!customTokens) return undefined;
    // A theme object is applied as inline custom properties, which is what
    // the builder's theme editor emits.
    // Token names are custom-property names and values are values: one that
    // closes the declaration (`red} body{…`) or loads something (`url(…)`)
    // is dropped — a theme comes with the schema, which may not be trusted.
    const style: Record<string, string> = Object.fromEntries(
      Object.entries(customTokens)
        .filter(([token, value]) => token !== 'base' && TOKEN_NAME.test(token) && isSafeStyleValue(value))
        .map(([token, value]) => [token.startsWith('--') ? token : `--kwf-${token}`, String(value)])
    );
    // A custom primary with no filled colour of its own: filled surfaces
    // (buttons, checked boxes, selected steps) follow it. The theme's filled
    // colour is resolved where the theme declares it, so without this a
    // brand colour chosen in the theme editor reached text accents and not
    // the Submit button.
    const primary = style['--kwf-primary'];
    if (primary && !style['--kwf-primary-solid']) {
      style['--kwf-primary-solid'] = primary;
      style['--kwf-primary-solid-hover'] =
        style['--kwf-primary-hover'] ?? `color-mix(in srgb, ${primary} 85%, black)`;
    }
    return style as React.CSSProperties;
  }, [customTokens]);

  // Popups (select lists, date pickers, dialogs, tooltips) render into this
  // node inside the form root rather than at the end of <body>, so they keep
  // the form's theme: its custom colours, dark mode and `dir`. Portalled to
  // <body> they lost all three.
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);

  return (
    <KraftFormContext.Provider value={contextValue}>
      <PortalContainerContext.Provider value={portalContainer}>
      <RenderModeContext.Provider value={renderMode}>
        <div
          className={rootClassName ? `kwf-root ${rootClassName}` : 'kwf-root'}
          data-kwf-theme={themeName}
          data-kwf-color-scheme={colorScheme}
          // An explicit direction wins; otherwise follow the locale, so an
          // Arabic or Hebrew form lays out right-to-left.
          dir={schema.settings?.direction ?? (direction === 'rtl' ? 'rtl' : undefined)}
          style={rootStyle}
          onFocus={events.onFocus}
          onBlur={events.onBlur}
        >
          <StyleNonceProvider nonce={nonce}>
            {children}
          </StyleNonceProvider>
          <div ref={setPortalContainer} data-kwf-portal="" />
        </div>
      </RenderModeContext.Provider>
      </PortalContainerContext.Provider>
    </KraftFormContext.Provider>
  );
}

const PortalContainerContext = shared('context:portal', () => createContext<HTMLElement | null>(null));

/**
 * Popups beneath this render into `node` — the renderer's node inside its
 * `<form>` — falling back to the form root's while `node` is not mounted.
 */
export function PortalContainerProvider({ node, children }: { node: HTMLElement | null; children?: React.ReactNode }) {
  const outer = useContext(PortalContainerContext);
  return <PortalContainerContext.Provider value={node ?? outer}>{children}</PortalContainerContext.Provider>;
}

/**
 * Where a component should portal popups: a node inside the form root, so
 * they inherit its theme. `undefined` outside a form (portal to <body>).
 */
export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContainerContext) ?? undefined;
}

const StyleNonceContext = shared('context:styleNonce', () => createContext<string | undefined>(undefined));

/**
 * Gives the components beneath it the nonce for the `<style>` elements they
 * add, as `KraftFormProvider`'s `nonce` does — for a host that renders forms
 * inside its own tree, such as the builder. An inner `nonce` wins; unset,
 * the outer one is kept.
 */
export function StyleNonceProvider({ nonce, children }: { nonce?: string; children?: React.ReactNode }) {
  const outer = useContext(StyleNonceContext);
  return <StyleNonceContext.Provider value={nonce ?? outer}>{children}</StyleNonceContext.Provider>;
}

/** The nonce for a `<style>` element a component adds; `undefined` when none was given. */
export function useStyleNonce(): string | undefined {
  return useContext(StyleNonceContext);
}

/**
 * Which way the form reads, for components that lay out or move by
 * direction — Radix primitives take it as `dir`, which they cannot read from
 * the `dir` attribute: tabs, menus and sliders stayed left to right in a
 * right-to-left form.
 */
export function useTextDirection(): 'ltr' | 'rtl' {
  return useContext(KraftFormContext)?.direction ?? 'ltr';
}

/**
 * Hook to access KraftWizard context
 */
export function useKraftFormContext(): KraftFormContextValue {
  const context = useContext(KraftFormContext);
  if (!context) {
    throw new Error('useKraftFormContext must be used within a KraftFormProvider');
  }
  return context;
}

/**
 * Hook to access form store
 */
export function useFormStore(): FormStoreInstance {
  const { store } = useKraftFormContext();
  return store;
}

/**
 * Subscribe to a slice of form state, re-rendering only when it changes.
 *
 * ```tsx
 * const errors = useFormState((s) => s.errors);
 * ```
 *
 * For custom field components that need more than their own props, such as
 * a container validating a step. Import this rather than `zustand` directly:
 * the store is an implementation detail of `@kraftwizard/forms-core`, and a package
 * that imports it without declaring it breaks under strict installs (pnpm).
 */
export function useFormState<T>(selector: (state: FormStore) => T): T {
  return useStore(useFormStore(), selector);
}

/**
 * Hook to access form schema
 */
export function useFormSchema(): FormSchema {
  const { schema } = useKraftFormContext();
  return schema;
}

export { KraftFormContext };


/**
 * Actions Engine
 * Handles field lifecycle events and custom actions
 */

import type { FieldDefinition } from '../types/schema';
import { safeUrl } from '../security/url';
import { allowedByList } from '../security/fetch';
import { shared } from '../utils/singleton';
import { isSensitiveField } from '../utils/sensitiveValues';

/**
 * Field action types
 */
export type FieldActionType =
  | 'onChange'
  | 'onBlur'
  | 'onFocus'
  | 'onDidMount'
  | 'onWillUnmount'
  | 'onValidate'
  | 'onClick'
  | 'onSubmit';

/**
 * Action context passed to action handlers
 */
export interface ActionContext {
  /** Current field ID */
  fieldId: string;
  /** Field definition */
  field: FieldDefinition;
  /** Current form values */
  values: Record<string, unknown>;
  /** Current field value */
  value: unknown;
  /** Previous value (for onChange) */
  previousValue?: unknown;
  /** Set a field value */
  setValue: (fieldId: string, value: unknown) => void;
  /** Get a field value */
  getValue: (fieldId: string) => unknown;
  /** Set field error */
  setError: (fieldId: string, error: string | undefined) => void;
  /** Trigger field validation */
  validateField: (fieldId: string) => Promise<boolean>;
  /** Submit the form */
  submitForm: () => Promise<void>;
  /** Reset the form */
  resetForm: () => void;
  /** Custom data passed to actions */
  data?: Record<string, unknown>;
  /**
   * The registry this action was dispatched through. Supplied by
   * `executeAction`; handlers use it to reach sibling actions and per-form
   * configuration instead of module state.
   */
  registry?: ActionRegistry;
  /**
   * The element of the field a reference (an `id` or a `name`) names, in this
   * form. Supplied by the renderer.
   */
  findElement?: (ref: string) => HTMLElement | null;
  /**
   * The empty value of the field a reference names, by its type: `[]` for a
   * checkbox group, `false` for a checkbox. Supplied by the renderer.
   */
  emptyValueOf?: (ref: string) => unknown;
  /**
   * What an action that writes values somewhere (`log`) may show: the values
   * without sensitive fields, by the rule `onPartial` keeps, and whether this
   * field's own value is one of them. Supplied by the renderer.
   */
  redacted?: () => { values: Record<string, unknown>; sensitive: boolean };
}

/**
 * Action handler function
 */
export type ActionHandler = (
  context: ActionContext
) => void | Promise<void>;

/**
 * Field action configuration
 */
export interface FieldAction {
  /** Action type */
  type: FieldActionType;
  /** Handler function or registered action name */
  handler: string | ActionHandler;
  /** Whether to prevent default behavior */
  preventDefault?: boolean;
  /** Whether to stop propagation */
  stopPropagation?: boolean;
  /** Debounce delay in ms (for onChange) */
  debounce?: number;
  /** Additional data to pass to handler */
  data?: Record<string, unknown>;
}

/**
 * Built-in actions
 */
/** The methods `callApi` uses. */
const CALL_API_METHODS = /* @__PURE__ */ new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH']);

/** The request headers a schema may set on `callApi`, lower-cased. */
const CALL_API_HEADERS = /* @__PURE__ */ new Set(['content-type', 'accept', 'accept-language']);

/** What a relative URL is resolved against. */
const baseHref = () => (typeof window === 'undefined' ? 'http://localhost/' : window.location.href);

/** Every key the `storeLocal` and `loadLocal` actions use starts with this. */
const LOCAL_PREFIX = 'kraftwizard:';

const builtInActions: Record<string, ActionHandler> = {
  // Log action for debugging. Not the sensitive values: it printed every
  // value, a password with each keystroke, to a console that error trackers
  // and session replays record. Without the renderer's rule, no values.
  log: (ctx) => {
    const safe = ctx.redacted?.();
    const hide = safe ? safe.sensitive : isSensitiveField(ctx.field);
    console.log(`[KraftWizard Action] Field: ${ctx.fieldId}`, {
      value: hide ? '[sensitive]' : ctx.value,
      previousValue: hide ? '[sensitive]' : ctx.previousValue,
      ...(safe && { values: safe.values }),
    });
  },

  // Clear another field
  // Empties the field as its type does: `''` in a checkbox group or a file
  // field broke it.
  clearField: (ctx) => {
    const targetField = ctx.data?.targetField as string;
    if (targetField) {
      ctx.setValue(targetField, ctx.emptyValueOf ? ctx.emptyValueOf(targetField) : '');
    }
  },

  // Copy value to another field
  copyToField: (ctx) => {
    const targetField = ctx.data?.targetField as string;
    if (targetField) {
      ctx.setValue(targetField, ctx.value);
    }
  },

  // Set value of another field
  setFieldValue: (ctx) => {
    const targetField = ctx.data?.targetField as string;
    const value = ctx.data?.value;
    if (targetField && value !== undefined) {
      ctx.setValue(targetField, value);
    }
  },

  // Validate dependent fields
  validateDependents: async (ctx) => {
    const dependentFields = ctx.data?.dependentFields as string[];
    if (dependentFields) {
      for (const fieldId of dependentFields) {
        await ctx.validateField(fieldId);
      }
    }
  },

  // Focus another field
  // The target is a field's id or name, as for every other action; only a
  // raw DOM id used to work, so a name, or any field once ids took the form's
  // prefix, found nothing. An element id outside the form still works.
  focusField: (ctx) => {
    const targetField = ctx.data?.targetField as string;
    if (targetField) {
      const element = ctx.findElement?.(targetField) ?? document.getElementById(targetField);
      if (element) {
        element.focus();
      }
    }
  },

  // Scroll to field
  scrollToField: (ctx) => {
    const targetField = ctx.data?.targetField as string;
    if (targetField) {
      const element = ctx.findElement?.(targetField) ?? document.getElementById(targetField);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  },

  // Show alert/message
  showAlert: (ctx) => {
    const message = ctx.data?.message as string;
    if (message) {
      alert(message);
    }
  },

  // Navigate to URL
  navigate: (ctx) => {
    // A schema is data — it may come from a database, an API, or another
    // user's form. Without this check a `javascript:` URL in a form definition
    // executes on navigation.
    const url = safeUrl(ctx.data?.url as string);
    if (!url) {
      if (ctx.data?.url) {
        console.warn('[KraftWizard] navigate blocked an unsafe URL:', ctx.data.url);
      }
      return;
    }

    if (ctx.data?.newTab) {
      // noopener, or the opened page can reach back through window.opener.
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = url;
    }
  },

  // Call external API (webhook)
  callApi: async (ctx) => {
    const rawUrl = ctx.data?.url as string;
    const method = (ctx.data?.method as string) || 'POST';
    // Only headers that describe the content: a schema's own headers went out
    // as written (an `Authorization` it chose, a forged `X-Requested-With`).
    const given = (ctx.data?.headers as Record<string, string> | undefined) ?? {};
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    for (const [name, value] of Object.entries(given)) {
      if (CALL_API_HEADERS.has(name.toLowerCase()) && typeof value === 'string') headers[name] = value;
    }

    const registry = ctx.registry ?? globalActionRegistry;
    const allowedHosts = registry.getAllowedApiHosts();

    // `callApi` posts the user's form values to a URL named in the schema. If
    // schemas are not fully trusted, that is a data-exfiltration primitive, so
    // the host must opt in by allowlisting hosts — or URL prefixes, to keep a
    // schema to the endpoints meant for it. Off by default.
    const checked = safeUrl(rawUrl, { schemes: ['https', 'http'] });
    const url = checked && allowedByList(new URL(checked, baseHref()), allowedHosts) ? checked : undefined;

    if (rawUrl && allowedHosts.length === 0) {
      console.warn(
        '[KraftWizard] The `callApi` action is disabled until you allowlist hosts:\n' +
          "  import { setAllowedApiHosts } from '@kraftwizard/forms-core';\n" +
          "  setAllowedApiHosts(['api.example.com']);"
      );
      return;
    }

    if (!url) {
      if (rawUrl) console.warn('[KraftWizard] callApi blocked a disallowed URL:', rawUrl);
      return;
    }

    const verb = method.toUpperCase();
    if (!CALL_API_METHODS.has(verb)) {
      console.warn(`[KraftWizard] callApi refused the method ${verb}; it uses ${[...CALL_API_METHODS].join(', ')}.`);
      return;
    }
    // A GET or HEAD request has no body: one was always sent, so fetch threw
    // and every GET failed.
    const hasBody = verb !== 'GET' && verb !== 'HEAD';

    // The field's own value, and the other values only as `fields` lists
    // them: every value in the form — passwords included — went to every
    // endpoint.
    const fields = ctx.data?.fields;
    const values = Array.isArray(fields)
      ? Object.fromEntries(fields.filter((key): key is string => typeof key === 'string' && key in ctx.values).map((key) => [key, ctx.values[key]]))
      : undefined;

    try {
      const response = await fetch(url, {
        method: verb,
        headers,
        body: hasBody ? JSON.stringify({ fieldId: ctx.fieldId, value: ctx.value, ...(values ? { values } : {}) }) : undefined,
      });

      // An error response goes to `onError`, not `onSuccess`: it used to be
      // logged and then handed to `onSuccess` as if it were the answer.
      const handlerName = (response.ok ? ctx.data?.onSuccess : ctx.data?.onError) as string | undefined;
      if (!response.ok) {
        console.error('[KraftWizard Action] API call failed:', response.status, response.statusText);
      }
      const handler = handlerName ? registry.get(handlerName) : undefined;
      if (handler) {
        // No body (204), or one that is not JSON, is `null` rather than a throw.
        const text = await response.text();
        let body: unknown = null;
        try {
          body = text ? JSON.parse(text) : null;
        } catch {
          body = text;
        }
        await handler({ ...ctx, data: { ...ctx.data, response: body, status: response.status } });
      }
    } catch (error) {
      console.error('[KraftWizard Action] API call error:', error);
    }
  },

  // Store value in localStorage, under the forms' own namespace. The key came
  // from the schema as written, so a schema could read or overwrite any key
  // of the host page's origin — a session token, another app's state.
  storeLocal: (ctx) => {
    const key = ctx.data?.key as string;
    if (key) {
      localStorage.setItem(`${LOCAL_PREFIX}${key}`, JSON.stringify(ctx.value));
    }
  },

  // Load value from localStorage, from the same namespace.
  loadLocal: (ctx) => {
    const key = ctx.data?.key as string;
    const targetField = ctx.data?.targetField as string || ctx.fieldId;
    if (key) {
      try {
        const value = localStorage.getItem(`${LOCAL_PREFIX}${key}`);
        if (value) {
          ctx.setValue(targetField, JSON.parse(value));
        }
      } catch {
        // Ignore parse errors
      }
    }
  },

  // Submit form. A failing onSubmit has been reported through onError; it is
  // not an error in the action.
  submit: async (ctx) => {
    await ctx.submitForm().catch(() => {});
  },

  // Reset form
  reset: (ctx) => {
    ctx.resetForm();
  },
};

/**
 * A scope for custom actions, pending debounce timers and `callApi` policy.
 *
 * All three used to be module-level singletons, which broke three things that
 * matter in production:
 *
 * - **SSR.** `allowedApiHosts` set while rendering one request leaked into the
 *   next, because a Node process serves many users from one module instance.
 * - **Two forms on a page.** Debounce timers were keyed by `fieldId` alone, so
 *   an `email` field in form A cancelled the pending action of an `email` field
 *   in form B.
 * - **Unmount.** Nothing cleared the timers, so an action could fire against a
 *   store belonging to a form that had already gone away.
 *
 * `KraftFormProvider` creates one registry per form, parented to the global
 * registry, so an app can still call `registerAction()` once at startup and
 * have every form see it — while per-form overrides shadow it.
 */
export class ActionRegistry {
  private readonly actions = new Map<string, ActionHandler>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** `null` means "inherit"; `[]` means "explicitly disabled here". */
  private hosts: string[] | null = null;
  private readonly parent: ActionRegistry | null;

  constructor(parent: ActionRegistry | null = null) {
    this.parent = parent;
  }

  /** Register a custom action in this scope. */
  register(name: string, handler: ActionHandler): void {
    this.actions.set(name, handler);
  }

  /** Remove a custom action from this scope. Inherited ones become visible again. */
  unregister(name: string): void {
    this.actions.delete(name);
  }

  /** Resolve a handler: own scope, then ancestors, then built-ins. */
  get(name: string): ActionHandler | undefined {
    return this.actions.get(name) ?? this.parent?.get(name) ?? builtInActions[name];
  }

  /**
   * Every usable action name, built-ins plus registered customs.
   *
   * The builder's action editor lists these rather than a hardcoded set, so it
   * can never offer a handler the engine does not implement.
   */
  names(): string[] {
    const inherited = this.parent ? this.parent.names() : Object.keys(builtInActions);
    return [...new Set([...inherited, ...this.actions.keys()])].sort();
  }

  /** Allowlist hosts for `callApi` in this scope. Pass `[]` to disable it. */
  setAllowedApiHosts(hosts: string[]): void {
    this.hosts = [...hosts];
  }

  /** Hosts currently permitted for `callApi`, inherited if unset here. */
  getAllowedApiHosts(): string[] {
    if (this.hosts !== null) return [...this.hosts];
    return this.parent?.getAllowedApiHosts() ?? [];
  }

  /** Schedule an action, replacing any pending run for the same field+event. */
  debounce(key: string, action: FieldAction, context: ActionContext): void {
    const existing = this.timers.get(key);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(() => {
      this.timers.delete(key);
      void executeAction(action, context, this);
    }, action.debounce || 300);

    this.timers.set(key, timer);
  }

  /** Drop every pending debounced action in this scope. Call on unmount. */
  clearTimers(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  /** Number of pending debounced actions. Exposed for tests. */
  get pendingCount(): number {
    return this.timers.size;
  }
}

/**
 * The process-wide registry.
 *
 * `registerAction()` and friends operate on this so app-level setup stays a
 * one-liner. Per-form registries inherit from it.
 */
export const globalActionRegistry = shared('actions', () => new ActionRegistry());

/** Register a custom action globally. */
export function registerAction(name: string, handler: ActionHandler): void {
  globalActionRegistry.register(name, handler);
}

/** Unregister a global custom action. */
export function unregisterAction(name: string): void {
  globalActionRegistry.unregister(name);
}

/** Get an action handler by name from the global registry. */
export function getActionHandler(name: string): ActionHandler | undefined {
  return globalActionRegistry.get(name);
}

/** Every action name available globally, built-ins plus registered customs. */
export function getRegisteredActionNames(): string[] {
  return globalActionRegistry.names();
}

/**
 * Allowlist hosts the `callApi` action may contact.
 *
 * Empty means `callApi` is disabled, which is the default. The action posts
 * form values to a URL taken from the schema, so an unrestricted version lets
 * anyone who can author a schema exfiltrate what users type.
 */
export function setAllowedApiHosts(hosts: string[]): void {
  globalActionRegistry.setAllowedApiHosts(hosts);
}

/** Hosts currently permitted for `callApi` globally. */
export function getAllowedApiHosts(): string[] {
  return globalActionRegistry.getAllowedApiHosts();
}

/**
 * Execute an action.
 *
 * `registry` defaults to the global scope so existing callers keep working;
 * the renderer passes the form's own registry.
 */
export async function executeAction(
  action: FieldAction,
  context: ActionContext,
  registry: ActionRegistry = context.registry ?? globalActionRegistry
): Promise<void> {
  const handler =
    typeof action.handler === 'function' ? action.handler : registry.get(action.handler);

  if (!handler) {
    console.warn(`[KraftWizard] Action handler not found: ${action.handler}`);
    return;
  }

  try {
    await handler({
      ...context,
      registry,
      data: { ...context.data, ...action.data },
    });
  } catch (error) {
    console.error(`[KraftWizard] Action execution error:`, error);
  }
}

/**
 * Execute an action after its debounce delay, replacing any pending run.
 *
 * Keyed by field *and* event so an `onChange` action does not cancel the same
 * field's `onBlur` action.
 */
export function executeDebouncedAction(
  fieldId: string,
  action: FieldAction,
  context: ActionContext,
  registry: ActionRegistry = context.registry ?? globalActionRegistry,
  slot = 0
): void {
  // Keyed by the action's place in its list as well: two debounced actions
  // on one event shared a timer, and only the last of them ever ran.
  registry.debounce(`${fieldId}-${action.type}-${slot}`, action, context);
}

/** Clear pending debounced actions in the global registry. */
export function clearAllDebounceTimers(): void {
  globalActionRegistry.clearTimers();
}

export { builtInActions };


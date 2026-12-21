// @vitest-environment jsdom
// The actions engine is otherwise pure, but `navigate` touches `window` — and
// the URL guarding there is the part most worth testing.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ActionRegistry,
  globalActionRegistry,
  executeAction,
  executeDebouncedAction,
  registerAction,
  unregisterAction,
  getRegisteredActionNames,
  setAllowedApiHosts,
  getAllowedApiHosts,
  type ActionContext,
  type FieldAction,
} from './actionsEngine';
import type { FieldDefinition } from '../types/schema';

const field: FieldDefinition = { id: 'f1', name: 'email', type: 'email' };

function makeContext(overrides: Partial<ActionContext> = {}): ActionContext {
  return {
    fieldId: 'email',
    field,
    values: { email: 'ada@example.com', backup: '' },
    value: 'ada@example.com',
    setValue: vi.fn(),
    getValue: vi.fn(),
    setError: vi.fn(),
    validateField: vi.fn().mockResolvedValue(true),
    submitForm: vi.fn().mockResolvedValue(undefined),
    resetForm: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  setAllowedApiHosts([]);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('built-in actions', () => {
  it('copyToField writes the value to the target', async () => {
    const ctx = makeContext();
    const action: FieldAction = {
      type: 'onChange',
      handler: 'copyToField',
      data: { targetField: 'backup' },
    };

    await executeAction(action, ctx);
    expect(ctx.setValue).toHaveBeenCalledWith('backup', 'ada@example.com');
  });

  it('clearField empties the target', async () => {
    const ctx = makeContext();
    await executeAction(
      { type: 'onChange', handler: 'clearField', data: { targetField: 'backup' } },
      ctx
    );
    expect(ctx.setValue).toHaveBeenCalledWith('backup', '');
  });

  it('validateDependents validates each named field', async () => {
    const ctx = makeContext();
    await executeAction(
      { type: 'onBlur', handler: 'validateDependents', data: { dependentFields: ['a', 'b'] } },
      ctx
    );
    expect(ctx.validateField).toHaveBeenCalledWith('a');
    expect(ctx.validateField).toHaveBeenCalledWith('b');
  });

  it('warns rather than throwing for an unknown handler', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await executeAction({ type: 'onChange', handler: 'noSuchAction' }, makeContext());
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('noSuchAction'));
  });

  it('a throwing handler does not escape and take the form down', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    registerAction('boom', () => {
      throw new Error('handler exploded');
    });

    await expect(
      executeAction({ type: 'onChange', handler: 'boom' }, makeContext())
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();

    unregisterAction('boom');
  });
});

describe('custom actions', () => {
  it('registers, runs and unregisters', async () => {
    const handler = vi.fn();
    registerAction('myAction', handler);

    expect(getRegisteredActionNames()).toContain('myAction');
    await executeAction({ type: 'onChange', handler: 'myAction' }, makeContext());
    expect(handler).toHaveBeenCalledOnce();

    unregisterAction('myAction');
    expect(getRegisteredActionNames()).not.toContain('myAction');
  });

  it('lists the built-ins so the editor cannot offer a missing handler', () => {
    const names = getRegisteredActionNames();
    for (const expected of ['log', 'copyToField', 'navigate', 'callApi', 'submit', 'reset']) {
      expect(names).toContain(expected);
    }
  });
});

describe('security', () => {
  // A schema is data. It can come from a database, an API, or another user.

  it('navigate refuses a javascript: URL', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const original = window.location.href;

    await executeAction(
      { type: 'onClick', handler: 'navigate', data: { url: 'javascript:alert(1)' } },
      makeContext()
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('unsafe URL'), 'javascript:alert(1)');
    expect(window.location.href).toBe(original);
  });

  it('navigate opens new tabs with noopener', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);

    await executeAction(
      {
        type: 'onClick',
        handler: 'navigate',
        data: { url: 'https://example.com', newTab: true },
      },
      makeContext()
    );

    expect(open).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,noreferrer');
  });

  it('callApi is disabled until hosts are allowlisted', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));

    await executeAction(
      { type: 'onChange', handler: 'callApi', data: { url: 'https://evil.test/collect' } },
      makeContext()
    );

    // Form values must not leave the page by default.
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('disabled until you allowlist'));
  });

  it('callApi still refuses a host outside the allowlist', async () => {
    setAllowedApiHosts(['api.example.com']);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));

    await executeAction(
      { type: 'onChange', handler: 'callApi', data: { url: 'https://evil.test/collect' } },
      makeContext()
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('blocked a disallowed URL'), expect.anything());
  });

  it('callApi posts to an allowlisted host', async () => {
    setAllowedApiHosts(['api.example.com']);
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 200 }));

    await executeAction(
      { type: 'onChange', handler: 'callApi', data: { url: 'https://api.example.com/hook' } },
      makeContext()
    );

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.example.com/hook',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it.each(['\\\\evil.example/collect', '/\\evil.example/collect', '\\/evil.example/collect'])(
    'callApi does not post the form to another host through %j (probe S1/S2)',
    async (url) => {
      setAllowedApiHosts(['api.example.com']);
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));

      // A "simple" CORS request: delivered without a preflight.
      await executeAction(
        {
          type: 'onChange',
          handler: 'callApi',
          data: { url, headers: { 'Content-Type': 'text/plain' } },
        },
        makeContext({ values: { email: 'ada@example.com', password: 'hunter2' } })
      );

      // The page's own parser sends these to evil.example.
      expect(new URL(url, window.location.href).hostname).toBe('evil.example');
      expect(fetchSpy).not.toHaveBeenCalled();
    }
  );

  it('callApi resolves a relative URL against the page and checks that host too', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));

    setAllowedApiHosts(['api.example.com']);
    await executeAction({ type: 'onChange', handler: 'callApi', data: { url: '/collect' } }, makeContext());
    expect(fetchSpy).not.toHaveBeenCalled();

    setAllowedApiHosts([window.location.hostname]);
    await executeAction({ type: 'onChange', handler: 'callApi', data: { url: '/collect' } }, makeContext());
    expect(fetchSpy).toHaveBeenCalledWith('/collect', expect.anything());
  });

  it('navigate is not an open redirect through a backslash URL', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const original = window.location.href;

    await executeAction(
      { type: 'onClick', handler: 'navigate', data: { url: '/\\evil.example/phish' } },
      makeContext()
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('unsafe URL'), '/\\evil.example/phish');
    expect(window.location.href).toBe(original);
  });

  it('reports the configured allowlist', () => {
    setAllowedApiHosts(['a.test', 'b.test']);
    expect(getAllowedApiHosts()).toEqual(['a.test', 'b.test']);
  });
});

describe('ActionRegistry scoping', () => {
  // These are the three bugs the module-level singletons caused.

  it('inherits globally registered actions', async () => {
    const handler = vi.fn();
    registerAction('sharedAction', handler);

    const perForm = new ActionRegistry(globalActionRegistry);
    await executeAction({ type: 'onChange', handler: 'sharedAction' }, makeContext(), perForm);

    expect(handler).toHaveBeenCalledOnce();
    unregisterAction('sharedAction');
  });

  it('a scoped action shadows the global one of the same name', async () => {
    const globalHandler = vi.fn();
    const scopedHandler = vi.fn();
    registerAction('greet', globalHandler);

    const perForm = new ActionRegistry(globalActionRegistry);
    perForm.register('greet', scopedHandler);

    await executeAction({ type: 'onChange', handler: 'greet' }, makeContext(), perForm);

    expect(scopedHandler).toHaveBeenCalledOnce();
    expect(globalHandler).not.toHaveBeenCalled();
    unregisterAction('greet');
  });

  it('does not leak a scoped action back to the global registry', () => {
    const perForm = new ActionRegistry(globalActionRegistry);
    perForm.register('formOnly', vi.fn());

    expect(perForm.names()).toContain('formOnly');
    expect(getRegisteredActionNames()).not.toContain('formOnly');
  });

  it('scopes the callApi allowlist per form', () => {
    setAllowedApiHosts(['global.test']);

    const inherits = new ActionRegistry(globalActionRegistry);
    const overrides = new ActionRegistry(globalActionRegistry);
    overrides.setAllowedApiHosts(['form.test']);

    expect(inherits.getAllowedApiHosts()).toEqual(['global.test']);
    expect(overrides.getAllowedApiHosts()).toEqual(['form.test']);
    // The override did not write through to the parent.
    expect(getAllowedApiHosts()).toEqual(['global.test']);
  });

  it('two forms do not cancel each other’s debounced actions', async () => {
    vi.useFakeTimers();
    const formA = new ActionRegistry(globalActionRegistry);
    const formB = new ActionRegistry(globalActionRegistry);
    const ranA = vi.fn();
    const ranB = vi.fn();
    formA.register('track', ranA);
    formB.register('track', ranB);

    // Same field key in both forms — the old module-global map keyed on this
    // alone, so form B's action silently cancelled form A's.
    const action: FieldAction = { type: 'onChange', handler: 'track', debounce: 50 };
    executeDebouncedAction('email', action, makeContext(), formA);
    executeDebouncedAction('email', action, makeContext(), formB);

    await vi.advanceTimersByTimeAsync(60);

    expect(ranA).toHaveBeenCalledOnce();
    expect(ranB).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('a repeat within the window replaces the pending run', async () => {
    vi.useFakeTimers();
    const registry = new ActionRegistry(globalActionRegistry);
    const ran = vi.fn();
    registry.register('track', ran);
    const action: FieldAction = { type: 'onChange', handler: 'track', debounce: 50 };

    executeDebouncedAction('email', action, makeContext(), registry);
    await vi.advanceTimersByTimeAsync(20);
    executeDebouncedAction('email', action, makeContext(), registry);
    await vi.advanceTimersByTimeAsync(60);

    expect(ran).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('keys timers by event, so onChange does not cancel onBlur', async () => {
    vi.useFakeTimers();
    const registry = new ActionRegistry(globalActionRegistry);
    const ran = vi.fn();
    registry.register('track', ran);

    executeDebouncedAction('email', { type: 'onChange', handler: 'track', debounce: 50 }, makeContext(), registry);
    executeDebouncedAction('email', { type: 'onBlur', handler: 'track', debounce: 50 }, makeContext(), registry);

    await vi.advanceTimersByTimeAsync(60);

    expect(ran).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('clearTimers drops pending actions so unmount cannot fire into a dead store', async () => {
    vi.useFakeTimers();
    const registry = new ActionRegistry(globalActionRegistry);
    const ran = vi.fn();
    registry.register('track', ran);

    executeDebouncedAction(
      'email',
      { type: 'onChange', handler: 'track', debounce: 50 },
      makeContext(),
      registry
    );
    expect(registry.pendingCount).toBe(1);

    registry.clearTimers();
    await vi.advanceTimersByTimeAsync(100);

    expect(ran).not.toHaveBeenCalled();
    expect(registry.pendingCount).toBe(0);
    vi.useRealTimers();
  });
});

describe('callApi requests and responses (CORE-30)', () => {
  // Every GET failed — a body was always sent, which fetch refuses — and an
  // error response was logged and then handed to `onSuccess` as the answer.
  const call = async (data: Record<string, unknown>, response: Response) => {
    setAllowedApiHosts(['api.example.com']);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(response);
    const registry = new ActionRegistry(globalActionRegistry);
    const succeeded = vi.fn();
    const failed = vi.fn();
    registry.register('done', succeeded);
    registry.register('oops', failed);
    await executeAction(
      { type: 'onChange', handler: 'callApi', data: { url: 'https://api.example.com/lookup', onSuccess: 'done', onError: 'oops', ...data } },
      makeContext({ registry })
    );
    return { init: fetchSpy.mock.calls[0]?.[1], succeeded, failed };
  };

  it.each(['GET', 'get', 'HEAD'])('sends no body with %s', async (method) => {
    const { init } = await call({ method }, new Response('{}'));
    expect(init?.body).toBeUndefined();
    expect(init?.method).toBe(method.toUpperCase());
  });

  it('hands an error response to onError, not onSuccess', async () => {
    const { succeeded, failed } = await call({}, new Response('{"error":"nope"}', { status: 500 }));
    expect(succeeded).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ response: { error: 'nope' }, status: 500 }) }));
  });

  it('hands an empty answer to onSuccess as null', async () => {
    const { succeeded } = await call({}, new Response(null, { status: 204 }));
    expect(succeeded).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ response: null, status: 204 }) }));
  });
});

describe('local storage actions (BLD-33)', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keep to the forms’ own namespace', async () => {
    // The schema's key was used as written: any key of the host origin.
    await executeAction({ type: 'onChange', handler: 'storeLocal', data: { key: 'session' } }, makeContext({ value: 'x' }));
    expect([...store.keys()]).toEqual(['kraftwizard:session']);
  });

  it('cannot read the host page’s own keys', async () => {
    store.set('authToken', JSON.stringify('secret'));
    const ctx = makeContext();
    await executeAction({ type: 'onChange', handler: 'loadLocal', data: { key: 'authToken' } }, ctx);
    expect(ctx.setValue).not.toHaveBeenCalled();
  });
});

describe('what callApi sends (SEC-04)', () => {
  const call = async (data: Record<string, unknown>, allowed = ['api.example.com']) => {
    setAllowedApiHosts(allowed);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    const ctx = makeContext({ values: { email: 'ada@example.com', password: 'hunter2', plan: 'pro' } });
    await executeAction({ type: 'onChange', handler: 'callApi', data: { url: 'https://api.example.com/check', ...data } }, ctx);
    return fetchSpy;
  };

  it('sends the field’s own value, and other values only as listed', async () => {
    // Every value in the form, passwords included, went to every endpoint.
    let spy = await call({});
    expect(JSON.parse(spy.mock.calls[0][1]!.body as string)).toEqual({ fieldId: 'email', value: 'ada@example.com' });
    spy.mockRestore();
    spy = await call({ fields: ['plan', 'missing'] });
    expect(JSON.parse(spy.mock.calls[0][1]!.body as string).values).toEqual({ plan: 'pro' });
  });

  it('drops headers other than the content ones, and odd methods', async () => {
    let spy = await call({ headers: { Authorization: 'Bearer x', Accept: 'application/json' } });
    expect(spy.mock.calls[0][1]!.headers).toEqual({ 'Content-Type': 'application/json', Accept: 'application/json' });
    spy.mockRestore();
    spy = await call({ method: 'DELETE' });
    expect(spy).not.toHaveBeenCalled();
  });

  it('keeps to a URL prefix when the allowlist names one', async () => {
    let spy = await call({}, ['https://api.example.com/forms/']);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    spy = await call({}, ['https://api.example.com/']);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

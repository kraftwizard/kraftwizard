import { describe, it, expect, vi } from 'vitest';
import { FieldTypeRegistry } from './descriptor';

const descriptor = (type: string, aliases?: string[]) =>
  ({ type, aliases, component: () => null, label: type, category: 'field' }) as never;

describe('FieldTypeRegistry changes', () => {
  // The designer's palette lists what is registered, including types
  // registered after it opened (BLD-18); it needs to hear about them.
  it('tells subscribers about registrations and removals, and moves its version', () => {
    const registry = new FieldTypeRegistry();
    const listener = vi.fn();
    const unsubscribe = registry.subscribe(listener);
    const start = registry.getVersion();

    registry.register(descriptor('stars', ['rating5']));
    registry.unregister('rating5');
    registry.clear();
    expect(listener).toHaveBeenCalledTimes(3);
    expect(registry.getVersion()).toBe(start + 3);

    unsubscribe();
    registry.register(descriptor('stars'));
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('says nothing when asked to remove a type it does not have', () => {
    const registry = new FieldTypeRegistry();
    const listener = vi.fn();
    registry.subscribe(listener);
    expect(registry.unregister('nothing')).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('replacing and removing types (LAY-10)', () => {
  const stub = (() => null) as never;

  it('leaves an alias another type has taken when removing a type', () => {
    // It was deleted with the type that first had it.
    const registry = new FieldTypeRegistry();
    registry.register({ type: 'select', component: stub, label: 'Select', aliases: ['dropdown'] });
    registry.register({ type: 'appDropdown', component: stub, label: 'App dropdown', aliases: ['dropdown'] });
    registry.unregister('select');
    expect(registry.get('dropdown')?.type).toBe('appDropdown');
  });

  it('says so in development when a type replaces another', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const registry = new FieldTypeRegistry();
    registry.register({ type: 'text', component: (() => null) as never, label: 'Text' });
    registry.register({ type: 'text', component: (() => 'mine') as never, label: 'My text' });
    expect(warn.mock.calls.flat().join(' ')).toContain('"text"');
    warn.mockRestore();
    vi.unstubAllEnvs();
  });
});

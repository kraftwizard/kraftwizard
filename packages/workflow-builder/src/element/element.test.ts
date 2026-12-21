import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { leadRouting } from '../test/fixtures';
import fr from '../locales/fr';
import { defineWorkflowElements, ELEMENT_EVENTS, eventName, type RunListElement, type WorkflowBuilderElement } from '.';

const tick = () => act(async () => new Promise<void>((r) => setTimeout(r, 0)));

afterEach(() => {
  document.body.innerHTML = '';
});

/** An editor element in the page, with the lead-routing workflow. */
async function builder(attrs: Record<string, string> = {}): Promise<WorkflowBuilderElement> {
  defineWorkflowElements();
  const el = document.createElement('kw-workflow-builder');
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.definition = leadRouting();
  act(() => {
    document.body.append(el);
  });
  await tick();
  return el;
}

describe('custom elements (EMB-09)', () => {
  it('registers the three elements once, under a prefix the host can choose', () => {
    expect(defineWorkflowElements()).toEqual({ builder: 'kw-workflow-builder', runList: 'kw-run-list', runInspector: 'kw-run-inspector' });
    expect(() => defineWorkflowElements()).not.toThrow();
    expect(defineWorkflowElements({ prefix: 'acme' }).builder).toBe('acme-workflow-builder');
    expect(customElements.get('acme-run-inspector')).toBeTruthy();
    expect(() => defineWorkflowElements({ prefix: 'Bad Prefix' })).toThrow(/prefix/);
  });

  it('renders the editor from its properties and gives the handle’s methods', async () => {
    const el = await builder();
    expect(el.querySelectorAll('.kwwb-node')).toHaveLength(4);
    expect(el.style.display).toBe('block');
    expect(el.getDefinition().nodes.map((n) => n.id)).toEqual(['form', 'check', 'email', 'tag']);
    act(() => el.setDefinition({ ...leadRouting(), nodes: leadRouting().nodes.slice(0, 1), edges: [] }));
    await tick();
    expect(el.querySelectorAll('.kwwb-node')).toHaveLength(1);
  });

  it('replaces the workflow when a framework sets the definition after the element is in the page, as Angular does', async () => {
    defineWorkflowElements();
    const el = document.createElement('kw-workflow-builder');
    act(() => {
      document.body.append(el);
    });
    await tick();
    expect(el.querySelectorAll('.kwwb-node')).toHaveLength(0);
    act(() => {
      el.definition = leadRouting();
    });
    await tick();
    expect(el.querySelectorAll('.kwwb-node')).toHaveLength(4);
  });

  it('keeps undo and unsaved changes when a two-way binding sets back the definition it was given (G-20)', async () => {
    const el = await builder();
    // Vue's v-model and Angular's [(definition)] set the property from each change, as a copy. Before G-20 that looped.
    let sets = 0;
    el.addEventListener('kw-change', (e) => {
      if (++sets < 20) el.definition = structuredClone((e as CustomEvent).detail);
    });
    await tick();
    act(() => el.select('tag'));
    act(() => {
      el.querySelector('.kwwb')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });
    await tick();
    expect(el.getDefinition().nodes).toHaveLength(3);
    expect(el.isDirty()).toBe(true);
    expect(sets).toBe(1);
    act(() => el.undo());
    await tick();
    expect(el.getDefinition().nodes).toHaveLength(4);
    // A different definition still replaces the workflow.
    act(() => {
      el.definition = { ...leadRouting(), nodes: leadRouting().nodes.slice(0, 1), edges: [] };
    });
    await tick();
    expect(el.getDefinition().nodes).toHaveLength(1);
    expect(el.isDirty()).toBe(false);
  });

  it('takes a property set before the element was defined', async () => {
    const el = document.createElement('pre1-workflow-builder') as WorkflowBuilderElement;
    el.definition = leadRouting();
    document.body.append(el);
    act(() => {
      defineWorkflowElements({ prefix: 'pre1' });
    });
    await tick();
    expect(el.querySelectorAll('.kwwb-node')).toHaveLength(4);
  });

  it('reads simple props from attributes: language, direction, read-only and size', async () => {
    const el = await builder({ locale: 'fr', dir: 'rtl', 'read-only': '', height: '500' });
    el.messages = fr;
    await tick();
    const root = el.querySelector('.kw-root')!;
    expect(root.getAttribute('lang')).toBe('fr');
    expect(root.getAttribute('dir')).toBe('rtl');
    expect(el.querySelector(`[aria-label="${fr['tb.undo']}"]`)).toBeTruthy();
    expect(el.querySelector('.kwwb')?.classList.contains('kwwb-readonly')).toBe(true);
    // A bare number is pixels, as `height={500}` is in React.
    expect(el.querySelector<HTMLElement>('.kwwb')?.style.getPropertyValue('--kwwb-h')).toBe('500px');
    el.setAttribute('dir', 'ltr');
    await tick();
    expect(root.getAttribute('dir')).toBe('ltr');
  });

  it('fires each callback as a kw- event, and uses a property’s return value', async () => {
    const el = await builder({ chrome: 'full' });
    const selected = vi.fn();
    el.addEventListener('kw-select', (e) => selected((e as CustomEvent).detail));
    await tick();
    act(() => el.select('check'));
    expect(selected).toHaveBeenCalledWith('check');

    const onSave = vi.fn(async () => ({ revision: 2 }));
    const saved = vi.fn();
    el.onSave = onSave;
    el.addEventListener('kw-save', saved);
    await tick();
    await act(async () => {
      await el.save();
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(saved).toHaveBeenCalledTimes(1);
  });

  it('leaves out a callback nobody listens to, as React leaves out a missing prop', async () => {
    const el = await builder({ chrome: 'full' });
    expect(el.querySelector('.kwwb-publish')).toBeNull();
    const listener = vi.fn();
    el.addEventListener('kw-publish', listener);
    await tick();
    expect(el.querySelector('.kwwb-publish')).toBeTruthy();
    el.removeEventListener('kw-publish', listener);
    await tick();
    expect(el.querySelector('.kwwb-publish')).toBeNull();
  });

  it('names events after their callbacks', () => {
    expect(eventName('onSampleInputChange')).toBe('kw-sample-input-change');
    expect(ELEMENT_EVENTS.builder).toContain('kw-save');
    expect(ELEMENT_EVENTS.runInspector).toContain('kw-decide');
    expect(ELEMENT_EVENTS.runList).toEqual(['kw-open', 'kw-error']);
  });

  it('wraps the run list, and unmounts when removed', async () => {
    defineWorkflowElements();
    const el = document.createElement('kw-run-list') as RunListElement;
    el.load = async () => ({ runs: [], next: null });
    act(() => {
      document.body.append(el);
    });
    await tick();
    expect(el.querySelector('.kwrl')).toBeTruthy();
    act(() => el.remove());
    await tick();
    expect(el.childElementCount).toBe(0);
  });

  it('says plainly when a method is called before the element is in the page', () => {
    defineWorkflowElements();
    const el = document.createElement('kw-workflow-builder');
    expect(() => el.fit()).toThrow(/isn't in the page yet/);
  });
});

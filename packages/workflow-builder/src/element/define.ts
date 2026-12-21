/**
 * Turns a React component into a custom element, so Vue, Angular and
 * plain JavaScript hosts can use the editor without writing React. The element
 * renders into itself (no shadow root), so the package's stylesheet applies as
 * it does for React hosts.
 *
 * - Every prop is a property of the element: `el.definition = …`.
 * - Simple props are attributes too: `<kw-workflow-builder locale="fr">`.
 * - Every `onX` callback is also a DOM event, `kw-x`, whose `detail` is the
 *   callback's argument (or its arguments, as an array, when it has several).
 *   A callback the component waits on, such as `onSave`, is set as a property:
 *   its return value is what the component gets. A callback with neither a
 *   property nor a listener isn't passed at all, as in React.
 * - The component's handle methods are methods of the element: `el.fit()`.
 */
import { createElement, createRef, type ComponentType, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';

/** An attribute and the prop it sets: text, a flag, or a size (a bare number is pixels). */
export interface AttributeSpec {
  prop: string;
  type: 'string' | 'boolean' | 'size';
}

export interface ElementSpec {
  /** Every prop of the component. */
  props: readonly string[];
  /** Attributes by name, e.g. `license-key`. */
  attributes: Record<string, AttributeSpec>;
  /** The handle's methods, from the component's ref. */
  methods: readonly string[];
  /**
   * Props the component reads once, on mount, and how to apply a new value
   * after that: frameworks such as Angular set properties after the element
   * is in the page.
   */
  later?: Record<string, (handle: Record<string, (...args: unknown[]) => unknown>, value: unknown) => void>;
  /** A callback whose event's `detail` isn't its arguments: `onChange`'s stays the definition, for two-way bindings. */
  details?: Record<string, (args: unknown[]) => unknown>;
}

/** `onSampleInputChange` → `kw-sample-input-change`. */
export const eventName = (prop: string) => `kw-${prop.slice(2).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^-/, '')}`;

const isCallback = (prop: string) => /^on[A-Z]/.test(prop);

/** Props the element itself already has; they come in through attributes instead (`class` styles the element). */
const NATIVE = new Set(['className', 'dir']);

/** Defines the element class for a component. Call it only in a browser, from {@link defineWorkflowElements}. */
export function elementClass(Component: ComponentType<Record<string, unknown>>, spec: ElementSpec): CustomElementConstructor {
  class ReactElement extends HTMLElement {
    static get observedAttributes() {
      return Object.keys(spec.attributes);
    }

    #props: Record<string, unknown> = {};
    #listeners = new Map<string, number>();
    #root: Root | null = null;
    #handle = createRef<Record<string, (...args: unknown[]) => unknown>>();
    #queued = false;

    constructor() {
      super();
      // A property set before the element was upgraded sits on the instance; move it into the props.
      for (const prop of spec.props) {
        if (NATIVE.has(prop) || !Object.prototype.hasOwnProperty.call(this, prop)) continue;
        const value = (this as unknown as Record<string, unknown>)[prop];
        delete (this as unknown as Record<string, unknown>)[prop];
        this.#props[prop] = value;
      }
    }

    connectedCallback() {
      // A custom element is inline by default; the editor needs a block. The host's own style wins.
      if (!this.style.display) this.style.display = 'block';
      if (!this.#root) {
        this.#root = createRoot(this);
        // The first render is synchronous, so the handle's methods work as soon as the element is in the page.
        flushSync(() => this.#render());
      }
    }

    disconnectedCallback() {
      // Moving the element fires disconnect then connect; only a removal that lasts unmounts.
      queueMicrotask(() => {
        if (this.isConnected || !this.#root) return;
        this.#root.unmount();
        this.#root = null;
      });
    }

    attributeChangedCallback(name: string, _old: string | null, value: string | null) {
      const a = spec.attributes[name];
      if (!a) return;
      this.#props[a.prop] =
        a.type === 'boolean' ? value !== null && value !== 'false' : value === null ? undefined : a.type === 'size' && /^\d+(\.\d+)?$/.test(value) ? Number(value) : value;
      this.#schedule();
    }

    addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) {
      super.addEventListener(type, listener, options);
      if (listener && type.startsWith('kw-')) {
        this.#listeners.set(type, (this.#listeners.get(type) ?? 0) + 1);
        this.#schedule();
      }
    }

    removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) {
      super.removeEventListener(type, listener, options);
      if (listener && this.#listeners.get(type)) {
        this.#listeners.set(type, this.#listeners.get(type)! - 1);
        this.#schedule();
      }
    }

    /** Sets a prop, as a property would. */
    setProp(prop: string, value: unknown) {
      const changed = this.#props[prop] !== value;
      this.#props[prop] = value;
      const apply = spec.later?.[prop];
      if (apply && changed && this.#handle.current) apply(this.#handle.current, value);
      this.#schedule();
    }

    #schedule() {
      if (this.#queued || !this.#root) return;
      this.#queued = true;
      queueMicrotask(() => {
        this.#queued = false;
        this.#render();
      });
    }

    #render() {
      if (!this.#root) return;
      const props: Record<string, unknown> = { ref: this.#handle as Ref<unknown> };
      for (const prop of spec.props) {
        const own = this.#props[prop];
        if (!isCallback(prop)) {
          if (own !== undefined) props[prop] = own;
          continue;
        }
        const type = eventName(prop);
        if (typeof own !== 'function' && !this.#listeners.get(type)) continue;
        props[prop] = (...args: unknown[]) => {
          const detail = spec.details?.[prop] ? spec.details[prop](args) : args.length > 1 ? args : args[0];
          this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
          const fn = this.#props[prop];
          return typeof fn === 'function' ? (fn as (...a: unknown[]) => unknown)(...args) : undefined;
        };
      }
      this.#root.render(createElement(Component, props));
    }

    /** Calls a handle method; the component must be mounted. */
    call(method: string, args: unknown[]) {
      const handle = this.#handle.current;
      if (!handle) throw new Error(`[KraftWizard] <${this.localName}> isn't in the page yet, so ${method}() has nothing to act on.`);
      return handle[method](...args);
    }

    /** The current value of a prop. */
    getProp(prop: string) {
      return this.#props[prop];
    }
  }

  const proto = ReactElement.prototype as unknown as Record<string, unknown>;
  for (const prop of spec.props) {
    if (NATIVE.has(prop)) continue;
    // A name that is both a prop and a handle method (`validate`): set it to pass the prop, call it to run the method.
    const method = spec.methods.includes(prop);
    Object.defineProperty(proto, prop, {
      configurable: true,
      enumerable: true,
      get(this: ReactElement) {
        return method ? (...args: unknown[]) => this.call(prop, args) : this.getProp(prop);
      },
      set(this: ReactElement, value: unknown) {
        this.setProp(prop, value);
      },
    });
  }
  for (const m of spec.methods) {
    if (spec.props.includes(m)) continue;
    Object.defineProperty(proto, m, {
      configurable: true,
      writable: true,
      value(this: ReactElement, ...args: unknown[]) {
        return this.call(m, args);
      },
    });
  }
  return ReactElement;
}

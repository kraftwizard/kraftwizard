import type React from 'react';
import type { FieldComponentProps } from '../types';
import type { FieldDefinition, ValidationRule } from '../types/schema';
import { isDevelopment } from '../utils/env';

/**
 * Field type descriptors.
 *
 * The registry used to store only `{ component, defaultProps }`, which meant
 * every other surface had to re-derive a field type's metadata by hand — the
 * builder canvas, the preview panel, the PDF exporter, the property editors,
 * the palette, and the store's default-value logic each carried their own
 * `switch (field.type)`. A descriptor carries that knowledge once so those
 * become lookups.
 */

/** Palette grouping for a field type. */
export type FieldCategory = 'field' | 'static' | 'structure' | 'template' | 'advanced';

/** How a property is edited in the designer. */
export type PropertyKind =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'select'
  | 'color'
  | 'date'
  /** Field options (`{ value, label }[]`), with the remote-URL settings. */
  | 'options'
  /** A list of strings. */
  | 'list'
  /** A list of records with the fields named in `itemFields`. */
  | 'records'
  | 'tableColumns'
  /** A table's `fixedRows`: its rows and their preset cells. */
  | 'tableRows'
  /** A table's `columnGroups`: the headers above its columns. */
  | 'tableGroups'
  | 'matrix'
  /** The container's child fields of `childType` (tabs, steps). */
  | 'childItems'
  /** The position of one of the container's `childType` children. */
  | 'childIndex'
  | 'json';

/**
 * One property the designer can edit for a field type.
 *
 * The designer's properties panel used to be a hand-written `switch` over
 * field types, and it drifted from the components: 36 settings wrote keys
 * nothing read (Image width wrote `imgWidth`, the component read `width`),
 * and many options components did read had no editor at all. A type now
 * declares its editable properties here, the panel is generated from them,
 * and a test checks every declared key has a visible effect.
 */
export interface PropertySpec {
  /** Key in `field.props`. */
  key: string;
  label: string;
  kind: PropertyKind;
  /** Section heading the property is grouped under. */
  group?: string;
  hint?: string;
  placeholder?: string;
  /** For `select`. */
  choices?: Array<{ value: string | number | boolean; label: string }>;
  /** For `number`. */
  min?: number;
  max?: number;
  step?: number;
  /** For `records`: the fields of each record. */
  itemFields?: Array<{ key: string; label: string; kind?: 'text' | 'number' | 'boolean' }>;
  /** For `childItems`: the child type edited. */
  childType?: string;
  /** Only show when this returns true for the current props. */
  showWhen?: (props: Record<string, unknown>) => boolean;
}

/**
 * Which shared properties apply to a type. Unset entries default from
 * `isInput`: inputs get all of them, display and structure types get none.
 */
export interface SharedPropertySupport {
  label?: boolean;
  placeholder?: boolean;
  helperText?: boolean;
  tooltip?: boolean;
  size?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
}

export interface FieldTypeDescriptor<TValue = unknown, TType extends string = string> {
  /** Canonical type string. */
  type: TType;

  /**
   * The React component that renders this field type.
   *
   * `TType` is threaded through so a component declared as
   * `FieldComponentProps<MatrixValue, 'matrix'>` — which requires the narrowed
   * `field.props` — can still be registered. Component props are contravariant,
   * so without this the narrowed component would be rejected.
   */
  component: React.ComponentType<FieldComponentProps<TValue, TType>>;

  /** Human-readable name, shown in the builder palette and property editors. */
  label: string;

  /** Palette grouping; a type without one is listed under "Other". */
  category?: FieldCategory;

  /**
   * Whether the designer's palette offers this type. Defaults to `true`; a
   * type another product registers for its own forms (the workflow editor's
   * settings fields) sets `false`, so forms authors never see it.
   */
  palette?: boolean;

  /** Icon key resolved by the builder's icon map. */
  icon?: string;

  /** Props merged in beneath a field's own `props`. */
  defaultProps?: Record<string, unknown>;

  /**
   * Initial value for a new field of this type. Pass a factory for mutable
   * values so instances never share a reference; it receives the field's
   * props (over `defaultProps`), so a slider can start at its own `min`, and
   * the field itself, so a repeater can start with `minItems` items.
   *
   * Omit it for `''`. Declare `null` for a type with no natural empty value
   * of its own shape, such as a number, where `''` is not a number and `0`
   * is a real answer.
   */
  defaultValue?: TValue | ((props: Record<string, unknown>, field?: FieldDefinition) => TValue);

  /**
   * Whether this type holds a value — i.e. participates in `values`,
   * validation and submission. Headings, dividers and panels do not.
   * Defaults to `true`.
   */
  isInput?: boolean;

  /** Whether this type accepts child fields. Defaults to `false`. */
  isContainer?: boolean;

  /**
   * Whether this container lays its own children out, so the renderer should
   * hand them over as direct element children instead of grouping them into
   * `columnSpan` rows.
   *
   * Set it for containers that inspect children positionally (`wizard` picks
   * the active `wizardStep`, `tabs` picks the active tab) or that impose their
   * own flow (`container` has a flex row mode). Everything else — panels,
   * cards, fieldsets, an individual step — gets the same row layout as the top
   * level, so `columnSpan` behaves identically wherever a field sits.
   *
   * Only meaningful alongside `isContainer`. Defaults to `false`.
   */
  ownsChildLayout?: boolean;

  /**
   * Whether this container's children describe the shape of *its own* value
   * rather than being form fields in their own right.
   *
   * A repeater's children are a template: each item in its array value holds
   * one copy of them. Walking into them as form fields would add stray
   * top-level keys to the submitted payload, and a required template field
   * would block submission of the whole form. Value-level walks
   * (`walkValueFields`) stop at such a container.
   *
   * The container's value is an array of records, each keyed by the template
   * fields' value keys. The form store validates every template field once per
   * item, keeping each result under its own path, `lines.0.sku` (see
   * `itemFieldPath`), so an item's errors are addressable and reported
   * individually.
   *
   * Only meaningful alongside `isContainer`. Defaults to `false`.
   */
  ownsChildValues?: boolean;

  /**
   * For a type that brings another form's fields into this one as a section
   * (an embedded form): the section's fields when the field definition carries
   * them inline, else `undefined` — a section loaded from a URL reaches the
   * store through `registerSection` once it arrives.
   *
   * Declaring this makes the field hold a value even when `isInput` is false:
   * a record of the section's values under the field's own key,
   * `{ billing: { street } }`, so one section embedded twice keeps two sets of
   * values. The form store seeds, validates and submits the section's fields
   * under paths like `billing.street`, and the renderer binds them there.
   */
  sectionFields?: (field: FieldDefinition) => FieldDefinition[] | undefined;

  /**
   * Where this type's label sits relative to its control. A checkbox or switch
   * carries its label *beside* the control; everything else stacks it above.
   * The row renderer uses this to line an inline control up with its
   * neighbours' inputs rather than their labels. Defaults to `'above'`.
   */
  labelPlacement?: 'above' | 'inline';

  /**
   * The only types this container accepts as direct children.
   *
   * Tabs render nothing but `tab` children and a wizard nothing but
   * `wizardStep` children, so a field dropped straight into either used to be
   * saved and then never shown. Authoring tools use this to route such a drop
   * into (or create) a child of the right type instead. Unset means any type.
   */
  allowedChildTypes?: string[];

  /**
   * The container types this type is only meaningful inside — a `tab` outside
   * `tabs`, a `column` outside `columnGroup`. Authoring tools wrap a stray one
   * in its parent rather than placing an orphan. Unset means anywhere.
   */
  allowedParentTypes?: string[];

  /**
   * Children a newly created instance starts with, so a container arrives
   * usable: a Tabs with a first tab, a Columns with its columns. Receives the
   * instance's props.
   */
  starterChildren?: (props: Record<string, unknown>) => Array<{
    type: string;
    props?: Record<string, unknown>;
  }>;

  /**
   * Validation a field of this type always carries, derived from its props:
   * an email field checks email format, a number field its `min` and `max`.
   *
   * These used to exist only as HTML attributes, and the form renders with
   * `noValidate`, so an Email field accepted "not-an-email" and a Number with
   * max 10 submitted 50. Rules declared on the field take precedence over an
   * implied rule of the same type.
   */
  impliedRules?: (props: Record<string, unknown>) => ValidationRule[];
  /**
   * The fields of each row, for a type that holds rows without `children`
   * (a table's columns): computed, validated and recomputed on a server as a
   * repeater's are. `undefined` when the field has none.
   */
  itemFields?: (field: FieldDefinition) => FieldDefinition[] | undefined;

  /**
   * Whether a value leaves the field unanswered, for `required`. Without it a
   * value is blank when it is empty text, `null`, an empty list or a record
   * of blanks. A survey matrix answered on one row of five is not blank by
   * that rule, but is unanswered.
   */
  isEmpty?: (value: unknown, field: FieldDefinition) => boolean;

  /**
   * Whether a field of this type, with these props (its type's defaults
   * merged in), gives the user a way to submit the form: a submit button, a
   * wizard's Finish. `<KraftForm>` draws a Submit button of its own only
   * when no field does.
   */
  submitsForm?: (props: Record<string, unknown>) => boolean;

  /**
   * Every field of this type holds personal or secret data — a password, a
   * signature — as if marked `sensitive`: it is never kept in an unfinished
   * response.
   */
  sensitive?: boolean;

  /** The designer-editable properties specific to this type. */
  properties?: PropertySpec[];

  /** Which shared properties (placeholder, size, …) apply. */
  supports?: SharedPropertySupport;

  /**
   * Render a value as plain text, for non-DOM consumers (PDF export, CSV,
   * summary views). These share the *semantics* of a field rather than its
   * React tree. `locale` is the form's, for words ("Yes") and numbers.
   */
  formatValue?: (value: TValue, field: FieldDefinition, locale?: string) => string;

  /**
   * Minimal props needed to render this type meaningfully in a test.
   * The table-driven label and axe suites iterate the registry and use this,
   * so every newly registered type is covered automatically.
   */
  a11yFixture?: Record<string, unknown>;

  /** Additional type strings that resolve to this same descriptor. */
  aliases?: string[];
}

/**
 * Registry of field type descriptors.
 *
 * `get()` returns the descriptor itself, which structurally satisfies the
 * older `ComponentRegistryEntry` shape (`component` + `defaultProps`), so
 * existing consumers keep working unchanged.
 */
export class FieldTypeRegistry {
  private descriptors = new Map<string, FieldTypeDescriptor>();
  private listeners = new Set<() => void>();
  private version = 0;

  private changed(): void {
    this.version += 1;
    for (const listener of this.listeners) listener();
  }

  /**
   * Be told when a type is registered or removed — so the designer's palette
   * shows a type registered after it opened. Returns the unsubscribe.
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Moves on with every registration and removal. */
  getVersion(): number {
    return this.version;
  }

  register<TValue = unknown, TType extends string = string>(
    descriptor: FieldTypeDescriptor<TValue, TType>
  ): void {
    // Erased on the way in; `get()` hands back the permissive form, which is
    // what the renderer needs since it resolves types at runtime.
    const entry = descriptor as unknown as FieldTypeDescriptor;
    // Replacing someone else's type or alias is allowed — it is how an app
    // overrides a built-in — but said in development: it was silent, so a
    // library registering its set late quietly undid an app's own types.
    if (isDevelopment()) {
      for (const key of [descriptor.type, ...(descriptor.aliases ?? [])]) {
        const owner = this.descriptors.get(key);
        if (owner && owner !== entry && owner.component !== entry.component) {
          console.warn(`[KraftWizard] Field type "${key}" was registered already (as "${owner.type}") and is replaced.`);
        }
      }
    }
    this.descriptors.set(descriptor.type, entry);
    for (const alias of descriptor.aliases ?? []) {
      this.descriptors.set(alias, entry);
    }
    this.changed();
  }

  get(type: string): FieldTypeDescriptor | undefined {
    return this.descriptors.get(type);
  }

  has(type: string): boolean {
    return this.descriptors.has(type);
  }

  unregister(type: string): boolean {
    const descriptor = this.descriptors.get(type);
    if (!descriptor) return false;
    this.descriptors.delete(descriptor.type);
    // Only aliases still this type's: one another type has taken over since
    // is that type's now, and was deleted with this one.
    for (const alias of descriptor.aliases ?? []) {
      if (this.descriptors.get(alias) === descriptor) this.descriptors.delete(alias);
    }
    this.changed();
    return true;
  }

  /** Every registered type string, including aliases. */
  getTypes(): string[] {
    return Array.from(this.descriptors.keys());
  }

  /** Each descriptor once, without alias duplicates. */
  getDescriptors(): FieldTypeDescriptor[] {
    return Array.from(new Set(this.descriptors.values()));
  }

  getByCategory(category: FieldCategory): FieldTypeDescriptor[] {
    return this.getDescriptors().filter((d) => d.category === category);
  }

  clear(): void {
    this.descriptors.clear();
    this.changed();
  }
}

/**
 * Resolve a descriptor's initial value, invoking the factory form so mutable
 * defaults (arrays, objects) are never shared between field instances.
 *
 * Only an omitted default falls back to `''`. A declared `null` is kept: it
 * used to be coalesced to `''` as well, so a number field started as the
 * string `''` despite declaring otherwise.
 */
export function resolveDefaultValue(
  descriptor: FieldTypeDescriptor | undefined,
  field?: { props?: Record<string, unknown> }
): unknown {
  if (!descriptor) return '';
  const { defaultValue } = descriptor;
  if (typeof defaultValue === 'function') {
    // The field too, for a default built from it: a repeater's first items
    // from its template.
    return (defaultValue as (props: Record<string, unknown>, field?: unknown) => unknown)(
      { ...descriptor.defaultProps, ...field?.props },
      field
    );
  }
  return defaultValue === undefined ? '' : defaultValue;
}

/** Whether a field type holds a value. Unknown types are assumed to. */
export function isInputType(descriptor: FieldTypeDescriptor | undefined): boolean {
  return descriptor?.isInput !== false;
}

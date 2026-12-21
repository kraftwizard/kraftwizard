import React, { useId, useMemo, useState } from 'react';
import type { FieldComponentProps, FieldDefinition } from '@kraftwizard/forms-core';
import {
  getFieldKey,
  getFieldStyleOverrides,
  groupFieldsByRow,
  isExplicitRow,
  itemFieldPath,
  getRowStyle,
  getFieldWidthStyle,
  resolveDefaultValue,
  resolveFieldState,
  type FieldTypeRegistry,
  useKraftFormContext,
  useFormState,
  useEditable,
  useRenderMode,
  useT,
  walkFields,
  walkValueFields,
} from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { useItemKeys } from '../internal/itemKeys';
import { useAlertRole } from '../internal/alertRole';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  PlusIcon,
} from '../internal/icons';

type Item = Record<string, unknown>;

/** The fields one item holds: the children, or the legacy `fields` prop. */
export const repeaterTemplate = (field: FieldDefinition | undefined): FieldDefinition[] =>
  field?.children?.length ? field.children : ((field?.props?.fields as FieldDefinition[] | undefined) ?? []);

/** A new item: each value field at its default, at any depth of the template. */
export function blankRepeaterItem(template: FieldDefinition[], registry: FieldTypeRegistry): Item {
  const item: Item = {};
  // Value fields at any depth: a Panel inside the template groups fields
  // but holds no value of its own.
  walkValueFields(template, registry, (templateField) => {
    const descriptor = registry.get(templateField.type);
    if (descriptor?.isInput === false) return;
    // Same precedence as the form store: a field's own default, even an
    // explicit `null`, over its type's.
    item[getFieldKey(templateField)] =
      templateField.defaultValue !== undefined ? templateField.defaultValue : resolveDefaultValue(descriptor, templateField);
  });
  return item;
}

/** Stable empty value for the store selector when no item has conditions. */
const NO_VALUES: Record<string, unknown> = {};
const noop = () => {};

export interface RepeaterFieldProps extends FieldComponentProps {
  fields?: FieldDefinition[];
  minItems?: number;
  maxItems?: number;
  addLabel?: string;
  removeLabel?: string;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  itemLabel?: string;
}

/**
 * RepeaterField — a repeatable group of fields.
 *
 * ### The item template
 *
 * The fields dropped into the repeater in the designer (`field.children`) are
 * the template every item repeats. The repeater previously read its template
 * only from `props.fields`, which no editor could set, and ignored its
 * children — so a repeater built in the designer could never hold anything.
 * `props.fields` is still honoured for schemas written by hand against the
 * old contract.
 *
 * The descriptor declares `ownsChildValues`, so the form store does not treat
 * template fields as form fields: their values live inside this field's array,
 * keyed by each template field's `name` (falling back to `id`), like every
 * other value in the library.
 *
 * ### Rendering
 *
 * Each item renders its fields through the registry, so a date is a date
 * picker and a select is a select — items were previously a column of plain
 * text inputs whatever type was declared. Template fields honour `columnSpan`
 * through the shared layout helpers.
 *
 * In the designer the template itself is shown (the `children` the canvas
 * decorated), so its fields can be selected, edited and dropped into. Layout
 * containers inside the template (a Panel grouping an item's fields) render
 * per item too.
 *
 * ### Validation and conditions
 *
 * Template fields keep their own rules: a required SKU is required in every
 * line. The form store validates each one per item under its item path
 * (`lines.0.sku`), so each error shows under its own control, blocks submit,
 * and reaches `onError` naming the exact item. Errors move with their item
 * when items are reordered or removed.
 *
 * A template field's conditions read the item's own fields first, so "show
 * Serial number when Type is Hardware" follows each item's own Type.
 */
export function RepeaterField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
  children,
}: FieldComponentProps<Item[], 'repeater'>) {
  const {
    label,
    helperText,
    required,
    className,
    minItems = 0,
    maxItems = 100,
    addLabel: addLabelProp,
    removeLabel: removeLabelProp,
    collapsible = true,
    defaultCollapsed = false,
    itemLabel: itemLabelProp,
  } = field.props ?? {};

  const { registry, resolveRef } = useKraftFormContext();
  const isDesign = useRenderMode().mode === 'design';
  // Read-only was ignored: items could still be added, removed and reordered.
  const { canEdit } = useEditable({ disabled, readOnly });
  const t = useT();
  const addLabel = (addLabelProp as string | undefined) || t('ui.addItem', 'Add item');
  const removeLabel = (removeLabelProp as string | undefined) || t('ui.remove', 'Remove');
  const itemLabel = (itemLabelProp as string | undefined) || t('ui.item', 'Item');
  const uid = useId();
  const baseId = `${field.name ?? field.id ?? uid}`;
  const errorId = `${baseId}-error`;
  const containerKey = getFieldKey(field);
  const errorRole = useAlertRole(error);

  const template = repeaterTemplate(field);

  // Item-level state lives in the form store, keyed by item path.
  const errors = useFormState((s) => s.errors);
  const touched = useFormState((s) => s.touched);
  const setTouched = useFormState((s) => s.setTouched);
  const remapItems = useFormState((s) => s.remapItems);

  // Form values are only needed to evaluate item conditions; subscribing
  // unconditionally would re-render every repeater on every keystroke.
  const hasItemConditions = useMemo(() => {
    let found = false;
    walkFields(template, (templateField) => {
      if (templateField.conditions?.length) found = true;
    });
    return found;
  }, [template]);
  const formValues = useFormState((s) => (hasItemConditions ? s.values : NO_VALUES));

  const items: Item[] = Array.isArray(value) ? value : [];

  const blankItem = () => blankRepeaterItem(template, registry);

  // `minItems` items come with the form's starting values (the type's
  // default value): seeded here on mount, they made a fresh form dirty,
  // reported a change nobody made, and were gone after a reset.
  const itemKeys = useItemKeys(items.length);

  // Which items are folded, by item, so a fold follows its item when moved.
  const [collapsed, setCollapsed] = useState<Set<string>>(() =>
    defaultCollapsed ? new Set(itemKeys.keys) : new Set()
  );

  const addItem = () => {
    if (!canEdit || items.length >= maxItems) return;
    onChange([...items, blankItem()]);
  };

  const removeItem = (index: number) => {
    if (!canEdit || items.length <= minItems) return;
    // Move item errors before the value changes, so any validation the change
    // triggers already sees them at their new positions.
    remapItems(
      containerKey,
      items.map((_, i) => i).filter((i) => i !== index)
    );
    itemKeys.removed(index);
    onChange(items.filter((_, i) => i !== index));
  };

  const moveItem = (from: number, direction: -1 | 1) => {
    if (!canEdit) return;
    const to = from + direction;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    [next[from], next[to]] = [next[to], next[from]];
    const order = items.map((_, i) => i);
    [order[from], order[to]] = [order[to], order[from]];
    remapItems(containerKey, order);
    itemKeys.moved(from, to);
    onChange(next);
  };

  const updateItem = (index: number, key: string, fieldValue: unknown) => {
    if (!canEdit) return;
    const next = [...items];
    next[index] = { ...next[index], [key]: fieldValue };
    onChange(next);
  };

  const toggleCollapse = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  /**
   * One template field, bound to one item's slot. Mirrors what the form
   * renderer does for a top-level field: descriptor defaults under the
   * field's props, conditions, style overrides, and the error once touched.
   */
  const renderItemField = (templateField: FieldDefinition, index: number): React.ReactNode => {
    const descriptor = registry.get(templateField.type);
    if (!descriptor) return null;
    const record = items[index] ?? {};

    // The field as its conditions leave it in this item, read as the form
    // store reads it for validation.
    const state = resolveFieldState(templateField, { ...formValues, ...record }, resolveRef, descriptor);
    if (!state.visible) return null;

    const Component = descriptor.component;
    const itemDisabled = Boolean(disabled) || state.disabled;
    const itemField: FieldDefinition = {
      ...templateField,
      // Unique per item, so labels stay bound to their own control.
      id: `${baseId}-${index}-${templateField.id}`,
      props: { ...state.props, disabled: itemDisabled },
    };

    let control: React.ReactNode;
    if (descriptor.isContainer && !descriptor.ownsChildValues) {
      // A layout container inside the template: its children are this
      // item's fields too.
      const nested = templateField.children ?? [];
      control = (
        <Component field={itemField} value={undefined} onChange={noop} disabled={itemDisabled} readOnly={readOnly}>
          {descriptor.ownsChildLayout
            ? nested.map((child) => (
                <React.Fragment key={child.id}>{renderItemField(child, index)}</React.Fragment>
              ))
            : renderRows(nested, index)}
        </Component>
      );
    } else {
      const key = getFieldKey(templateField);
      const path = itemFieldPath(containerKey, index, key);
      control = (
        <Component
          // A per-item `name`: native radios sharing one would behave as a
          // single group across every item.
          field={{ ...itemField, name: path }}
          value={record[key] as never}
          onChange={(next: unknown) => updateItem(index, key, next)}
          onBlur={() => {
            setTouched(path);
            onBlur?.();
          }}
          error={touched[path] ? errors[path] : undefined}
          touched={touched[path]}
          disabled={itemDisabled}
          // A read-only repeater's items can't be typed in either: its add and
          // remove buttons stopped, and every input stayed live.
          readOnly={readOnly || Boolean(state.props.readOnly)}
        />
      );
    }

    const styleOverrides = getFieldStyleOverrides(templateField);
    return Object.keys(styleOverrides).length > 0 ? (
      <div style={styleOverrides}>{control}</div>
    ) : (
      control
    );
  };

  /** Fields laid out on the same row grid the form uses. */
  const renderRows = (fields: FieldDefinition[], index: number) =>
    groupFieldsByRow(fields).map((row, rowIndex) => {
      const explicit = isExplicitRow(row);
      return (
        <div
          key={rowIndex}
          className={explicit ? 'kwf-form-row' : 'kwf-form-row-auto'}
          style={getRowStyle(explicit)}
        >
          {row.map((templateField) => (
            <div key={templateField.id} style={getFieldWidthStyle(templateField, explicit)}>
              {renderItemField(templateField, index)}
            </div>
          ))}
        </div>
      );
    });

  const iconButton = 'kwf-repeater-btn inline-flex items-center justify-center';

  return (
    <div
      className={cn('kwf-field kwf-repeater-field', className, field.className)}
      role="group"
      aria-labelledby={label ? `${baseId}-label` : undefined}
      aria-describedby={error ? errorId : undefined}
      aria-invalid={error ? true : undefined}
      // Its own controls (add, remove) count as the repeater for
      // `onFieldFocus`; each row's fields carry their own keys.
      data-kwf-field={getFieldKey(field)}
    >
      {label && (
        <div id={`${baseId}-label`} className={cn('kwf-label', required && 'kwf-label-required')}>
          {label}
        </div>
      )}

      {isDesign ? (
        // The designer edits the template, not sample data.
        <div className="kwf-repeater-item kwf-repeater-template">
          <div className="kwf-repeater-item-header">
            <span className="kwf-repeater-item-title">
              Each {String(itemLabel).toLowerCase()} contains
            </span>
          </div>
          <div className="kwf-repeater-item-content">{children}</div>
        </div>
      ) : (
        <div className="kwf-repeater-items">
          {items.map((_, index) => {
            const key = itemKeys.keys[index];
            const isCollapsed = collapsed.has(key);
            const title = `${itemLabel} ${index + 1}`;
            return (
              <div key={key} className="kwf-repeater-item">
                <div className="kwf-repeater-item-header">
                  <span className="kwf-repeater-item-title">{title}</span>
                  <div className="kwf-repeater-item-actions">
                    <button
                      type="button"
                      onClick={() => moveItem(index, -1)}
                      disabled={!canEdit || index === 0}
                      className={iconButton}
                      aria-label={t('ui.moveItemUp', `Move ${title} up`, { item: title })}
                      title={t('ui.moveUp', 'Move up')}
                    >
                      <ArrowUpIcon className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(index, 1)}
                      disabled={!canEdit || index === items.length - 1}
                      className={iconButton}
                      aria-label={t('ui.moveItemDown', `Move ${title} down`, { item: title })}
                      title={t('ui.moveDown', 'Move down')}
                    >
                      <ArrowDownIcon className="w-3.5 h-3.5" />
                    </button>
                    {collapsible && (
                      <button
                        type="button"
                        onClick={() => toggleCollapse(key)}
                        className={iconButton}
                        aria-expanded={!isCollapsed}
                        aria-label={isCollapsed ? t('ui.expandItem', `Expand ${title}`, { item: title }) : t('ui.collapseItem', `Collapse ${title}`, { item: title })}
                        title={isCollapsed ? t('ui.expand', 'Expand') : t('ui.collapse', 'Collapse')}
                      >
                        {isCollapsed ? (
                          <ChevronDownIcon className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronUpIcon className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeItem(index)}
                      disabled={!canEdit || items.length <= minItems}
                      className={cn(iconButton, 'kwf-repeater-delete-btn')}
                      aria-label={`${removeLabel} ${title}`}
                      title={removeLabel}
                    >
                      <CloseIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {!isCollapsed && (
                  <div className="kwf-repeater-item-content">{renderRows(template, index)}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {(isDesign || items.length < maxItems) && (
        <button
          type="button"
          onClick={addItem}
          // Nothing to add to in the designer; the button is shown for layout.
          disabled={!canEdit || isDesign}
          className="kwf-repeater-add-btn inline-flex items-center gap-1.5"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          {addLabel}
        </button>
      )}

      {helperText && !error && <p className="kwf-helper-text">{helperText}</p>}
      {error && (
        <p id={errorId} className="kwf-error-message" role={errorRole}>
          {error}
        </p>
      )}
    </div>
  );
}

export default RepeaterField;

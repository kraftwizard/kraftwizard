import React, { useId } from 'react';
import type { ConditionalAction, ConditionalRule, ConditionalWhen, FieldDefinition, FormSchema } from '@kraftwizard/forms-core';
import { componentRegistry, getFieldKey, isInputType } from '@kraftwizard/forms-core';
import { useT, type MessageKey, type Translate } from '../i18n';
import { flattenFields } from '../store/paths';

/**
 * The Rules tab's conditional logic: a field's rules, each a condition with
 * its own "and" and "or" conditions, nested, and what happens when it holds
 * and, optionally, when it doesn't.
 *
 * It edited one condition and a "then" only; the `and` and `or` groups and
 * the `else` branch the engine evaluates could be read here, as "kept as
 * written", but not built or changed. A chunk of its own, loaded when the
 * Rules tab first opens.
 *
 * Only what the author edits is written: a rule opened and left alone keeps
 * its shape, with no empty `and` or `or` added and no key reordered.
 */

/**
 * The operators the conditional engine implements, grouped for the editor.
 * Four deprecated aliases (`greaterThan` for `gt` and so on) are left out.
 */
const CONDITION_OPERATORS: Array<{ group: MessageKey; items: Array<[string, MessageKey]> }> = [
  { group: 'op.group.comparison', items: [['equals', 'op.equals'], ['notEquals', 'op.notEquals']] },
  {
    group: 'op.group.text',
    items: [['contains', 'op.contains'], ['notContains', 'op.notContains'], ['startsWith', 'op.startsWith'], ['endsWith', 'op.endsWith'], ['matches', 'op.matches']],
  },
  { group: 'op.group.number', items: [['gt', 'op.gt'], ['gte', 'op.gte'], ['lt', 'op.lt'], ['lte', 'op.lte']] },
  { group: 'op.group.presence', items: [['isEmpty', 'op.isEmpty'], ['isNotEmpty', 'op.isNotEmpty']] },
];

/** Operators that compare against nothing, so the value input is hidden. */
const UNARY_OPERATORS = new Set(['isEmpty', 'isNotEmpty']);
const KNOWN_OPERATORS = new Set(CONDITION_OPERATORS.flatMap(({ items }) => items.map(([value]) => value)));
const ACTIONS: Array<[ConditionalAction['action'], MessageKey]> = [
  ['show', 'cond.show'],
  ['hide', 'cond.hide'],
  ['enable', 'cond.enable'],
  ['disable', 'cond.disable'],
  ['setValue', 'cond.setValue'],
];
const EDITABLE_ACTIONS = new Set<string>(ACTIONS.map(([action]) => action));

/** How deep "and" and "or" conditions may be added; deeper ones a schema holds are still shown. */
const MAX_DEPTH = 2;

/** What a branch holds that the editor has no control for, in words, kept as written. */
function unshownParts(action: ConditionalAction, t: Translate): string[] {
  const parts: string[] = [];
  if (action.target) parts.push(t('unshown.target', { target: action.target }));
  if (action.action === 'setProps') {
    const keys = Object.keys(action.props ?? {});
    parts.push(t('unshown.props', { keys: keys.length ? keys.join(', ') : t('unshown.settings') }));
  }
  return parts;
}

/** `when` with `key` set to `list`, or without `key` when the list is empty. */
function withList(when: ConditionalWhen, key: 'and' | 'or', list: ConditionalWhen[]): ConditionalWhen {
  const next = { ...when };
  if (list.length) next[key] = list;
  else delete next[key];
  return next;
}

interface Context {
  /** Fields a condition can test: every other field that holds a value. */
  fields: FieldDefinition[];
  /** A reference to no field in the form, which can never hold. */
  isMissing: (ref: string) => boolean;
  /** The field to test in a new condition. */
  firstField: string;
}

/** A condition: field, operator, value, and its own "and" and "or" conditions. */
function WhenEditor({
  when,
  onChange,
  onRemove,
  depth,
  name,
  ctx,
}: {
  when: ConditionalWhen;
  onChange: (when: ConditionalWhen) => void;
  /** Absent for a rule's own condition, which goes with the rule. */
  onRemove?: () => void;
  depth: number;
  /** What a screen reader calls this condition: "Condition 1", "Condition 1, and 2". */
  name: string;
  ctx: Context;
}) {
  const t = useT();
  const id = useId();
  const missing = ctx.isMissing(when.field);
  const blank = (): ConditionalWhen => ({ field: ctx.firstField, operator: 'equals', value: '' });
  const list = (key: 'and' | 'or') => when[key] ?? [];
  const setAt = (key: 'and' | 'or', index: number, next: ConditionalWhen) =>
    onChange(withList(when, key, list(key).map((item, i) => (i === index ? next : item))));
  const removeAt = (key: 'and' | 'or', index: number) =>
    onChange(withList(when, key, list(key).filter((_, i) => i !== index)));

  return (
    <div role="group" aria-label={name} className={depth ? 'kwf-cond-nested' : 'space-y-2'}>
      {onRemove ? (
        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--kwfb-text-muted)]">{name}</span>
          <button type="button" onClick={onRemove} className="kwf-cond-remove" aria-label={t('cond.removePart', { group: name })}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      ) : null}
      {depth === 0 ? (
        <label htmlFor={`${id}field`} className="block text-xs text-[var(--kwfb-text-secondary)]">
          {t('cond.when')}
        </label>
      ) : null}
      <select
        id={`${id}field`}
        aria-label={depth ? t('cond.field') : undefined}
        value={when.field}
        onChange={(e) => onChange({ ...when, field: e.target.value })}
        aria-describedby={missing ? `${id}missing` : undefined}
        className="kwf-properties-input text-xs"
      >
        <option value="">{t('cond.selectField')}</option>
        {ctx.fields.map((f) => (
          // By data key: ids are regenerated on duplicate. A rule naming a
          // field by its id still shows that field.
          <React.Fragment key={f.id}>
            <option value={getFieldKey(f)}>{(f.props?.label as string) || getFieldKey(f)}</option>
            {when.field === f.id && f.id !== getFieldKey(f) ? <option value={f.id}>{(f.props?.label as string) || getFieldKey(f)}</option> : null}
          </React.Fragment>
        ))}
        {missing ? <option value={when.field}>{t('cond.missingOption', { ref: when.field })}</option> : null}
      </select>
      {missing ? (
        <p id={`${id}missing`} className="text-xs text-[var(--kwfb-error)]">
          {t('cond.missing', { ref: when.field })}
        </p>
      ) : null}

      <select
        aria-label={t('cond.operator')}
        value={when.operator}
        onChange={(e) => onChange({ ...when, operator: e.target.value as ConditionalWhen['operator'] })}
        className="kwf-properties-input text-xs"
      >
        {CONDITION_OPERATORS.map(({ group, items }) => (
          <optgroup key={group} label={t(group)}>
            {items.map(([value, label]) => (
              <option key={value} value={value}>
                {t(label)}
              </option>
            ))}
          </optgroup>
        ))}
        {!KNOWN_OPERATORS.has(when.operator) ? <option value={when.operator}>{t('cond.keptAsWritten', { value: when.operator })}</option> : null}
      </select>

      {!UNARY_OPERATORS.has(when.operator) && (
        <input
          type="text"
          value={String(when.value ?? '')}
          onChange={(e) => onChange({ ...when, value: e.target.value })}
          className="kwf-properties-input text-xs"
          placeholder={when.operator === 'matches' ? t('rules.regex') : t('cond.valuePh')}
          aria-label={when.operator === 'matches' ? t('rules.regex') : t('cond.compare')}
        />
      )}

      {(['and', 'or'] as const).map((key) =>
        list(key).length ? (
          <div key={key} className="kwf-cond-list">
            <p className="text-xs font-medium text-[var(--kwfb-text-secondary)]">{t(key === 'and' ? 'cond.allOf' : 'cond.anyOf')}</p>
            {list(key).map((item, index) => (
              <WhenEditor
                key={index}
                when={item}
                depth={depth + 1}
                name={t(key === 'and' ? 'cond.andGroup' : 'cond.orGroup', { group: name, n: index + 1 })}
                onChange={(next) => setAt(key, index, next)}
                onRemove={() => removeAt(key, index)}
                ctx={ctx}
              />
            ))}
          </div>
        ) : null
      )}

      {depth < MAX_DEPTH ? (
        <div className="flex gap-2">
          <button type="button" className="kwf-cond-add" onClick={() => onChange(withList(when, 'and', [...list('and'), blank()]))} aria-label={t('cond.addAndTo', { group: name })}>
            {t('cond.addAnd')}
          </button>
          <button type="button" className="kwf-cond-add" onClick={() => onChange(withList(when, 'or', [...list('or'), blank()]))} aria-label={t('cond.addOrTo', { group: name })}>
            {t('cond.addOr')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** What a branch does: the action, and the value `setValue` sets. */
function ActionEditor({
  action,
  onChange,
  label,
  valueLabel,
  optional,
}: {
  action: ConditionalAction | undefined;
  /** `undefined` takes the branch away: the else, set to "Do nothing". */
  onChange: (action: ConditionalAction | undefined) => void;
  label: MessageKey;
  valueLabel: MessageKey;
  optional?: boolean;
}) {
  const t = useT();
  const id = useId();
  const parts = action ? unshownParts(action, t) : [];
  return (
    <>
      <label htmlFor={id} className="block text-xs text-[var(--kwfb-text-secondary)]">
        {t(label)}
      </label>
      <select
        id={id}
        value={action?.action ?? ''}
        onChange={(e) =>
          onChange(e.target.value ? { ...action, action: e.target.value as ConditionalAction['action'] } : undefined)
        }
        className="kwf-properties-input text-xs"
      >
        {optional ? <option value="">{t('cond.nothing')}</option> : null}
        {ACTIONS.map(([value, name]) => (
          <option key={value} value={value}>
            {t(name)}
          </option>
        ))}
        {/* An action this list does not offer (`setProps`) read as "Show". */}
        {action && !EDITABLE_ACTIONS.has(action.action) ? (
          <option value={action.action}>{t('cond.keptAsWritten', { value: action.action })}</option>
        ) : null}
      </select>
      {action?.action === 'setValue' && (
        <input
          type="text"
          value={String(action.value ?? '')}
          onChange={(e) => onChange({ ...action, value: e.target.value })}
          className="kwf-properties-input text-xs"
          placeholder={t('cond.valueToSet')}
          aria-label={t(valueLabel)}
        />
      )}
      {parts.length > 0 && <p className="text-xs text-[var(--kwfb-text-muted)]">{t('cond.also', { parts: parts.join('; ') })}</p>}
    </>
  );
}

/** The Rules tab's conditional logic section. */
export function ConditionsEditor({
  field,
  onUpdate,
  schema,
}: {
  field: FieldDefinition;
  onUpdate: (updates: Partial<FieldDefinition>) => void;
  schema: FormSchema;
}) {
  const t = useT();
  const conditions = field.conditions || [];
  const all = flattenFields(schema.fields);
  // Every field in the tree, not just the top level, that holds a value: a
  // container, heading or divider has none, so a condition on it never holds.
  const fields = all.filter((f) => f.id !== field.id && isInputType(componentRegistry.get(f.type)));
  const ctx: Context = {
    fields,
    isMissing: (ref) => Boolean(ref) && !all.some((f) => f.id === ref || getFieldKey(f) === ref),
    // An empty `field` used to fire: `values['']` satisfies several operators.
    firstField: fields[0] ? getFieldKey(fields[0]) : '',
  };

  const update = (index: number, rule: ConditionalRule) =>
    onUpdate({ conditions: conditions.map((r, i) => (i === index ? rule : r)) });

  return (
    <div className="kwf-properties-section">
      <div className="kwf-properties-section-header">{t('cond.title')}</div>
      <p className="text-xs text-[var(--kwfb-text-muted)] px-4 pb-2">{t('cond.intro')}</p>

      {conditions.map((rule, index) => {
        const name = t('cond.group', { n: index + 1 });
        return (
          <div key={index} role="group" aria-label={name} className="px-4 py-3 border-b border-[var(--kwfb-border)] bg-[var(--kwfb-bg-surface)]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[var(--kwfb-text-secondary)]">{name}</span>
              <button
                type="button"
                onClick={() => onUpdate({ conditions: conditions.filter((_, i) => i !== index) })}
                className="p-1 text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-error)]"
                aria-label={t('cond.remove', { n: index + 1 })}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="space-y-2">
              <WhenEditor when={rule.when} depth={0} name={name} onChange={(when) => update(index, { ...rule, when })} ctx={ctx} />
              <ActionEditor
                action={rule.then}
                label="cond.then"
                valueLabel="cond.valueToSet"
                onChange={(then) => then && update(index, { ...rule, then })}
              />
              <ActionEditor
                action={rule.else}
                label="cond.else"
                valueLabel="cond.elseValue"
                optional
                onChange={(otherwise) => {
                  const next = { ...rule };
                  if (otherwise) next.else = otherwise;
                  else delete next.else;
                  update(index, next);
                }}
              />
            </div>
          </div>
        );
      })}

      <p className="text-xs text-[var(--kwfb-text-muted)] px-4 py-2">{t('cond.logic')}</p>
      <div className="kwf-properties-field">
        <button
          type="button"
          onClick={() => onUpdate({ conditions: [...conditions, { when: { field: ctx.firstField, operator: 'equals', value: '' }, then: { action: 'show' } }] })}
          className="w-full py-2 text-sm rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)] hover:text-[var(--kwfb-accent)] transition-colors"
        >
          {t('cond.add')}
        </button>
      </div>
    </div>
  );
}

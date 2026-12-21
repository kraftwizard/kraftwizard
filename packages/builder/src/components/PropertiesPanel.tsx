import React, { useEffect, useId, useMemo, useState } from 'react';
import type { FieldDefinition, FieldOption, ValidationRule, PropertySpec, FormSchema, TableColumn } from '@kraftwizard/forms-core';
import {
  getRegisteredActionNames,
  componentRegistry,
  isInputType,
  normalizeOptions,
  patternProblem,
  describePatternProblem,
} from '@kraftwizard/forms-core';
import { useBuilderStore, useBuilderStoreApi, useBuilderState } from '../store';
import { useT, type MessageKey, type Translate } from '../i18n';
import { typeLabel } from './fieldNames';
import { defaultValueKind, normalizeDefaultValue } from '../utils/defaultValues';
import { nameProblem } from '../store/paths';
import { cn } from '../utils';
import { Boundary } from './Boundary';
import { DuplicateNote, nextFree } from './editorParts';
import { lazyPanel } from './lazyPanel';
import { HostUiContext } from '../hostUi';

const ConditionsEditor = lazyPanel(() => import('./ConditionsEditor').then((m) => m.ConditionsEditor));
const TableColumnsEditor = lazyPanel(() => import('./TableEditors').then((m) => m.TableColumnsEditor));
const TableRowsEditor = lazyPanel(() => import('./TableEditors').then((m) => m.TableRowsEditor));
const TableGroupsEditor = lazyPanel(() => import('./TableEditors').then((m) => m.TableGroupsEditor));
const DocumentEditor = lazyPanel(() => import('./DocumentEditor').then((m) => m.DocumentEditor));
const CalculationEditor = lazyPanel(() => import('./CalculationEditor').then((m) => m.CalculationEditor));
const TranslationsEditor = lazyPanel(() => import('./TranslationsEditor').then((m) => m.TranslationsEditor));

type TabType = 'main' | 'style' | 'actions' | 'rules' | 'translate';

/**
 * The inspector for the selected field.
 *
 * Four tabs over one field: Main (identity and per-type settings), Style
 * (width, spacing, colour), Actions (lifecycle side effects) and Rules
 * (validation and conditional logic).
 */
/**
 * Ids that pair each property label with its control (`htmlFor` + `id`).
 *
 * Without the pairing a screen reader announced every input as unnamed
 * "edit text", and clicking a label did nothing. `useId` scopes them to the
 * panel instance, so two builders on one page never share an id.
 */
function useFieldIds() {
  const base = useId();
  return (name: string) => `${base}${name}`;
}

/**
 * Recursively find a field by ID in the schema
 */
function findFieldRecursive(
  fields: FieldDefinition[],
  fieldId: string
): FieldDefinition | null {
  for (const field of fields) {
    if (field.id === fieldId) {
      return field;
    }
    // Recursively search in children
    if (field.children && field.children.length > 0) {
      const found = findFieldRecursive(field.children, fieldId);
      if (found) {
        return found;
      }
    }
  }
  return null;
}

export function PropertiesPanel({ className }: { className?: string }) {
  const { schema, selectedFieldId, updateField } = useBuilderState('schema', 'selectedFieldId', 'updateField');
  const t = useT();
  const [activeTab, setActiveTab] = useState<TabType>('main');
  // The language being translated into, the same for the field and the form.
  const [translating, setTranslating] = useState<string | null>(null);
  const tabBase = useId();
  const tabId = (id: TabType) => `${tabBase}tab-${id}`;
  const panelId = `${tabBase}panel`;

  const selectedField = selectedFieldId
    ? findFieldRecursive(schema.fields, selectedFieldId)
    : null;

  if (!selectedField) {
    return (
      <div className={cn('kwf-builder-properties', className)}>
        <div className="kwf-properties-header">
          <span className="text-sm font-medium">{t('insp.form')}</span>
        </div>
        <p className="px-4 pt-3 text-xs text-[var(--kwfb-text-muted)]">{t('insp.formHint')}</p>
        <FormInspector />
        <DocumentEditor />
        <TranslationsEditor field={null} locale={translating} onLocale={setTranslating} />
        <InspectorSlot field={null} />
      </div>
    );
  }

  const handleUpdate = (updates: Partial<FieldDefinition>) => {
    updateField(selectedField.id, updates);
  };

  const handlePropsUpdate = (propUpdates: Record<string, unknown>) => {
    handleUpdate({
      props: { ...selectedField.props, ...propUpdates },
    });
  };

  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'main', label: t('insp.tab.main'), icon: <MainIcon /> },
    { id: 'style', label: t('insp.tab.style'), icon: <StyleIcon /> },
    { id: 'actions', label: t('insp.tab.actions'), icon: <ActionsIcon /> },
    { id: 'rules', label: t('insp.tab.rules'), icon: <RulesIcon /> },
    { id: 'translate', label: t('insp.tab.translate'), icon: <TranslateIcon /> },
  ];

  return (
    <div className={cn('kwf-builder-properties', className)}>
      {/* Tabs: a tablist, which they look like and were not — no roles, no
          selected state, every one a separate stop on Tab. Arrow keys, Home
          and End move between them. */}
      <div
        className="kwf-properties-tabs"
        role="tablist"
        aria-label={t('insp.tabs')}
        onKeyDown={(e) => {
          const index = tabs.findIndex((tab) => tab.id === activeTab);
          const to =
            e.key === (t.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight') ? (index + 1) % tabs.length
            : e.key === (t.dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft') ? (index - 1 + tabs.length) % tabs.length
            : e.key === 'Home' ? 0
            : e.key === 'End' ? tabs.length - 1
            : -1;
          if (to < 0) return;
          e.preventDefault();
          setActiveTab(tabs[to].id);
          document.getElementById(tabId(tabs[to].id))?.focus();
        }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={tabId(tab.id)}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={panelId}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onClick={() => setActiveTab(tab.id)}
            className={cn('kwf-properties-tab', activeTab === tab.id && 'active')}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content. A field whose saved props do not suit its type — an
          import, an old draft — can throw here; it is contained, so the rest
          of the designer stays usable and the field can be removed. */}
      <div className="kwf-properties-content" role="tabpanel" id={panelId} aria-labelledby={tabId(activeTab)}>
        {/* Keyed by the field: a sub-editor's own state — the options
            editor's URL mode and its "Valid response", a half-typed JSON
            value — belonged to the previous field and carried over to the
            next, and a pending JSON edit could be saved into it. */}
        <Boundary resetKey={selectedField} fallback={(error) => <InspectorFailed field={selectedField} error={error} />}>
          {activeTab === 'main' && (
            <MainTab key={selectedField.id} field={selectedField} onUpdate={handleUpdate} onPropsUpdate={handlePropsUpdate} />
          )}
          {activeTab === 'style' && (
            <StyleTab key={selectedField.id} field={selectedField} onUpdate={handleUpdate} onPropsUpdate={handlePropsUpdate} />
          )}
          {activeTab === 'actions' && (
            <ActionsTab key={selectedField.id} field={selectedField} onUpdate={handleUpdate} />
          )}
          {activeTab === 'rules' && (
            <RulesTab key={selectedField.id} field={selectedField} onUpdate={handleUpdate} schema={schema} />
          )}
          {activeTab === 'translate' && (
            <TranslationsEditor key={selectedField.id} field={selectedField} locale={translating} onLocale={setTranslating} />
          )}
          <InspectorSlot field={selectedField} />
        </Boundary>
      </div>
    </div>
  );
}

/** Shown in place of the properties of a field the inspector could not draw. */
function InspectorFailed({ field, error }: { field: FieldDefinition; error: Error }) {
  const { removeField, undo, canUndo } = useBuilderState('removeField', 'undo', 'canUndo');
  const t = useT();
  return (
    <div className="kwf-properties-failed p-4" role="alert">
      <p className="text-sm">{t('insp.failed')}</p>
      <p className="text-xs text-[var(--kwfb-text-muted)]">
        {t('insp.failedDetail', { type: typeLabel(field.type, t), error: error.message })}
      </p>
      <div className="flex gap-2 mt-2">
        <button type="button" className="px-2 py-1 text-xs rounded border border-[var(--kwfb-border)] text-[var(--kwfb-text-primary)] hover:border-[var(--kwfb-accent)] disabled:opacity-50" onClick={() => removeField(field.id)}>
          {t('insp.deleteField')}
        </button>
        <button type="button" className="px-2 py-1 text-xs rounded border border-[var(--kwfb-border)] text-[var(--kwfb-text-primary)] hover:border-[var(--kwfb-accent)] disabled:opacity-50" onClick={undo} disabled={!canUndo}>
          {t('insp.undo')}
        </button>
      </div>
    </div>
  );
}

/**
 * The field's data key, edited as a draft and saved on Enter or on leaving
 * the box; Escape puts the saved one back.
 *
 * Every keystroke used to be saved through slugify-and-suffix and shown back
 * in the box: typing `emailConfirm` beside an `email` passed through `email`,
 * became `email2`, and ended as `email2Confirm`; `user_id` became `userId`.
 * A name is now kept exactly as typed, or refused with the reason.
 */
function NameField({ field }: { field: FieldDefinition }) {
  const renameField = useBuilderStore((s) => s.renameField);
  const store = useBuilderStoreApi();
  const t = useT();
  const fid = useFieldIds();
  const saved = field.name ?? '';
  const [draft, setDraft] = useState(saved);
  const [problem, setProblem] = useState<string | null>(null);

  // Another field selected, or this one renamed elsewhere — undo, the tree.
  useEffect(() => {
    setDraft(saved);
    setProblem(null);
  }, [field.id, saved]);

  const save = () =>
    setProblem(draft === saved ? null : (nameProblem(store.getState().schema, field.id, draft, t) ?? renameField(field.id, draft)));

  return (
    <div className="kwf-properties-field">
      <label className="kwf-properties-label" htmlFor={fid('name')}>
        {t('insp.name')} <span className="text-[var(--kwfb-error)]">*</span>
      </label>
      <input
        id={fid('name')}
        type="text"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setProblem(null);
        }}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          } else if (e.key === 'Escape' && draft !== saved) {
            // Handled here: it must not also close a host dialog.
            e.stopPropagation();
            setDraft(saved);
            setProblem(null);
          }
        }}
        aria-invalid={problem ? true : undefined}
        aria-describedby={fid('name-hint')}
        className="kwf-properties-input"
        placeholder="emailAddress"
        spellCheck={false}
      />
      <p
        id={fid('name-hint')}
        role={problem ? 'alert' : undefined}
        className={cn(
          'kwf-properties-hint text-xs mt-1',
          problem ? 'text-[var(--kwfb-error)]' : 'text-[var(--kwfb-text-muted)]'
        )}
      >
        {problem ?? t('insp.nameHint')}
      </p>
    </div>
  );
}

/**
 * The Main tab, generated from the field type's descriptor.
 *
 * It used to be a 1,200-line `switch (field.type)` plus hand-maintained type
 * lists deciding which shared settings to show. They drifted from the
 * components: 36 settings wrote keys nothing read, Tooltip and Size did
 * nothing on any field, fields typed with an alias (`radioGroup`,
 * `datePicker`) got no settings at all, and several components had no
 * editor for their main data. Now the descriptor declares its properties
 * (`properties`) and which shared settings apply (`supports`), and this
 * renders them — resolved through the registry, so aliases work.
 */
function MainTab({
  field,
  onUpdate,
  onPropsUpdate,
}: {
  field: FieldDefinition;
  onUpdate: (updates: Partial<FieldDefinition>) => void;
  onPropsUpdate: (updates: Record<string, unknown>) => void;
}) {
  const fid = useFieldIds();
  const t = useT();
  const descriptor = componentRegistry.get(field.type);
  const supports = descriptor?.supports ?? {};
  const props = { ...descriptor?.defaultProps, ...field.props } as Record<string, unknown>;
  const isInput = isInputType(descriptor);
  // An embedded form holds a value too: the record its fields fill.
  const holdsValue = isInput || typeof descriptor?.sectionFields === 'function';

  const editors = React.useContext(HostUiContext).editors;
  const textProp = (key: string, label: string, placeholder?: string) => {
    const editor = editors?.[`${field.type}.${key}`] ?? editors?.[key];
    return editor ? (
      <HostPropertyEditor editor={editor} field={field} name={key} label={label} value={props[key]} onPropsUpdate={onPropsUpdate} />
    ) : (
    <div className="kwf-properties-field">
      <label htmlFor={fid(key)} className="kwf-properties-label">
        {label}
      </label>
      <input
        id={fid(key)}
        type="text"
        value={(props[key] as string | undefined) ?? ''}
        onChange={(e) => onPropsUpdate({ [key]: e.target.value || clearedValue(field, key) })}
        className="kwf-properties-input"
        placeholder={placeholder}
      />
    </div>
    );
  };

  const checkProp = (key: string, label: string) => (
    <div className="kwf-properties-field">
      <label className="kwf-properties-checkbox">
        <input
          type="checkbox"
          checked={Boolean(field.props?.[key])}
          onChange={(e) => onPropsUpdate({ [key]: e.target.checked || undefined })}
        />
        <span className="text-sm">{label}</span>
      </label>
    </div>
  );

  return (
    <>
      <div className="kwf-properties-section">
        {/*
          The submitted payload is keyed by `name`. It used to be keyed by the
          generated `id`, producing `{"text-1738169400123": "..."}` — unusable
          by any backend.
        */}
        {holdsValue ? <NameField field={field} /> : null}

        <div className="kwf-properties-field">
          <label className="kwf-properties-label" htmlFor={fid('id')}>
            {t('insp.id')}
          </label>
          <input
            id={fid('id')}
            type="text"
            value={field.id}
            readOnly
            className="kwf-properties-input opacity-60"
            title={t('insp.idTip')}
          />
        </div>

        {supports.label !== false ? textProp('label', field.type === 'button' || field.type === 'reset' ? t('insp.buttonText') : t('insp.label')) : null}
        {supports.placeholder ? textProp('placeholder', t('insp.placeholder')) : null}
        {supports.helperText ? textProp('helperText', t('insp.helperText'), t('insp.helperTextPh')) : null}
        {supports.tooltip ? textProp('tooltip', t('insp.tooltip'), t('insp.tooltipPh')) : null}

        {supports.size ? (
          <div className="kwf-properties-field">
            <label htmlFor={fid('size')} className="kwf-properties-label">
              {t('insp.size')}
            </label>
            <select
              id={fid('size')}
              value={(field.props?.size as string) || 'md'}
              onChange={(e) => onPropsUpdate({ size: e.target.value === 'md' ? undefined : e.target.value })}
              className="kwf-properties-input"
            >
              <option value="sm">{t('insp.size.sm')}</option>
              <option value="md">{t('insp.size.md')}</option>
              <option value="lg">{t('insp.size.lg')}</option>
            </select>
          </div>
        ) : null}

        {supports.disabled ? checkProp('disabled', t('insp.disabled')) : null}
        {supports.readOnly ? checkProp('readOnly', t('insp.readOnly')) : null}

        <DefaultValueEditor field={field} onUpdate={onUpdate} />
      </div>

      <DescriptorProperties field={field} props={props} onPropsUpdate={onPropsUpdate} />
      {holdsValue ? <CalculationEditor field={field} onUpdate={onUpdate} onPropsUpdate={onPropsUpdate} /> : null}
    </>
  );
}

/** The host's panel at the foot of the inspector (`slots.inspector`). */
function InspectorSlot({ field }: { field: FieldDefinition | null }) {
  const slot = React.useContext(HostUiContext).slots?.inspector;
  const content = slot?.(field);
  return content ? <div className="kwf-inspector-slot">{content}</div> : null;
}

/**
 * A host's editor for a setting (`propertyEditors`), labelled as the
 * inspector's own are; it sets the prop as any other control does.
 */
function HostPropertyEditor({
  editor: Editor,
  field,
  name,
  label,
  value,
  onPropsUpdate,
}: {
  editor: React.ComponentType<import('../hostUi').PropertyEditorProps>;
  field: FieldDefinition;
  name: string;
  label: string;
  value: unknown;
  onPropsUpdate: (updates: Record<string, unknown>) => void;
}) {
  const id = useId();
  return (
    <div className="kwf-properties-field">
      <label htmlFor={id} className="kwf-properties-label">
        {label}
      </label>
      <Editor field={field} name={name} value={value} label={label} id={id} onChange={(next) => onPropsUpdate({ [name]: next })} />
    </div>
  );
}

/** The type's own properties, grouped, from `descriptor.properties`. */
function DescriptorProperties({
  field,
  props,
  onPropsUpdate,
}: {
  field: FieldDefinition;
  props: Record<string, unknown>;
  onPropsUpdate: (updates: Record<string, unknown>) => void;
}) {
  const t = useT();
  const descriptor = componentRegistry.get(field.type);
  const editors = React.useContext(HostUiContext).editors ?? {};
  // `displayOnly` is shown with the calculation it belongs to.
  const specs = (descriptor?.properties ?? []).filter((spec) => spec.key !== 'displayOnly' && (!spec.showWhen || spec.showWhen(props)));
  // Settings a host adds for this type, which the type doesn't declare.
  const declared = new Set((descriptor?.properties ?? []).map((spec) => spec.key));
  const added = Object.keys(editors)
    .filter((key) => key.startsWith(`${field.type}.`) && !declared.has(key.slice(field.type.length + 1)))
    .map((key) => key.slice(field.type.length + 1));
  if (!specs.length && !added.length) return null;

  // Keep declaration order, grouping properties under their section.
  const groups: Array<{ title: string; specs: PropertySpec[] }> = [];
  for (const spec of specs) {
    const title = spec.group ? t(`prop.group.${spec.group}`, null, spec.group) : t('insp.typeSettings', { type: typeLabel(field.type, t) });
    const group = groups.find((g) => g.title === title);
    if (group) group.specs.push(spec);
    else groups.push({ title, specs: [spec] });
  }

  return (
    <>
      {groups.map((group) => (
        <div key={group.title} className="kwf-properties-section">
          <div className="kwf-properties-section-header">{group.title}</div>
          {group.specs.map((spec) => {
            const editor = editors[`${field.type}.${spec.key}`] ?? editors[spec.key];
            return editor ? (
              <HostPropertyEditor
                key={spec.key}
                editor={editor}
                field={field}
                name={spec.key}
                label={t(`prop.${field.type}.${spec.key}`, null, '') || t(`prop.${spec.key}`, null, spec.label)}
                value={props[spec.key]}
                onPropsUpdate={onPropsUpdate}
              />
            ) : (
              <PropertyControl key={spec.key} spec={spec} field={field} props={props} onPropsUpdate={onPropsUpdate} />
            );
          })}
        </div>
      ))}
      {added.length ? (
        <div className="kwf-properties-section">
          <div className="kwf-properties-section-header">{t('insp.hostSettings')}</div>
          {added.map((key) => (
            <HostPropertyEditor
              key={key}
              editor={editors[`${field.type}.${key}`]}
              field={field}
              name={key}
              label={t(`prop.${field.type}.${key}`, null, '') || t(`prop.${key}`, null, key)}
              value={props[key]}
              onPropsUpdate={onPropsUpdate}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

/**
 * What clearing a text property stores. A key the type gives a default keeps
 * an empty string: cleared to `undefined`, the store deleted it and the
 * default came back — on the canvas at once, and in the saved JSON, the
 * preview and the PDF — while the box stayed empty. Other keys are unset.
 */
function clearedValue(field: FieldDefinition, key: string): '' | undefined {
  return componentRegistry.get(field.type)?.defaultProps?.[key] !== undefined ? '' : undefined;
}

/** One property editor, chosen by the spec's kind. */
function PropertyControl({
  spec,
  field,
  props,
  onPropsUpdate,
}: {
  spec: PropertySpec;
  field: FieldDefinition;
  props: Record<string, unknown>;
  onPropsUpdate: (updates: Record<string, unknown>) => void;
}) {
  const id = useId();
  const t = useT();
  const value = props[spec.key];
  const set = (next: unknown) => onPropsUpdate({ [spec.key]: next });
  // The descriptor's English, unless the designer's strings give the setting.
  const label = t(`prop.${field.type}.${spec.key}`, null, '') || t(`prop.${spec.key}`, null, spec.label);
  const hintText = spec.hint ? t(`hint.${field.type}.${spec.key}`, null, '') || t(`hint.${spec.key}`, null, spec.hint) : '';
  const hint = hintText ? (
    <p className="kwf-properties-hint text-xs text-[var(--kwfb-text-muted)] mt-1">{hintText}</p>
  ) : null;
  const labelled = (control: React.ReactNode) => (
    <div className="kwf-properties-field">
      <label htmlFor={id} className="kwf-properties-label">
        {label}
      </label>
      {control}
      {hint}
    </div>
  );

  switch (spec.kind) {
    case 'boolean':
      return (
        <div className="kwf-properties-field">
          <label className="kwf-properties-checkbox">
            <input type="checkbox" checked={Boolean(value)} onChange={(e) => set(e.target.checked)} />
            <span className="text-sm">{label}</span>
          </label>
          {hint}
        </div>
      );

    case 'number':
      return labelled(
        <input
          id={id}
          type="number"
          value={typeof value === 'number' ? value : typeof value === 'string' ? value : ''}
          min={spec.min}
          max={spec.max}
          step={spec.step}
          onChange={(e) => set(e.target.value === '' ? undefined : Number(e.target.value))}
          // Into the setting's range on leaving it, not while typing: on the
          // way to 120 a Diameter reads 1, below its 40. Kept as typed, a
          // ring's width beyond its diameter drew a negative radius.
          onBlur={(e) => {
            const typed = Number(e.target.value);
            if (e.target.value === '' || !Number.isFinite(typed)) return;
            const kept = Math.min(spec.max ?? Infinity, Math.max(spec.min ?? -Infinity, typed));
            if (kept !== typed) set(kept);
          }}
          className="kwf-properties-input"
          placeholder={spec.placeholder}
        />
      );

    case 'select': {
      const choices = spec.choices ?? [];
      const index = choices.findIndex((c) => String(c.value) === String(value ?? ''));
      return labelled(
        <select
          id={id}
          value={index >= 0 ? String(index) : ''}
          onChange={(e) => set(e.target.value === '' ? undefined : choices[Number(e.target.value)]?.value)}
          className="kwf-properties-input"
        >
          {index < 0 ? <option value="">{t('insp.default')}</option> : null}
          {choices.map((choice, i) => (
            <option key={i} value={i}>
              {choice.label}
            </option>
          ))}
        </select>
      );
    }

    case 'textarea':
      return labelled(
        <textarea
          id={id}
          value={(value as string) ?? ''}
          onChange={(e) => set(e.target.value || clearedValue(field, spec.key))}
          className="kwf-properties-input min-h-[72px] resize-y"
          placeholder={spec.placeholder}
        />
      );

    case 'color':
      return labelled(
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'}
            onChange={(e) => set(e.target.value)}
            className="kwf-properties-color-swatch"
            aria-label={t('insp.picker', { label })}
          />
          <input
            id={id}
            type="text"
            value={(value as string) ?? ''}
            onChange={(e) => set(e.target.value || clearedValue(field, spec.key))}
            className="kwf-properties-input flex-1"
            placeholder="#000000"
          />
        </div>
      );

    case 'date':
      return labelled(
        <input
          id={id}
          type="text"
          value={(value as string) ?? ''}
          onChange={(e) => set(e.target.value.trim() || undefined)}
          className="kwf-properties-input"
          placeholder={t('insp.datePh')}
        />
      );

    case 'list':
      return labelled(
        <ListText
          id={id}
          items={Array.isArray(value) ? (value as unknown[]).map(String) : []}
          separator={'\n'}
          onCommit={(items) => set(items.length ? items : undefined)}
          className="kwf-properties-input min-h-[72px] resize-y"
          placeholder={t('insp.listPh')}
        />
      );

    case 'records':
      return (
        <RecordsEditor
          label={label}
          hint={hintText || undefined}
          itemFields={spec.itemFields ?? [{ key: 'label', label: t('insp.label') }]}
          value={Array.isArray(value) ? (value as Array<Record<string, unknown>>) : []}
          onChange={(items) => set(items.length ? items : undefined)}
        />
      );

    case 'options':
      return (
        <div className="kwf-properties-group" role="group" aria-labelledby={`${id}-heading`}>
          <div id={`${id}-heading`} className="kwf-properties-subheading">
            {label}
          </div>
          <OptionsEditor
          options={normalizeOptions(value)}
          onChange={(options) => set(options)}
          optionsUrl={spec.key === 'options' ? ((props.optionsUrl as string) || '') : undefined}
          onOptionsUrlChange={spec.key === 'options' ? (url) => onPropsUpdate({ optionsUrl: url || undefined }) : undefined}
          optionsMapping={spec.key === 'options' ? (props.optionsMapping as OptionsMapping | undefined) : undefined}
          onOptionsMappingChange={spec.key === 'options' ? (mapping) => onPropsUpdate({ optionsMapping: mapping }) : undefined}
          />
        </div>
      );

    case 'tableColumns':
      return <TableColumnsEditor columns={(value as TableColumn[]) || []} onChange={(columns) => set(columns)} field={field} />;

    case 'tableRows':
      return <TableRowsEditor rows={value as Array<Record<string, unknown>> | undefined} columns={(props.columns as TableColumn[]) || []} onChange={set} />;

    case 'tableGroups':
      return <TableGroupsEditor groups={value as never} columns={(props.columns as TableColumn[]) || []} onChange={set} />;

    case 'matrix':
      return (
        <MatrixEditor
          rows={(props.rows as string[]) || []}
          columns={(props.columns as string[]) || []}
          onRowsChange={(rows) => onPropsUpdate({ rows })}
          onColumnsChange={(columns) => onPropsUpdate({ columns })}
        />
      );

    case 'childItems':
      return (
        <ChildItemsEditor
          field={field}
          childType={spec.childType ?? 'tab'}
          noun={componentRegistry.get(spec.childType ?? 'tab') ? typeLabel(spec.childType ?? 'tab', t).replace(/^Wizard /, '') : t('insp.item')}
        />
      );

    case 'childIndex': {
      const children = (field.children ?? []).filter((child) => child.type === spec.childType);
      return labelled(
        // By position: ids are regenerated when a field is duplicated.
        <select
          id={id}
          value={typeof value === 'number' ? value : 0}
          onChange={(e) => set(Number(e.target.value))}
          className="kwf-properties-input"
        >
          {children.map((child, index) => (
            <option key={child.id} value={index}>
              {(child.props?.label as string) || t('insp.childLabel', { type: spec.childType ?? '', n: index + 1 })}
            </option>
          ))}
        </select>
      );
    }

    case 'json':
      return labelled(<JsonTextarea id={id} value={value} onCommit={set} />);

    default:
      return labelled(
        <input
          id={id}
          type="text"
          value={(value as string | number | undefined) ?? ''}
          onChange={(e) => set(e.target.value || clearedValue(field, spec.key))}
          className="kwf-properties-input"
          placeholder={spec.placeholder}
        />
      );
  }
}

/** A list of small records (breadcrumb links, menu items, date presets). */
function RecordsEditor({
  label,
  hint,
  itemFields,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  itemFields: NonNullable<PropertySpec['itemFields']>;
  value: Array<Record<string, unknown>>;
  onChange: (items: Array<Record<string, unknown>>) => void;
}) {
  const update = (index: number, key: string, next: unknown) =>
    onChange(value.map((item, i) => (i === index ? { ...item, [key]: next } : item)));
  const noun = label.replace(/s$/, '').toLowerCase();
  const t = useT();

  return (
    <fieldset className="kwf-properties-list px-4 py-2 space-y-2">
      <legend className="kwf-properties-label">{label}</legend>
      {value.map((item, index) => (
        <div key={index} className="flex items-center gap-1 p-2 bg-[var(--kwfb-bg-surface)] rounded">
          {itemFields.map((f) =>
            f.kind === 'boolean' ? (
              <label key={f.key} className="kwf-properties-checkbox text-xs">
                <input
                  type="checkbox"
                  checked={Boolean(item[f.key])}
                  onChange={(e) => update(index, f.key, e.target.checked)}
                />
                <span>{f.label}</span>
              </label>
            ) : (
              <input
                key={f.key}
                type={f.kind === 'number' ? 'number' : 'text'}
                value={(item[f.key] as string | number | undefined) ?? ''}
                onChange={(e) =>
                  update(index, f.key, f.kind === 'number' ? (e.target.value === '' ? undefined : Number(e.target.value)) : e.target.value)
                }
                className="kwf-properties-input flex-1 min-w-0 text-xs"
                placeholder={f.label}
                aria-label={t('rec.item', { field: f.label, noun, n: index + 1 })}
              />
            )
          )}
          <button
            type="button"
            onClick={() => onChange(value.filter((_, i) => i !== index))}
            className="p-1 text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-error)]"
            aria-label={t('rec.remove', { noun, n: index + 1 })}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...value, Object.fromEntries(itemFields.map((f) => [f.key, f.kind === 'boolean' ? false : '']))])}
        className="w-full py-1.5 text-xs rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)] hover:text-[var(--kwfb-accent)]"
      >
        {t('rec.add', { noun })}
      </button>
      {hint ? <p className="kwf-properties-hint text-xs text-[var(--kwfb-text-muted)]">{hint}</p> : null}
    </fieldset>
  );
}

// Matrix editor
function MatrixEditor({
  rows,
  columns,
  onRowsChange,
  onColumnsChange,
}: {
  rows: string[];
  columns: string[];
  onRowsChange: (rows: string[]) => void;
  onColumnsChange: (columns: string[]) => void;
}) {
  const t = useT();
  return (
    <div className="px-4 py-2 space-y-4">
      {/* Rows */}
      <fieldset className="kwf-properties-list space-y-2">
        <legend className="kwf-properties-label">{t('matrix.rows')}</legend>
        {rows.map((row, index) => (
          <div key={index} className="flex items-center gap-1">
            <input
              type="text"
              value={row}
              onChange={(e) => {
                const newRows = [...rows];
                newRows[index] = e.target.value;
                onRowsChange(newRows);
              }}
              className="kwf-properties-input flex-1 text-xs"
              aria-label={t('matrix.row', { n: index + 1 })}
            />
            <button
              type="button"
              onClick={() => onRowsChange(rows.filter((_, i) => i !== index))}
              className="p-1 text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-error)]"
              aria-label={t('matrix.removeRow', { n: index + 1 })}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => onRowsChange([...rows, t('matrix.row', { n: nextFree((i) => t('matrix.row', { n: i }), rows, rows.length + 1) })])}
          className="w-full py-1 text-xs rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)]"
        >
          {t('matrix.addRow')}
        </button>
        <DuplicateNote what="rows" values={rows} />
      </fieldset>

      {/* Columns */}
      <fieldset className="kwf-properties-list space-y-2">
        <legend className="kwf-properties-label">{t('matrix.columns')}</legend>
        {columns.map((col, index) => (
          <div key={index} className="flex items-center gap-1">
            <input
              type="text"
              value={col}
              onChange={(e) => {
                const newCols = [...columns];
                newCols[index] = e.target.value;
                onColumnsChange(newCols);
              }}
              className="kwf-properties-input flex-1 text-xs"
              aria-label={t('matrix.column', { n: index + 1 })}
            />
            <button
              type="button"
              onClick={() => onColumnsChange(columns.filter((_, i) => i !== index))}
              className="p-1 text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-error)]"
              aria-label={t('col.remove', { n: index + 1 })}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => onColumnsChange([...columns, t('matrix.column', { n: nextFree((i) => t('matrix.column', { n: i }), columns, columns.length + 1) })])}
          className="w-full py-1 text-xs rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)]"
        >
          {t('col.add')}
        </button>
        <DuplicateNote what="columns" values={columns} />
      </fieldset>
    </div>
  );
}

/**
 * The tabs of a Tabs field, or the steps of a Wizard — its child fields.
 *
 * This used to edit `props.tabs` / `props.steps`, string lists nothing reads:
 * the renderer draws one tab per child, so adding "Tab 2" here changed
 * nothing on the canvas. It now edits the children themselves.
 */
function ChildItemsEditor({
  field,
  childType,
  noun,
}: {
  field: FieldDefinition;
  childType: string;
  noun: string;
}) {
  const { createField, insertField, removeField, updateFieldProps, selectField } = useBuilderState('createField', 'insertField', 'removeField', 'updateFieldProps', 'selectField');
  const items = (field.children ?? []).filter((child) => child.type === childType);
  const t = useT();

  const addItem = () => {
    const defaults = componentRegistry.get(childType)?.defaultProps ?? {};
    insertField(createField(childType, { ...defaults, label: t('child.new', { noun, n: items.length + 1 }) }), {
      parentId: field.id,
    });
    // Inserting selects the new child; keep editing the parent here.
    selectField(field.id);
  };

  return (
    <fieldset className="kwf-properties-list px-4 py-2 space-y-2">
      <legend className="kwf-properties-label">{t('child.legend', { noun })}</legend>
      {items.map((item, index) => (
        <div key={item.id} className="flex items-center gap-1">
          <input
            type="text"
            value={(item.props?.label as string) ?? ''}
            onChange={(e) => updateFieldProps(item.id, { label: e.target.value })}
            className="kwf-properties-input flex-1 text-xs"
            aria-label={t('child.label', { noun, n: index + 1 })}
          />
          <button
            type="button"
            onClick={() => removeField(item.id)}
            className="p-1 text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-error)]"
            // The last one stays: a Tabs with no tab renders nothing to drop into.
            disabled={items.length <= 1}
            aria-label={t('child.remove', { noun: noun.toLowerCase(), n: index + 1 })}
            title={t('child.removeTip', { noun: noun.toLowerCase() })}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={addItem}
        className="w-full py-1 text-xs rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)]"
      >
        {t('child.add', { noun })}
      </button>
    </fieldset>
  );
}

// Style Tab with Layout Controls
function StyleTab({
  field,
  onUpdate,
  onPropsUpdate,
}: {
  field: FieldDefinition;
  onUpdate: (updates: Partial<FieldDefinition>) => void;
  onPropsUpdate: (updates: Record<string, unknown>) => void;
}) {
  const fid = useFieldIds();
  const t = useT();
  return (
    <>
      {/* Layout - Width & Column */}
      <div className="kwf-properties-section">
        <div className="kwf-properties-section-header">{t('style.layout')}</div>

        {/*
          There used to be a second "Width" here — a number plus a unit — that
          wrote `props.width`/`props.widthUnit`. Nothing renders either, so it
          was a control with no effect, sharing a label with the one below and
          laid out so badly its value box was 22px wide. The column span below
          is how width works.
        */}
        <div className="kwf-properties-field">
          <label className="kwf-properties-label" htmlFor={fid('width')}>
            {t('style.width')}
          </label>
          <select
            id={fid('width')}
            value={(field.props?.columnSpan as number) || 12}
            onChange={(e) => onPropsUpdate({ columnSpan: parseInt(e.target.value) })}
            className="kwf-properties-input"
          >
            <option value={12}>{t('style.w12')}</option>
            <option value={9}>{t('style.w9')}</option>
            <option value={8}>{t('style.w8')}</option>
            <option value={6}>{t('style.w6')}</option>
            <option value={4}>{t('style.w4')}</option>
            <option value={3}>{t('style.w3')}</option>
          </select>
          <p className="text-xs text-[var(--kwfb-text-muted)] mt-1">
            {t('style.widthHint')}
          </p>
        </div>

        {/*
          `row` pins a field to a numbered row, overriding the width flow above.
          It used to read `props.row || 0`, which displayed 0 for every field
          whether or not one was set, and wrote `row: 0` the moment you touched
          anything — silently pinning the field to explicit row 0 and merging it
          with everything else that had been touched. An empty value now means
          "flow", which is what the placeholder always claimed.
        */}
        <div className="kwf-properties-field">
          <label className="kwf-properties-label" htmlFor={fid('row')}>
            {t('style.row')}
          </label>
          <input
            id={fid('row')}
            type="number"
            value={typeof field.props?.row === 'number' ? (field.props.row as number) : ''}
            onChange={(e) => {
              const raw = e.target.value.trim();
              onPropsUpdate({ row: raw === '' ? undefined : parseInt(raw, 10) });
            }}
            className="kwf-properties-input"
            min={0}
            placeholder={t('style.auto')}
          />
          <p className="text-xs text-[var(--kwfb-text-muted)] mt-1">
            {t('style.rowHint')}
          </p>
        </div>
      </div>

      {/* Spacing */}
      <div className="kwf-properties-section">
        <div className="kwf-properties-section-header">{t('style.spacing')}</div>
        <div className="grid grid-cols-2 gap-2 px-4 py-2">
          <div>
            <label htmlFor={fid('margin-top')} className="kwf-properties-label text-xs">{t('style.marginTop')}</label>
            <select
              id={fid('margin-top')}
              value={(field.props?.marginTop as string) || ''}
              onChange={(e) => onPropsUpdate({ marginTop: e.target.value })}
              className="kwf-properties-input text-xs"
            >
              <option value="">{t('style.auto')}</option>
              <option value="0">{t('style.none')}</option>
              <option value="4px">{'4px'}</option>
              <option value="8px">{'8px'}</option>
              <option value="16px">{'16px'}</option>
              <option value="24px">{'24px'}</option>
              <option value="32px">{'32px'}</option>
            </select>
          </div>
          <div>
            <label htmlFor={fid('margin-bottom')} className="kwf-properties-label text-xs">{t('style.marginBottom')}</label>
            <select
              id={fid('margin-bottom')}
              value={(field.props?.marginBottom as string) || ''}
              onChange={(e) => onPropsUpdate({ marginBottom: e.target.value })}
              className="kwf-properties-input text-xs"
            >
              <option value="">{t('style.auto')}</option>
              <option value="0">{t('style.none')}</option>
              <option value="4px">{'4px'}</option>
              <option value="8px">{'8px'}</option>
              <option value="16px">{'16px'}</option>
              <option value="24px">{'24px'}</option>
              <option value="32px">{'32px'}</option>
            </select>
          </div>
          <div>
            <label htmlFor={fid('margin-left')} className="kwf-properties-label text-xs">{t('style.marginLeft')}</label>
            <select
              id={fid('margin-left')}
              value={(field.props?.marginLeft as string) || ''}
              onChange={(e) => onPropsUpdate({ marginLeft: e.target.value })}
              className="kwf-properties-input text-xs"
            >
              <option value="">{t('style.auto')}</option>
              <option value="0">{t('style.none')}</option>
              <option value="4px">{'4px'}</option>
              <option value="8px">{'8px'}</option>
              <option value="16px">{'16px'}</option>
            </select>
          </div>
          <div>
            <label htmlFor={fid('margin-right')} className="kwf-properties-label text-xs">{t('style.marginRight')}</label>
            <select
              id={fid('margin-right')}
              value={(field.props?.marginRight as string) || ''}
              onChange={(e) => onPropsUpdate({ marginRight: e.target.value })}
              className="kwf-properties-input text-xs"
            >
              <option value="">{t('style.auto')}</option>
              <option value="0">{t('style.none')}</option>
              <option value="4px">{'4px'}</option>
              <option value="8px">{'8px'}</option>
              <option value="16px">{'16px'}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Component Styling */}
      <div className="kwf-properties-section">
        <div className="kwf-properties-section-header">{t('style.component')}</div>
        <div className="kwf-properties-field">
          <label htmlFor={fid('css-class')} className="kwf-properties-label">{t('style.cssClass')}</label>
          <input
            id={fid('css-class')}
            type="text"
            value={field.className || ''}
            onChange={(e) => onUpdate({ className: e.target.value })}
            className="kwf-properties-input"
            placeholder="my-custom-class"
          />
        </div>
        {/* A type with a `color` of its own (a progress bar's fill) edits it
            on the Main tab; here it would set the same prop twice over. */}
        {componentRegistry.get(field.type)?.properties?.some((spec) => spec.key === 'color') ? null : (
          <div className="kwf-properties-field">
            <label htmlFor={fid('text-color')} className="kwf-properties-label">{t('style.textColor')}</label>
            <input
              id={fid('text-color')}
              type="text"
              value={(field.props?.color as string) || ''}
              onChange={(e) => onPropsUpdate({ color: e.target.value })}
              className="kwf-properties-input"
              placeholder="#000000"
            />
          </div>
        )}
        <div className="kwf-properties-field">
          <label htmlFor={fid('background-color')} className="kwf-properties-label">{t('style.background')}</label>
          <input
            id={fid('background-color')}
            type="text"
            value={(field.props?.backgroundColor as string) || ''}
            onChange={(e) => onPropsUpdate({ backgroundColor: e.target.value })}
            className="kwf-properties-input"
            placeholder="#ffffff"
          />
        </div>
      </div>
    </>
  );
}

// Field Action type
/** The editor's working shape for one action, mapped to `FieldActionSpec`. */
interface FieldActionConfig {
  /** Lifecycle event this action belongs to. */
  type: string;
  /** Registered action name, e.g. `copyToField`. */
  handler: string;
  /** Parameters passed to the handler. */
  data?: Record<string, unknown>;
  /** Debounce in milliseconds — mainly useful on onChange. */
  debounce?: number;
}

/**
 * Presentation for the handlers the engine ships with.
 *
 * The dropdown itself is built from `getRegisteredActionNames()`, not from this
 * map — so a handler the host registered with `registerAction()` shows up here
 * automatically, and a handler removed from the engine can never be offered.
 * This map only supplies a friendly label and grouping; anything it does not
 * know about is listed under "Custom" with its raw name.
 */
const ACTION_META: Record<string, { group: string }> = {
  log: { group: 'field' },
  clearField: { group: 'field' },
  copyToField: { group: 'field' },
  setFieldValue: { group: 'field' },
  validateDependents: { group: 'field' },
  focusField: { group: 'field' },
  scrollToField: { group: 'field' },
  showAlert: { group: 'field' },
  navigate: { group: 'navigation' },
  callApi: { group: 'api' },
  storeLocal: { group: 'storage' },
  loadLocal: { group: 'storage' },
  submit: { group: 'form' },
  reset: { group: 'form' },
};

/** Each action's name is `action.<name>`, each group's `action.group.<group>`. */
const ACTION_GROUP_ORDER = ['field', 'navigation', 'api', 'storage', 'form', 'custom'];

/** Group the engine's action names for the `<optgroup>`s in the editor. */
function groupActionNames(names: string[], t: Translate): Array<{ group: string; options: Array<{ value: string; label: string }> }> {
  const byGroup = new Map<string, Array<{ value: string; label: string }>>();

  for (const name of names) {
    const meta = ACTION_META[name];
    const group = meta?.group ?? 'custom';
    const list = byGroup.get(group) ?? [];
    // A host's own action by its name, unless the designer's strings name it.
    list.push({ value: name, label: t(`action.${name}` as MessageKey, null, name) });
    byGroup.set(group, list);
  }

  return ACTION_GROUP_ORDER.filter((group) => byGroup.has(group)).map((group) => ({
    group: t(`action.group.${group}` as MessageKey),
    options: byGroup.get(group)!,
  }));
}

// Actions Tab
/** Section names for a field's action events. */

function ActionsTab({
  field,
  onUpdate,
}: {
  field: FieldDefinition;
  onUpdate: (updates: Partial<FieldDefinition>) => void;
}) {
  const fid = useFieldIds();
  // Actions live on `field.actions`, which is what the renderer executes.
  //
  // This editor previously wrote `props.onChangeActions` and friends — a
  // location nothing read, so every action configured here was inert. The
  // editor's own shape (`handler` + `data`) is mapped to the schema's
  // (`type` + `params`) on the way in and out.
  type EventName = 'onChange' | 'onBlur' | 'onFocus';

  // Read once per mount: `registerAction()` is app-startup setup, so the list
  // is stable for the life of the editor.
  const t = useT();
  const actionGroups = useMemo(() => groupActionNames(getRegisteredActionNames(), t), [t]);

  const readActions = (event: EventName): FieldActionConfig[] =>
    (field.actions?.[event] ?? []).map((spec) => ({
      type: event,
      handler: spec.type,
      data: (spec.params ?? {}) as Record<string, unknown>,
      debounce: spec.debounce,
    }));

  const writeActions = (event: EventName, list: FieldActionConfig[]) => {
    onUpdate({
      actions: {
        ...field.actions,
        [event]: list.map((a) => ({
          type: a.handler,
          params: a.data,
          ...(a.debounce ? { debounce: a.debounce } : {}),
        })),
      },
    });
  };

  const tip = t('actions.tip').split('{code}');
  const onChangeActions = readActions('onChange');
  const onBlurActions = readActions('onBlur');
  const onFocusActions = readActions('onFocus');

  const addAction = (eventType: EventName) => {
    writeActions(eventType, [
      ...readActions(eventType),
      { type: eventType, handler: 'log', data: {} },
    ]);
  };

  const updateAction = (eventType: string, index: number, updates: Partial<FieldActionConfig>) => {
    const event = eventType as EventName;
    writeActions(
      event,
      readActions(event).map((a, i) => (i === index ? { ...a, ...updates } : a))
    );
  };

  const removeAction = (eventType: string, index: number) => {
    const event = eventType as EventName;
    writeActions(
      event,
      readActions(event).filter((_, i) => i !== index)
    );
  };

  const renderActionEditor = (action: FieldActionConfig, eventType: string, index: number) => (
    <div
      key={index}
      role="group"
      aria-label={t('actions.group', { event: t(`event.${eventType}` as MessageKey, null, eventType), n: index + 1 })}
      className="p-2 bg-[var(--kwfb-bg-surface)] rounded mb-2"
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-[var(--kwfb-text-secondary)]">{t('actions.title', { n: index + 1 })}</span>
        <button
          type="button"
          onClick={() => removeAction(eventType, index)}
          className="text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-error)]"
          aria-label={t('actions.remove', { n: index + 1 })}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      <select
        aria-label={t('actions.select')}
        value={action.handler}
        onChange={(e) => updateAction(eventType, index, { handler: e.target.value })}
        className="kwf-properties-input text-xs mb-2"
      >
        {actionGroups.map(({ group, options }) => (
          <optgroup key={group} label={group}>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>

      {/* Action-specific parameters */}
      {(action.handler === 'clearField' || action.handler === 'copyToField' || 
        action.handler === 'setFieldValue' || action.handler === 'focusField' || 
        action.handler === 'scrollToField') && (
        <input
          type="text"
          value={(action.data?.targetField as string) || ''}
          onChange={(e) => updateAction(eventType, index, { data: { ...action.data, targetField: e.target.value } })}
          className="kwf-properties-input text-xs"
          placeholder={t('actions.targetPh')}
          aria-label={t('actions.target')}
        />
      )}

      {action.handler === 'setFieldValue' && (
        <input
          type="text"
          value={(action.data?.value as string) || ''}
          onChange={(e) => updateAction(eventType, index, { data: { ...action.data, value: e.target.value } })}
          className="kwf-properties-input text-xs mt-1"
          placeholder={t('actions.valuePh')}
          aria-label={t('actions.valuePh')}
        />
      )}

      {action.handler === 'showAlert' && (
        <input
          type="text"
          value={(action.data?.message as string) || ''}
          onChange={(e) => updateAction(eventType, index, { data: { ...action.data, message: e.target.value } })}
          className="kwf-properties-input text-xs"
          placeholder={t('actions.alertPh')}
          aria-label={t('actions.alertPh')}
        />
      )}

      {action.handler === 'navigate' && (
        <>
          <input
            type="text"
            value={(action.data?.url as string) || ''}
            onChange={(e) => updateAction(eventType, index, { data: { ...action.data, url: e.target.value } })}
            className="kwf-properties-input text-xs"
            placeholder={t('actions.urlPh')}
            aria-label={t('actions.url')}
          />
          <label className="kwf-properties-checkbox mt-1">
            <input
              type="checkbox"
              checked={!!action.data?.newTab}
              onChange={(e) => updateAction(eventType, index, { data: { ...action.data, newTab: e.target.checked } })}
            />
            <span className="text-xs">{t('actions.newTab')}</span>
          </label>
        </>
      )}

      {action.handler === 'callApi' && (
        <>
          <input
            type="text"
            value={(action.data?.url as string) || ''}
            onChange={(e) => updateAction(eventType, index, { data: { ...action.data, url: e.target.value } })}
            className="kwf-properties-input text-xs"
            placeholder={t('actions.apiUrl')}
            aria-label={t('actions.apiUrl')}
          />
          <select
            value={(action.data?.method as string) || 'POST'}
            onChange={(e) => updateAction(eventType, index, { data: { ...action.data, method: e.target.value } })}
            className="kwf-properties-input text-xs mt-1"
            aria-label={t('actions.method')}
          >
            <option value="GET">{'GET'}</option>
            <option value="POST">{'POST'}</option>
            <option value="PUT">{'PUT'}</option>
            <option value="PATCH">{'PATCH'}</option>
          </select>
          {/* The action sends this field's value; other values only as named here. */}
          <ListText
            id={fid(`${eventType}-${index}-fields`)}
            items={Array.isArray(action.data?.fields) ? (action.data.fields as unknown[]).map(String) : []}
            separator=","
            onCommit={(items) => updateAction(eventType, index, { data: { ...action.data, fields: items.length ? items : undefined } })}
            className="kwf-properties-input text-xs mt-1"
            placeholder={t('actions.alsoSendPh')}
            ariaLabel={t('actions.alsoSend')}
          />
        </>
      )}

      {(action.handler === 'storeLocal' || action.handler === 'loadLocal') && (
        <input
          type="text"
          value={(action.data?.key as string) || ''}
          onChange={(e) => updateAction(eventType, index, { data: { ...action.data, key: e.target.value } })}
          className="kwf-properties-input text-xs"
          placeholder={t('actions.storagePh')}
          aria-label={t('actions.storage')}
        />
      )}
    </div>
  );

  return (
    <>
      {/* onChange Actions */}
      <div className="kwf-properties-section">
        <div className="kwf-properties-section-header">
          <span className="flex items-center gap-1">
            <ActionsIcon />
            {/* The event's name in the schema, which is code. */}
            {'onChange'}
          </span>
          <span className="text-[10px] text-[var(--kwfb-text-muted)] ms-auto">
            {onChangeActions.length > 0 && t.n('actions.count', onChangeActions.length)}
          </span>
        </div>
        <div className="px-4 py-2">
          {onChangeActions.map((action, index) => renderActionEditor(action, 'onChange', index))}
          <button
            type="button"
            onClick={() => addAction('onChange')}
            className="w-full py-2 text-xs rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)] hover:text-[var(--kwfb-accent)] transition-colors"
          >
            {t('actions.add')}
          </button>
        </div>
      </div>

      {/* onBlur Actions */}
      <div className="kwf-properties-section">
        <div className="kwf-properties-section-header">
          <span className="flex items-center gap-1">
            <ActionsIcon />
            {/* The event's name in the schema, which is code. */}
            {'onBlur'}
          </span>
          <span className="text-[10px] text-[var(--kwfb-text-muted)] ms-auto">
            {onBlurActions.length > 0 && t.n('actions.count', onBlurActions.length)}
          </span>
        </div>
        <div className="px-4 py-2">
          {onBlurActions.map((action, index) => renderActionEditor(action, 'onBlur', index))}
          <button
            type="button"
            onClick={() => addAction('onBlur')}
            className="w-full py-2 text-xs rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)] hover:text-[var(--kwfb-accent)] transition-colors"
          >
            {t('actions.add')}
          </button>
        </div>
      </div>

      {/* onFocus Actions */}
      <div className="kwf-properties-section">
        <div className="kwf-properties-section-header">
          <span className="flex items-center gap-1">
            <ActionsIcon />
            {/* The event's name in the schema, which is code. */}
            {'onFocus'}
          </span>
          <span className="text-[10px] text-[var(--kwfb-text-muted)] ms-auto">
            {onFocusActions.length > 0 && t.n('actions.count', onFocusActions.length)}
          </span>
        </div>
        <div className="px-4 py-2">
          {onFocusActions.map((action, index) => renderActionEditor(action, 'onFocus', index))}
          <button
            type="button"
            onClick={() => addAction('onFocus')}
            className="w-full py-2 text-xs rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)] hover:text-[var(--kwfb-accent)] transition-colors"
          >
            {t('actions.add')}
          </button>
        </div>
      </div>

      {/* Info Section */}
      <div className="kwf-properties-section">
        {/* Tokenised, and no longer naming `callApi` — that was never one of
            the engine's built-ins, so the tip pointed at an action the
            dropdown above cannot offer. */}
        <div className="kwf-properties-tip">
          <p>
            <strong>{t('actions.tipLabel')}</strong> {tip[0]}
            <code>{'registerAction()'}</code>
            {tip[1]}
          </p>
        </div>
      </div>
    </>
  );
}

/** A number field's value: `0` stays 0, and decimals are kept. */
const numberOrUndefined = (raw: string) => (raw === '' || Number.isNaN(Number(raw)) ? undefined : Number(raw));

// Rules Tab with Validation and Conditional Logic
/** Validation rules the Rules tab offers, with their display names. */
const VALIDATION_RULES: ReadonlyArray<readonly [type: string, label: MessageKey]> = [
  ['required', 'rule.required'],
  ['email', 'rule.email'],
  ['minLength', 'rule.minLength'],
  ['maxLength', 'rule.maxLength'],
  ['min', 'rule.min'],
  ['max', 'rule.max'],
  ['pattern', 'rule.pattern'],
  ['url', 'rule.url'],
];

/** What a numeric rule's value means, for the value input's name. */
const RULE_VALUE_NAMES: Record<string, MessageKey> = {
  minLength: 'ruleValue.minLength',
  maxLength: 'ruleValue.maxLength',
  min: 'ruleValue.min',
  max: 'ruleValue.max',
};

/** A rule type's name; a type the list does not offer, as written. */
const ruleLabel = (type: string, t: Translate) => {
  const key = VALIDATION_RULES.find(([value]) => value === type)?.[1];
  return key ? t(key) : type;
};

function RulesTab({
  field,
  onUpdate,
  schema,
}: {
  field: FieldDefinition;
  onUpdate: (updates: Partial<FieldDefinition>) => void;
  schema: import('@kraftwizard/forms-core').FormSchema;
}) {
  const t = useT();
  const validation = field.validation || [];

  /**
   * Keep `props.required` in step with the `required` validation rule.
   *
   * They are read by different consumers: the rule blocks submission, while
   * the asterisk beside the label comes from the prop. Writing only the rule
   * produced a field that rejected an empty submit while showing nothing to
   * say it was mandatory — the user found out by being refused.
   */
  const withRequiredFlag = (rules: ValidationRule[]): Partial<FieldDefinition> => {
    const isRequired = rules.some((rule) => rule.type === 'required');
    if (Boolean(field.props?.required) === isRequired) return { validation: rules };
    return { validation: rules, props: { ...field.props, required: isRequired } };
  };

  const addValidationRule = (type: string) => {
    const newRule: ValidationRule = { type, message: '' };
    onUpdate(withRequiredFlag([...validation, newRule]));
  };

  const updateValidationRule = (index: number, updates: Partial<ValidationRule>) => {
    const updated = validation.map((rule, i) => (i === index ? { ...rule, ...updates } : rule));
    onUpdate(withRequiredFlag(updated));
  };

  const removeValidationRule = (index: number) => {
    onUpdate(withRequiredFlag(validation.filter((_, i) => i !== index)));
  };

  return (
    <>
      {/* Validation Rules */}
      <div className="kwf-properties-section">
        <div className="kwf-properties-section-header">{t('rules.validation')}</div>
        
        {/* Existing Rules */}
        {validation.map((rule, index) => (
          <div
            key={index}
            role="group"
            aria-label={t('rules.rule', { rule: ruleLabel(rule.type, t) })}
            className="px-4 py-2 border-b border-[var(--kwfb-border)]"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-[var(--kwfb-text-primary)]">
                {ruleLabel(rule.type, t)}
              </span>
              <button
                type="button"
                onClick={() => removeValidationRule(index)}
                className="p-1 text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-error)]"
                aria-label={t('rules.remove', { rule: ruleLabel(rule.type, t) })}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <input
              type="text"
              value={rule.message || ''}
              onChange={(e) => updateValidationRule(index, { message: e.target.value })}
              className="kwf-properties-input text-xs"
              placeholder={t('rules.messagePh')}
              aria-label={t('rules.messagePh')}
            />
            {(rule.type === 'minLength' || rule.type === 'maxLength' || rule.type === 'min' || rule.type === 'max') && (
              // `parseInt` dropped decimals (a minimum of 0.5 became 0) and
              // `|| ''` showed a limit of 0 as blank.
              <input
                type="number"
                value={typeof rule.value === 'number' ? rule.value : ''}
                onChange={(e) => updateValidationRule(index, { value: numberOrUndefined(e.target.value) })}
                className="kwf-properties-input text-xs mt-1"
                placeholder={t('rules.valuePh')}
                aria-label={t(RULE_VALUE_NAMES[rule.type])}
              />
            )}
            {rule.type === 'pattern' && (() => {
              // Say so when the form will not use the pattern: an invalid one,
              // or one that could freeze the page on some inputs.
              const source = typeof rule.value === 'string' ? rule.value : '';
              const problem = source ? patternProblem(source) : null;
              const hintId = `pattern-problem-${index}`;
              return (
                <>
                  <input
                    type="text"
                    value={source}
                    onChange={(e) => updateValidationRule(index, { value: e.target.value })}
                    className="kwf-properties-input text-xs mt-1"
                    placeholder={t('rules.patternPh')}
                    aria-label={t('rules.regex')}
                    aria-invalid={problem ? true : undefined}
                    aria-describedby={problem ? hintId : undefined}
                  />
                  {problem && (
                    <p id={hintId} className="kwf-properties-hint text-xs mt-1 text-[var(--kwfb-error)]">
                      {t('rules.patternUnused', { problem: describePatternProblem(problem) })}
                    </p>
                  )}
                </>
              );
            })()}
          </div>
        ))}

        {/* Add Rule Dropdown */}
        <div className="kwf-properties-field">
          <select
            onChange={(e) => {
              if (e.target.value) {
                addValidationRule(e.target.value);
                e.target.value = '';
              }
            }}
            className="kwf-properties-input"
            defaultValue=""
            aria-label={t('rules.add')}
          >
            <option value="" disabled>{t('rules.addOption')}</option>
            {VALIDATION_RULES.map(([value, label]) => (
              <option key={value} value={value}>
                {t(label)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Conditional Logic, with its "and", "or" and "otherwise" — loaded
          the first time the Rules tab opens. */}
      <ConditionsEditor field={field} onUpdate={onUpdate} schema={schema} />
    </>
  );
}

// Options Editor with External URL support
/** How to read value/label out of a remote options response. */
interface OptionsMapping {
  valueField?: string;
  labelField?: string;
}

/**
 * The form's own settings, shown when no field is selected.
 *
 * Nothing in the designer wrote them: every form was "New Form" in its code,
 * its PDF and its file names, had no description, and could not be made
 * right to left.
 */
function FormInspector() {
  const { schema, updateSchema } = useBuilderState('schema', 'updateSchema');
  const fid = useFieldIds();
  const t = useT();
  const settings = schema.settings ?? {};
  const setSetting = (patch: Partial<NonNullable<FormSchema['settings']>>) =>
    updateSchema({ settings: { ...settings, ...patch } });

  // The id names the form in storage and files; an empty one is not saved.
  const [idDraft, setIdDraft] = React.useState(schema.id);
  const [idShown, setIdShown] = React.useState(schema.id);
  if (schema.id !== idShown) {
    setIdShown(schema.id);
    setIdDraft(schema.id);
  }

  return (
    <div className="px-4 py-3 space-y-3">
      <div className="kwf-properties-field">
        <label htmlFor={fid('form-title')} className="kwf-properties-label">{t('form.title')}</label>
        <input
          id={fid('form-title')}
          type="text"
          value={schema.title ?? ''}
          onChange={(e) => updateSchema({ title: e.target.value })}
          className="kwf-properties-input"
          placeholder={t('canvas.untitled')}
        />
      </div>
      <div className="kwf-properties-field">
        <label htmlFor={fid('form-description')} className="kwf-properties-label">{t('form.description')}</label>
        <textarea
          id={fid('form-description')}
          value={schema.description ?? ''}
          onChange={(e) => updateSchema({ description: e.target.value || undefined })}
          className="kwf-properties-input min-h-[64px] resize-y"
        />
      </div>
      <div className="kwf-properties-field">
        <label htmlFor={fid('form-id')} className="kwf-properties-label">{t('form.id')}</label>
        <input
          id={fid('form-id')}
          type="text"
          value={idDraft}
          onChange={(e) => setIdDraft(e.target.value)}
          onBlur={() => {
            const next = idDraft.trim();
            if (next && next !== schema.id) updateSchema({ id: next });
            else setIdDraft(schema.id);
          }}
          className="kwf-properties-input font-mono text-xs"
        />
      </div>
      <div className="kwf-properties-field">
        <label htmlFor={fid('form-direction')} className="kwf-properties-label">{t('form.direction')}</label>
        <select
          id={fid('form-direction')}
          value={settings.direction ?? ''}
          onChange={(e) => setSetting({ direction: (e.target.value || undefined) as 'ltr' | 'rtl' | undefined })}
          className="kwf-properties-input"
        >
          <option value="">{t('form.dirAuto')}</option>
          <option value="ltr">{t('form.ltr')}</option>
          <option value="rtl">{t('form.rtl')}</option>
        </select>
      </div>
      <label className="kwf-properties-checkbox" htmlFor={fid('form-validate-blur')}>
        <input
          id={fid('form-validate-blur')}
          type="checkbox"
          checked={settings.validateOnBlur !== false}
          onChange={(e) => setSetting({ validateOnBlur: e.target.checked })}
        />
        <span className="text-sm">{t('form.validateBlur')}</span>
      </label>
      <label className="kwf-properties-checkbox" htmlFor={fid('form-validate-change')}>
        <input
          id={fid('form-validate-change')}
          type="checkbox"
          checked={settings.validateOnChange === true}
          onChange={(e) => setSetting({ validateOnChange: e.target.checked })}
        />
        <span className="text-sm">{t('form.validateChange')}</span>
      </label>
    </div>
  );
}

/**
 * A list edited as text — one item per line, or comma-separated — and read
 * into items when the box is left (or Enter is pressed in a one-line box).
 *
 * The items were re-derived on every keystroke, trimming and dropping
 * empties as they went: the space in "New York" vanished as it was typed,
 * and a new line could never be started.
 */
function ListText({
  id,
  items,
  separator,
  onCommit,
  className,
  placeholder,
  ariaLabel,
}: {
  id: string;
  items: string[];
  separator: '\n' | ',';
  onCommit: (items: string[]) => void;
  className?: string;
  placeholder?: string;
  /** For a box with no `<label>` of its own. */
  ariaLabel?: string;
}) {
  const text = items.join(separator === ',' ? ', ' : '\n');
  const [draft, setDraft] = React.useState(text);
  const [shown, setShown] = React.useState(text);
  if (text !== shown) {
    setShown(text);
    setDraft(text);
  }
  const commit = () =>
    onCommit(
      draft
        .split(separator)
        .map((item) => item.trim())
        .filter(Boolean)
    );
  return separator === ',' ? (
    <input
      id={id}
      type="text"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
      className={className}
      placeholder={placeholder}
      aria-label={ariaLabel}
    />
  ) : (
    <textarea
      id={id}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      className={className}
      placeholder={placeholder}
      aria-label={ariaLabel}
    />
  );
}

/**
 * A JSON value, edited as text and saved on blur when it parses.
 *
 * Controlled: an uncontrolled box kept whatever was typed while the value
 * changed under it (an undo, another field selected). The text follows the
 * value whenever the value changes; a draft that does not parse is marked
 * invalid and kept for correcting, not saved.
 */
function JsonTextarea({ id, value, onCommit }: { id: string; value: unknown; onCommit: (value: unknown) => void }) {
  const text = value === undefined ? '' : JSON.stringify(value, null, 2);
  const [draft, setDraft] = React.useState(text);
  const [shown, setShown] = React.useState(text);
  const [invalid, setInvalid] = React.useState(false);
  if (text !== shown) {
    setShown(text);
    setDraft(text);
    setInvalid(false);
  }
  return (
    <textarea
      id={id}
      value={draft}
      aria-invalid={invalid || undefined}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        try {
          onCommit(draft.trim() ? JSON.parse(draft) : undefined);
          setInvalid(false);
        } catch {
          setInvalid(true);
        }
      }}
      className="kwf-properties-input font-mono text-xs min-h-[96px]"
    />
  );
}

function OptionsEditor({
  options,
  onChange,
  optionsUrl,
  onOptionsUrlChange,
  optionsMapping,
  onOptionsMappingChange,
}: {
  options: FieldOption[];
  onChange: (options: FieldOption[]) => void;
  optionsUrl?: string;
  onOptionsUrlChange?: (url: string) => void;
  optionsMapping?: OptionsMapping;
  onOptionsMappingChange?: (mapping: OptionsMapping) => void;
}) {
  const fid = useFieldIds();
  const t = useT();
  const [useExternalUrl, setUseExternalUrl] = React.useState(!!optionsUrl);
  const [testStatus, setTestStatus] = React.useState<'idle' | 'loading' | 'success' | 'error'>('idle');

  const addOption = () => {
    const n = nextFree((i) => `option${i}`, options.map((o) => o.value), options.length + 1);
    onChange([...options, { value: `option${n}`, label: t('opt.new', { n }) }]);
  };

  const updateOption = (index: number, updates: Partial<FieldOption>) => {
    const newOptions = [...options];
    newOptions[index] = { ...newOptions[index], ...updates };
    onChange(newOptions);
  };

  const removeOption = (index: number) => {
    onChange(options.filter((_, i) => i !== index));
  };

  /** Options render in array order, so order is authorable, not incidental. */
  const moveOption = (index: number, direction: -1 | 1) => {
    const to = index + direction;
    if (to < 0 || to >= options.length) return;
    const next = [...options];
    [next[index], next[to]] = [next[to], next[index]];
    onChange(next);
  };

  const testUrl = async () => {
    if (!optionsUrl) return;
    setTestStatus('loading');
    try {
      const response = await fetch(optionsUrl);
      const data = await response.json();
      if (Array.isArray(data)) {
        setTestStatus('success');
      } else {
        setTestStatus('error');
      }
    } catch {
      setTestStatus('error');
    }
  };

  return (
    <div className="px-4 py-2 space-y-3">
      {/* Toggle between manual and URL */}
      <div className="flex items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => {
            setUseExternalUrl(false);
            onOptionsUrlChange?.('');
          }}
          aria-pressed={!useExternalUrl}
          className={cn(
            'px-2 py-1 rounded',
            !useExternalUrl
              ? 'bg-[var(--kwfb-accent-solid)] text-[var(--kwfb-on-accent)]'
              : 'bg-[var(--kwfb-bg-raised)] text-[var(--kwfb-text-secondary)]'
          )}
        >
          {t('opt.manual')}
        </button>
        <button
          type="button"
          onClick={() => setUseExternalUrl(true)}
          aria-pressed={useExternalUrl}
          className={cn(
            'px-2 py-1 rounded',
            useExternalUrl
              ? 'bg-[var(--kwfb-accent-solid)] text-[var(--kwfb-on-accent)]'
              : 'bg-[var(--kwfb-bg-raised)] text-[var(--kwfb-text-secondary)]'
          )}
        >
          {t('opt.fromUrl')}
        </button>
      </div>

      {useExternalUrl ? (
        <div className="space-y-2">
          <div className="kwf-properties-field">
            <label htmlFor={fid('external-data-url')} className="kwf-properties-label text-xs">{t('opt.url')}</label>
            <input
              id={fid('external-data-url')}
              type="text"
              value={optionsUrl || ''}
              onChange={(e) => onOptionsUrlChange?.(e.target.value)}
              className="kwf-properties-input text-xs"
              placeholder="https://api.example.com/options"
            />
          </div>
          <p className="text-[10px] text-[var(--kwfb-text-muted)]">
            {t('opt.urlHint')}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={testUrl}
              disabled={!optionsUrl || testStatus === 'loading'}
              className="px-2 py-1 text-xs bg-[var(--kwfb-bg-surface)] border border-[var(--kwfb-border)] rounded hover:border-[var(--kwfb-accent)] disabled:opacity-50"
            >
              {testStatus === 'loading' ? t('opt.testing') : t('opt.test')}
            </button>
            {testStatus === 'success' && (
              <span className="text-xs text-[var(--kwfb-success)]" role="status">{t('opt.valid')}</span>
            )}
            {testStatus === 'error' && (
              <span className="text-xs text-[var(--kwfb-error)]" role="status">{t('opt.invalid')}</span>
            )}
          </div>
          
          {/* Mapping fields */}
          <div className="grid grid-cols-2 gap-2 mt-2">
            <div>
              <label htmlFor={fid('value-field')} className="kwf-properties-label text-xs">{t('opt.valueField')}</label>
              <input
                id={fid('value-field')}
                type="text"
                value={optionsMapping?.valueField ?? 'value'}
                onChange={(e) => onOptionsMappingChange?.({ ...optionsMapping, valueField: e.target.value })}
                className="kwf-properties-input text-xs"
                placeholder="value"
              />
            </div>
            <div>
              <label htmlFor={fid('label-field')} className="kwf-properties-label text-xs">{t('opt.labelField')}</label>
              <input
                id={fid('label-field')}
                type="text"
                value={optionsMapping?.labelField ?? 'label'}
                onChange={(e) => onOptionsMappingChange?.({ ...optionsMapping, labelField: e.target.value })}
                className="kwf-properties-input text-xs"
                placeholder="label"
              />
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Header row so Label and Value columns are clear */}
          <div className="flex items-center gap-2 mb-1">
            <span className="flex-1 text-[10px] font-medium text-[var(--kwfb-text-muted)] uppercase tracking-wide">{t('opt.labelCol')}</span>
            <span className="flex-1 text-[10px] font-medium text-[var(--kwfb-text-muted)] uppercase tracking-wide">{t('opt.valueCol')}</span>
            <span className="w-[4.5rem]" aria-hidden />
          </div>
          {options.map((option, index) => {
            const normalized = {
              label: option?.label ?? String(option?.value ?? ''),
              value: option?.value !== undefined && option?.value !== null ? String(option.value) : '',
            };
            return (
              <div key={index} className="flex items-center gap-2 mb-1.5">
                <input
                  type="text"
                  value={normalized.label}
                  onChange={(e) => updateOption(index, { ...option, label: e.target.value })}
                  className="kwf-properties-input flex-1 min-w-0 text-xs"
                  placeholder={t('opt.labelPh')}
                  aria-label={t('opt.label', { n: index + 1 })}
                />
                <input
                  type="text"
                  value={normalized.value}
                  onChange={(e) => updateOption(index, { ...option, value: e.target.value })}
                  className="kwf-properties-input flex-1 min-w-0 text-xs"
                  placeholder={t('opt.valuePh')}
                  aria-label={t('opt.value', { n: index + 1 })}
                />
                <button
                  type="button"
                  onClick={() => moveOption(index, -1)}
                  disabled={index === 0}
                  className="kwf-option-btn"
                  aria-label={t('opt.up', { n: index + 1 })}
                  title={t('card.upTip')}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
                    <path d="M12 19V5M5 12l7-7 7 7" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => moveOption(index, 1)}
                  disabled={index === options.length - 1}
                  className="kwf-option-btn"
                  aria-label={t('opt.down', { n: index + 1 })}
                  title={t('card.downTip')}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
                    <path d="M12 5v14M19 12l-7 7-7-7" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => removeOption(index)}
                  className="kwf-option-btn kwf-option-btn--remove"
                  aria-label={t('opt.remove', { n: index + 1 })}
                  title={t('opt.removeTip')}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={addOption}
            className="w-full py-1.5 text-xs rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)] hover:text-[var(--kwfb-accent)] transition-colors"
          >
            {t('opt.add')}
          </button>
          <DuplicateNote what="options" values={options.map((o) => o.value)} />
        </>
      )}
    </div>
  );
}

// Helper functions





/**
 * The field's default value, edited with the control its type needs.
 *
 * This was a text box for every type, so defaults were saved as strings: a
 * checkbox set to "false" became the truthy string "false" (rendered ticked,
 * and passed `required` untouched) and a number set to 5 submitted "5". Each
 * kind now writes its real value type, and clearing an editor removes the key
 * rather than storing an empty string.
 */
function DefaultValueEditor({
  field,
  onUpdate,
}: {
  field: FieldDefinition;
  onUpdate: (updates: Partial<FieldDefinition>) => void;
}) {
  const kind = defaultValueKind(field.type);
  const t = useT();
  const id = useFieldIds()('default');
  if (!kind) return null;

  // Older drafts may still hold a string; read through the same coercion the
  // migration applies so the editor never shows a value it would not save.
  const current = normalizeDefaultValue(field.type, field.defaultValue);
  const set = (value: unknown) => {
    const next = normalizeDefaultValue(field.type, value);
    onUpdate({ defaultValue: next as FieldDefinition['defaultValue'] });
  };
  const options = (field.props?.options as FieldOption[] | undefined) ?? [];
  // Option values may be numbers; <select> works in strings, so map by index.
  const indexOfValue = (value: unknown) => options.findIndex((o) => Object.is(o.value, value));

  let control: React.ReactNode;
  switch (kind) {
    case 'boolean':
      return (
        <div className="kwf-properties-field">
          <label className="kwf-properties-checkbox" htmlFor={id}>
            <input
              id={id}
              type="checkbox"
              checked={current === true}
              onChange={(e) => set(e.target.checked)}
            />
            <span className="text-sm">{t('def.on')}</span>
          </label>
        </div>
      );

    case 'number':
      control = (
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={typeof current === 'number' ? current : ''}
          onChange={(e) => set(e.target.value)}
          className="kwf-properties-input"
          placeholder={t('def.none')}
        />
      );
      break;

    case 'option':
      control = (
        <select
          id={id}
          value={indexOfValue(current) === -1 ? '' : String(indexOfValue(current))}
          onChange={(e) => set(e.target.value === '' ? undefined : options[Number(e.target.value)]?.value)}
          className="kwf-properties-input"
        >
          <option value="">{t('def.none')}</option>
          {options.map((option, index) => (
            <option key={index} value={index}>
              {option.label}
            </option>
          ))}
        </select>
      );
      break;

    case 'options': {
      const selected = Array.isArray(current) ? current : [];
      return (
        <fieldset className="kwf-properties-field">
          <legend className="kwf-properties-label">{t('def.selected')}</legend>
          {options.length === 0 && (
            <p className="text-xs text-[var(--kwfb-text-muted)]">{t('def.addOptions')}</p>
          )}
          {options.map((option, index) => {
            const isOn = selected.some((v) => Object.is(v, option.value));
            return (
              <label key={index} className="kwf-properties-checkbox">
                <input
                  type="checkbox"
                  checked={isOn}
                  onChange={() =>
                    set(
                      isOn
                        ? selected.filter((v) => !Object.is(v, option.value))
                        : [...selected, option.value]
                    )
                  }
                />
                <span className="text-sm">{option.label}</span>
              </label>
            );
          })}
        </fieldset>
      );
    }

    case 'list':
      control = (
        <ListText
          id={id}
          items={Array.isArray(current) ? current.map(String) : []}
          separator=","
          onCommit={(items) => set(items)}
          className="kwf-properties-input"
          placeholder={t('def.commaPh')}
        />
      );
      break;

    case 'date':
    case 'time':
    case 'datetime':
      control = (
        <input
          id={id}
          type={kind === 'datetime' ? 'datetime-local' : kind}
          value={typeof current === 'string' ? current : ''}
          onChange={(e) => set(e.target.value)}
          className="kwf-properties-input"
        />
      );
      break;

    case 'color':
      control = (
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label={t('def.pickColour')}
            value={typeof current === 'string' && /^#[0-9a-f]{6}$/i.test(current) ? current : '#000000'}
            onChange={(e) => set(e.target.value)}
            className="kwf-properties-color-swatch"
          />
          <input
            id={id}
            type="text"
            value={typeof current === 'string' ? current : ''}
            onChange={(e) => set(e.target.value)}
            className="kwf-properties-input min-w-0 flex-1"
            placeholder="#000000"
            spellCheck={false}
          />
        </div>
      );
      break;

    default:
      control = (
        <input
          id={id}
          type="text"
          value={typeof current === 'string' ? current : ''}
          onChange={(e) => set(e.target.value)}
          className="kwf-properties-input"
          placeholder={t('def.none')}
        />
      );
  }

  return (
    <div className="kwf-properties-field">
      <label className="kwf-properties-label" htmlFor={id}>
        {t('def.label')}
      </label>
      {control}
    </div>
  );
}



// Icons
function MainIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
      <circle cx="12" cy="12" r="8" />
    </svg>
  );
}

function StyleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
      <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
    </svg>
  );
}

function ActionsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
    </svg>
  );
}

function RulesIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

function TranslateIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
      <path d="M4 5h8M8 3v2M6 5c0 4 3 7 6 8M10 5c0 4-3 7-6 8M13 21l4-9 4 9M14.5 18h5" />
    </svg>
  );
}

export default PropertiesPanel;

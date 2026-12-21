/**
 * Register all KraftWizard Forms components with the core registry.
 *
 * Each type is described once, as a `FieldTypeDescriptor`. That descriptor is
 * the single source of truth for the builder palette (category, icon), the
 * form store (default value, whether the type holds a value at all), the PDF
 * and CSV exporters (`formatValue`), and the table-driven test suites
 * (`a11yFixture`). Previously each of those re-derived the same knowledge from
 * its own `switch (field.type)`.
 *
 * Aliases are declared on the descriptor rather than by re-registering the
 * component under a second name — re-registering would require the component
 * to be typed for every string it is registered under.
 */
import { builtInTypeFacts, builtInValueTypes, componentRegistry, findOption, normalizeOptions, registerFieldType, t, tableRows, type FieldDefinition, type FieldTypeDescriptor } from '@kraftwizard/forms-core';
import { FIELD_TYPES } from './fieldTypes';
import { FORMATTERS } from './formatters';
import { PROPERTIES, supportsFor } from './properties';

// Import all field components
import { TextField } from './fields/TextField';
import { TextareaField } from './fields/TextareaField';
import { NumberField } from './fields/NumberField';
import { EmailField } from './fields/EmailField';
import { PasswordField } from './fields/PasswordField';
import { SearchField } from './fields/SearchField';
import { PhoneField } from './fields/PhoneField';
import { UrlField } from './fields/UrlField';
import { SelectField } from './fields/SelectField';
import { CheckboxField } from './fields/CheckboxField';
import { RadioGroupField } from './fields/RadioGroupField';
import { SwitchField } from './fields/SwitchField';
import { AutocompleteField } from './fields/AutocompleteField';
import { TagsField } from './fields/TagsField';
import { MultiSelectField } from './fields/MultiSelectField';
import { CheckboxGroupField } from './fields/CheckboxGroupField';
import { DatePickerField } from './fields/DatePickerField';
import { TimePickerField } from './fields/TimePickerField';
import { DateTimeField } from './fields/DateTimeField';
import { DateRangeField } from './fields/DateRangeField';
import { FileUploadField } from './fields/FileUploadField';
import { SliderField } from './fields/SliderField';
import { RangeField } from './fields/RangeField';
import { RatingField } from './fields/RatingField';
import { ColorField } from './fields/ColorField';
import { SignatureField } from './fields/SignatureField';
import { RichTextField } from './fields/RichTextField';
import { NumberFormatField } from './fields/NumberFormatField';
import { PatternFormatField } from './fields/PatternFormatField';
import { MatrixField, isMatrixEmpty } from './fields/MatrixField';
import { TableField } from './fields/TableField';
import { RepeaterField, blankRepeaterItem, repeaterTemplate } from './fields/RepeaterField';
import { QRCodeField } from './fields/QRCodeField';
import { ButtonField } from './fields/ButtonField';
import { ResetField } from './fields/ResetField';

// Import layout components
import { PanelField } from './layout/PanelField';
import { DividerField } from './layout/DividerField';
import { LabelField } from './layout/LabelField';
import { HeadingField } from './layout/HeadingField';
import { SpacerField } from './layout/SpacerField';
import { TabsField, TabField } from './layout/TabsField';
import { WizardField, WizardStepField } from './layout/WizardField';
import { ColumnGroupField } from './layout/ColumnGroupField';
import { ColumnField } from './layout/ColumnField';
import { CellField } from './layout/CellField';
import { HeaderCellField } from './layout/HeaderCellField';
import { CardField } from './layout/CardField';
import { ContainerField } from './layout/ContainerField';
import { ModalField } from './layout/ModalField';
import { SlotField } from './layout/SlotField';
import { EmbeddedFormField } from './layout/EmbeddedFormField';

// Import display components
import { AlertField } from './display/AlertField';
import { ImageField } from './display/ImageField';
import { StaticTextField } from './display/StaticTextField';
import { LinkField } from './display/LinkField';
import { ProgressField } from './display/ProgressField';
import { ProgressCircleField } from './display/ProgressCircleField';
import { TooltipField } from './display/TooltipField';
import { HTMLField } from './display/HTMLField';
import { BreadcrumbField } from './display/BreadcrumbField';
import { MenuField } from './display/MenuField';
import { PlaceholderField } from './display/PlaceholderField';

/** Render a value as a comma-joined list. */
const listFormatter = (value: unknown) =>
  Array.isArray(value) ? value.map(String).join(', ') : String(value ?? '');

/** Render a boolean as Yes/No, in the form's language — it was English in every one. */
const boolFormatter = (value: unknown, _field: FieldDefinition, locale?: string) => t(value ? 'ui.yes' : 'ui.no', undefined, locale);

/** Render chosen options by their labels: the raw values (`opt2`) were printed. */
const optionFormatter = (value: unknown, field: FieldDefinition) => {
  const options = normalizeOptions(field.props?.options);
  const label = (v: unknown) => findOption(options, v)?.label ?? String(v);
  if (Array.isArray(value)) return value.map(label).join(', ');
  return value === null || value === undefined || value === '' ? '' : label(value);
};

/**
 * A numeric limit from props, or `fallback`. A slider or range starts at its
 * own limits: both started at 0 whatever their `min`, so an untouched "Age"
 * slider with `min: 18` failed its own minimum and drew its thumb off the
 * track.
 */
const limit = (value: unknown, fallback: number) => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
};

/**
 * What each type adds to its entry in `./fieldTypes`: its component, and the
 * behaviour that needs this package's runtime. Descriptors are collected then
 * registered in one pass so the tables read as data.
 */
const BEHAVIOUR = {
  // ---------------------------------------------------------------- inputs
  text: { component: TextField },
  textarea: { component: TextareaField },
  number: { component: NumberField },
  email: { component: EmailField },
  password: { component: PasswordField },
  search: { component: SearchField },
  phone: { component: PhoneField },
  url: { component: UrlField },
  numberFormat: { component: NumberFormatField },
  patternFormat: { component: PatternFormatField },

  // ------------------------------------------------------------- selection
  select: { component: SelectField, formatValue: optionFormatter },
  checkbox: { component: CheckboxField, formatValue: boolFormatter },
  checkboxGroup: { component: CheckboxGroupField, defaultValue: () => [] as string[], formatValue: optionFormatter },
  radio: { component: RadioGroupField, formatValue: optionFormatter },
  switch: { component: SwitchField, formatValue: boolFormatter },
  autocomplete: { component: AutocompleteField, formatValue: optionFormatter },
  tags: { component: TagsField, defaultValue: () => [] as string[], formatValue: listFormatter },
  multiselect: { component: MultiSelectField, defaultValue: () => [] as string[], formatValue: optionFormatter },

  // ---------------------------------------------------------- date & time
  date: { component: DatePickerField },
  time: { component: TimePickerField },
  datetime: { component: DateTimeField },
  dateRange: { component: DateRangeField, defaultValue: () => ({ start: '', end: '' }) },

  // ------------------------------------------------------------ numeric &c
  slider: { component: SliderField, defaultValue: (props: Record<string, unknown> = {}) => limit(props.min, 0) },
  range: { component: RangeField, defaultValue: (props: Record<string, unknown> = {}) => ({ min: limit(props.min, 0), max: limit(props.max, 100) }), formatValue: (v) => { const r = v as { min?: number; max?: number } | null; return r ? `${r.min} – ${r.max}` : ''; } },
  rating: { component: RatingField },
  color: { component: ColorField },
  file: { component: FileUploadField, defaultValue: () => [] as unknown[], formatValue: (v) => (Array.isArray(v) ? `${v.length} file(s)` : '') },

  // -------------------------------------------------------------- advanced
  signature: { component: SignatureField, formatValue: (v) => (v ? 'Signed' : 'Not signed') },
  richtext: { component: RichTextField },
  matrix: { component: MatrixField, defaultValue: () => ({}), isEmpty: isMatrixEmpty },
  table: { component: TableField, defaultValue: (props: Record<string, unknown> = {}) => tableRows(props) },
  repeater: { component: RepeaterField, defaultValue: (props: Record<string, unknown> = {}, field?: FieldDefinition) => Array.from({ length: Math.max(0, Number(props.minItems) || 0) }, () => blankRepeaterItem(repeaterTemplate(field), componentRegistry)) },
  qrcode: { component: QRCodeField },

  // ---------------------------------------------------------------- static
  button: { component: ButtonField },
  reset: { component: ResetField },
  divider: { component: DividerField },
  label: { component: LabelField },
  heading: { component: HeadingField },
  spacer: { component: SpacerField },
  alert: { component: AlertField },
  image: { component: ImageField },
  staticText: { component: StaticTextField },
  html: { component: HTMLField },
  link: { component: LinkField },
  progress: { component: ProgressField },
  progressCircle: { component: ProgressCircleField },
  tooltip: { component: TooltipField },
  breadcrumb: { component: BreadcrumbField },
  menu: { component: MenuField },
  placeholder: { component: PlaceholderField },

  // ------------------------------------------------------------- structure
  panel: { component: PanelField },
  tabs: { component: TabsField },
  tab: { component: TabField },
  wizard: { component: WizardField },
  wizardStep: { component: WizardStepField },
  columnGroup: { component: ColumnGroupField },
  column: { component: ColumnField },
  cell: { component: CellField },
  headerCell: { component: HeaderCellField },
  card: { component: CardField },
  container: { component: ContainerField },
  modal: { component: ModalField },

  // -------------------------------------------------------------- templates
  slot: { component: SlotField },
  embeddedForm: { component: EmbeddedFormField },
} as Record<string, Pick<FieldTypeDescriptor, 'component'> & Partial<FieldTypeDescriptor>>;

/**
 * The tables, completed with what the designer and validation need:
 * editable properties, shared-setting support, implied rules and text
 * formatters (see `./properties`). Kept separate so the tables stay readable
 * lists of types.
 */
// Pure-annotated, like every top-level call in this package: an unused call
// a bundler cannot prove pure is kept, with everything it references — here
// all 64 components, so importing `cn` alone used to cost the whole package.
//
// What a type means for values — sensitive, holding rows or a section — comes
// from core (`builtInValueTypes`), which a server reads without these
// components, so the two can't disagree. Applied here, inside the pure call:
// spread into the table above, the property reads kept the whole table.
const descriptors: FieldTypeDescriptor[] = /* @__PURE__ */ FIELD_TYPES.map((data) => {
  const d = { ...data, ...BEHAVIOUR[data.type] };
  return {
    ...(Object.prototype.hasOwnProperty.call(builtInValueTypes, d.type) ? builtInValueTypes[d.type] : {}),
    ...d,
    properties: d.properties ?? PROPERTIES[d.type] ?? [],
    supports: d.supports ?? supportsFor(d.type, d.isInput !== false),
    // The rules each type implies come from core, which a server checks with.
    impliedRules: d.impliedRules ?? (Object.prototype.hasOwnProperty.call(builtInTypeFacts, d.type) ? builtInTypeFacts[d.type].impliedRules : undefined),
    itemFields: d.itemFields ?? (Object.prototype.hasOwnProperty.call(builtInTypeFacts, d.type) ? builtInTypeFacts[d.type].itemFields : undefined),
    formatValue: d.formatValue ?? (FORMATTERS[d.type] as FieldTypeDescriptor['formatValue']),
  };
});


/**
 * Register all built-in components.
 *
 * Idempotent. A type (or alias) registered by someone else — an app's own
 * `text` or `dropdown` — is kept unless `override` is set: the designer
 * registers the set when it loads, and that used to undo an app's types
 * across the whole page.
 */
export function registerAllComponents(options: { override?: boolean } = {}): void {
  const builtIn = new Set<unknown>(descriptors);
  for (const descriptor of descriptors) {
    const taken = [descriptor.type, ...(descriptor.aliases ?? [])].some((key) => {
      const owner = componentRegistry.get(key);
      return owner !== undefined && !builtIn.has(owner);
    });
    if (taken && !options.override) {
      // Register under the free names only, so the type's own aliases still work.
      const free = (descriptor.aliases ?? []).filter((alias) => {
        const owner = componentRegistry.get(alias);
        return owner === undefined || builtIn.has(owner);
      });
      const ownName = componentRegistry.get(descriptor.type);
      if (ownName === undefined || builtIn.has(ownName)) registerFieldType({ ...descriptor, aliases: free });
      continue;
    }
    registerFieldType(descriptor);
  }
}

/**
 * Every built-in descriptor, for tooling that needs the table without
 * registering. Read-only: it was the very array that gets registered, so a
 * tool that edited an entry (a default, a label) changed every form on the
 * page.
 */
export const builtInDescriptors: readonly Readonly<FieldTypeDescriptor>[] = /* @__PURE__ */ Object.freeze(
  /* @__PURE__ */ descriptors.map((d) => Object.freeze({ ...d }))
);

/** Every registered type string, aliases included. */
export const builtInFieldTypes = /* @__PURE__ */ descriptors.flatMap((d) => [d.type, ...(d.aliases ?? [])]);

/**
 * Type string to component, aliases included.
 *
 * Derived from the descriptor table rather than hand-maintained, so it can no
 * longer drift from what is actually registered.
 */
export const componentMap = /* @__PURE__ */ Object.freeze(
  /* @__PURE__ */ Object.fromEntries(
    /* @__PURE__ */ descriptors.flatMap((d) =>
      [d.type, ...(d.aliases ?? [])].map((type) => [type, d.component] as const)
    )
  )
);

export default registerAllComponents;

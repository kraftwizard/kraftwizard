import type { ComputedContext } from '../engine/computedEngine';
/**
 * KraftWizard JSON Schema Types
 * Clean, type-safe schema definitions for form configuration
 */

/**
 * Root form schema definition
 */
export interface FormSchema {
  /**
   * The JSON Schema an editor checks a form file against, such as
   * `./node_modules/@kraftwizard/forms-core/schema.json`. Ignored at runtime.
   */
  $schema?: string;
  /** Unique form identifier */
  id: string;
  /** Schema version for compatibility */
  version: string;
  /**
   * The version of this library's schema contract the schema follows. Set by
   * `migrateSchema`; a schema without one is migrated from the start.
   */
  formatVersion?: number;
  /** Human-readable form title */
  title?: string;
  /** Human-readable form name (alias for title) */
  name?: string;
  /** Form description */
  description?: string;
  /** A controlled document's details, shown above and below the form. */
  document?: FormDocument;
  /** Array of field definitions */
  fields: FieldDefinition[];
  /** Form-level settings */
  settings?: FormSettings;
}

/**
 * Field definition - represents any form field or layout component
 *
 * @typeParam T - the field's value type
 * @typeParam TType - the field's literal type string. When a literal is
 * supplied (e.g. `'matrix'`), `props` narrows to that type's entry in
 * {@link FieldPropsMap}. Left as the default `string`, `props` stays the
 * permissive {@link BaseFieldProps}, which is what generic schema-walking
 * code sees.
 */
export interface FieldDefinition<T = unknown, TType extends string = string> {
  /** Unique field identifier. Opaque; used for selection and drag-and-drop. */
  id: string;
  /**
   * Data key for this field's value in the submitted payload.
   *
   * Falls back to `id` when absent — but `id` is generated (`text-1738...`),
   * so a form without names submits unusable keys. The builder derives this
   * from the label.
   */
  name?: string;
  /** Field type (maps to the field type registry) */
  type: TType;
  /** Display label */
  label?: string;
  /** Component-specific props */
  props?: FieldPropsFor<TType>;
  /** Default value */
  defaultValue?: T;
  /** Validation rules */
  validation?: ValidationRule[];
  /** Conditional visibility/behavior rules */
  conditions?: ConditionalRule[];
  /** Value derived from an expression over other fields */
  computed?: ComputedSpec;
  /** Field ids/names this field's computed value or conditions depend on */
  dependencies?: string[];
  /** Side effects to run on field lifecycle events */
  actions?: FieldActionsSpec;
  /** Child fields (for layout components) */
  children?: FieldDefinition[];
  /**
   * Personal or secret data (SAFE-18): never kept in an unfinished response
   * (`onPartial`). Password and signature fields are sensitive by their type.
   */
  sensitive?: boolean;
  /**
   * The field's text in other languages, by locale tag (`es`, `es-MX`): the
   * form reads the entry for its locale, by its exact tag, else its
   * language. What an entry doesn't give stays as written.
   */
  translations?: Record<string, FieldTranslation>;
  /** CSS class name */
  className?: string;
  /** Inline styles */
  style?: React.CSSProperties;
}

/**
 * Resolves a field type to its props shape: known types get their
 * {@link FieldPropsMap} entry merged over {@link BaseFieldProps}; anything
 * else (custom types) gets the base plus the open index signature.
 */
export type FieldPropsFor<TType extends string> = TType extends KnownFieldType
  ? BaseFieldProps & FieldPropsMap[TType]
  : BaseFieldProps;

/**
 * Authoring helper that narrows `props` to the field's type.
 *
 * `FieldDefinition['type']` keeps an open `string` member so custom types stay
 * possible, and the cost of that escape hatch is that TypeScript will not
 * reject a bad `props` inside a bare array literal:
 *
 * ```ts
 * const fields: FieldDefinition[] = [
 *   { id: 'a', type: 'textarea', props: { rowz: 4 } },  // no error — `string` branch
 * ];
 * ```
 *
 * Wrapping the literal restores the narrowing:
 *
 * ```ts
 * const fields = [
 *   defineField({ id: 'a', name: 'bio', type: 'textarea', props: { rows: 4 } }),
 *   defineField({ id: 'b', name: 'plan', type: 'select', props: { rowz: 4 } }),
 *   //                                                           ^ error
 * ];
 * ```
 *
 * Purely a type-level identity function — it emits nothing at runtime beyond
 * returning its argument.
 */
export function defineField<TType extends KnownFieldType, T = unknown>(
  field: FieldDefinition<T, TType>
): FieldDefinition<T, TType> {
  return field;
}

/**
 * Declaration of a computed field value.
 *
 * The expression is evaluated by an allowlisted AST interpreter, never by
 * `eval` or the `Function` constructor, so forms remain usable under a strict
 * Content-Security-Policy.
 */
export interface ComputedSpec {
  /**
   * Expression over `values`, e.g. `sum(items) * 1.2`. A schema built in code
   * may pass a function instead; give it `dependencies`, as they cannot be
   * read from a function.
   */
  expression: string | ((context: ComputedContext) => unknown);
  /** Explicit dependencies; inferred from the expression when omitted */
  dependencies?: string[];
  /**
   * Fields the result can't be worked out without: while any is blank the
   * field is blank too, not the 0 that arithmetic on nothing gives, and a
   * result that is no finite number (`95 / 0`) is blank as well. A list's
   * column reads `readings.add`, blank while no row has a value in it.
   */
  blankWhen?: string[];
  /**
   * What the field holds when evaluation fails — an unknown name, a budget
   * exceeded. `'default'` (the default): `defaultValue`, or `null`. `'null'`:
   * `null`. `'throw'`: the error is logged and the field keeps the value it
   * had. Either way a stale result is not passed off as a current one.
   */
  onError?: 'default' | 'null' | 'throw';
  /** Value used when evaluation fails and `onError` is `'default'` */
  defaultValue?: unknown;
}

/** Side effects bound to a field's lifecycle events. */
export interface FieldActionsSpec {
  onChange?: FieldActionSpec[];
  onBlur?: FieldActionSpec[];
  onFocus?: FieldActionSpec[];
  onClick?: FieldActionSpec[];
}

/** A single side effect. */
export interface FieldActionSpec {
  /** Registered action name, e.g. `clearField`, `callApi` */
  type: string;
  /** Action-specific parameters */
  params?: Record<string, unknown>;
  /** Debounce in milliseconds */
  debounce?: number;
}

/**
 * Built-in field types
 */
export type FieldType =
  // Input fields
  | 'text'
  | 'textarea'
  | 'email'
  | 'password'
  | 'number'
  | 'phone'
  | 'url'
  | 'search'
  // Selection fields
  | 'select'
  | 'multiselect'
  | 'radio'
  | 'checkbox'
  | 'checkboxGroup'
  | 'switch'
  | 'autocomplete'
  // Date/Time fields
  | 'date'
  | 'datetime'
  | 'time'
  | 'calendar'
  // Advanced fields
  | 'file'
  | 'rating'
  | 'slider'
  | 'matrix'
  | 'tags'
  | 'richtext'
  | 'html'
  | 'image'
  // Layout components
  | 'panel'
  | 'tabs'
  | 'wizard'
  | 'wizardStep'
  | 'divider'
  | 'spacer'
  // Display components
  | 'label'
  | 'heading'
  | 'staticText'
  | 'alert'
  | 'tooltip'
  | 'breadcrumb'
  // Action components
  | 'button'
  // Custom
  | 'custom';

/**
 * Props common to every field type.
 *
 * Type-specific props do not live here — they live in {@link FieldPropsMap},
 * keyed by field type. Anything declared here must genuinely make sense for
 * *all* types, otherwise two types end up fighting over one key (as `rows`
 * and `variant` previously did).
 */
export interface BaseFieldProps {
  /** Display label */
  label?: string;
  /** Extra CSS classes applied to the field wrapper */
  className?: string;
  /** Explicit row index; fields sharing a row render side by side */
  row?: number;
  /** Width in a 12-column grid */
  columnSpan?: number;
  /** Placeholder text */
  placeholder?: string;
  /** Helper text displayed below field */
  helperText?: string;
  /** Whether field is required */
  required?: boolean;
  /** Whether field is disabled */
  disabled?: boolean;
  /** Whether field is read-only */
  readOnly?: boolean;
  /** Tab index for keyboard navigation */
  tabIndex?: number;
  /** Autocomplete attribute */
  autoComplete?: string;
  /** Autofocus on mount */
  autoFocus?: boolean;
  /** Minimum value (for number/date) */
  min?: number | string;
  /** Maximum value (for number/date) */
  max?: number | string;
  /** Step value (for number) */
  step?: number;
  /** Written after a number: `mm`, `°C`. Not part of the value. */
  unit?: string;
  /** Decimals a number shows with; what is stored isn't rounded. */
  decimals?: number;
  /** Show a computed value as a result to read, not an input to fill in. */
  displayOnly?: boolean;
  /** Minimum length (for text) */
  minLength?: number;
  /** Maximum length (for text) */
  maxLength?: number;
  /** Regex pattern (for text) */
  pattern?: string;
  /** Options for select/radio/checkbox group. A bare string is an option whose value and label are that string. */
  options?: Array<FieldOption | string>;
  /** Allow multiple selection */
  multiple?: boolean;
  /** Allow clearing value */
  clearable?: boolean;
  /** Searchable select */
  searchable?: boolean;
  /** Custom icon */
  icon?: string;
  /**
   * Text colour for the field, as any CSS colour.
   *
   * Applied by the renderer as an override of the `--kwf-text` theme token on
   * the field's wrapper, so the label, the control and any nested field follow
   * it. Types that give `color` a narrower meaning — `progress`, for instance,
   * where it names the bar colour — redeclare it in {@link FieldPropsMap}.
   */
  color?: string;
  /** Background colour for the field, overriding `--kwf-background`. */
  backgroundColor?: string;
  // NOTE: `size` deliberately does NOT live here. It means a named scale for
  // buttons, a pixel diameter for QR codes and progress rings, and an extended
  // scale including 'xl'/'full' for modals. Declaring it once forced those into
  // an intersection that silently dropped valid values. Each type declares its
  // own in FieldPropsMap.
  /** Component width */
  width?: string | number;
  // `level` is likewise per-type: a 1-6 heading rank, but an 'L'|'M'|'Q'|'H'
  // error-correction level for QR codes.
  /** Alert type */
  alertType?: 'info' | 'success' | 'warning' | 'error';
  /** Static content/HTML */
  content?: string;
  /** Image source */
  src?: string;
  /** Image alt text */
  alt?: string;
  /** File accept types */
  accept?: string;
  /** Max file size: bytes, or text such as `"5 MB"` */
  maxSize?: number | string;
  /** Allow custom props */
  [key: string]: unknown;
}

/**
 * @deprecated Use {@link BaseFieldProps} for the shared props, or
 * {@link FieldPropsFor} to get a specific type's full props.
 */
export type FieldProps = BaseFieldProps;

/**
 * Per-field-type props.
 *
 * This interface is open for declaration merging, which is how consumers add
 * type-safe props for their own components:
 *
 * ```ts
 * declare module '@kraftwizard/forms-core' {
 *   interface FieldPropsMap {
 *     'my-rating': { max: number; icon: 'star' | 'heart' };
 *   }
 * }
 * ```
 *
 * Only types whose props differ from {@link BaseFieldProps} need an entry.
 */
export interface FieldPropsMap {
  textarea: TextareaProps;
  matrix: MatrixProps;
  table: TableProps;
  button: ButtonProps;
  reset: ButtonProps;
  progress: ProgressProps;
  progressCircle: ProgressCircleProps;
  divider: DividerProps;
  staticText: StaticTextProps;
  html: HTMLProps;
  heading: HeadingProps;
  alert: AlertProps;
  cell: CellProps;
  slot: SlotProps;
  modal: ModalProps;
  modalLayout: ModalProps;
  qrcode: QRCodeProps;
  checkboxGroup: CheckboxGroupProps;
  color: ColorProps;
  signature: SignatureProps;
  range: RangeProps;
  numberFormat: NumberFormatProps;
  patternFormat: PatternFormatProps;
  image: ImageProps;
  phone: PhoneProps;
  url: UrlProps;
  slider: SliderProps;
  card: CardProps;
  label: LabelProps;
  panel: PanelProps;
  tags: TagsProps;
  breadcrumb: BreadcrumbProps;
  placeholder: PlaceholderProps;
  embeddedForm: EmbeddedFormProps;
  headerCell: HeaderCellProps;
  container: ContainerProps;
  menu: MenuProps;
  richtext: RichTextProps;
  multiselect: MultiSelectProps;
  repeater: RepeaterProps;
  dateRange: DateRangeProps;
  // Key must match the registered type string exactly — `datetime`, not
  // `dateTime`. A mismatch silently falls back to BaseFieldProps.
  datetime: DateTimeProps;
  wizard: WizardProps;
  wizardStep: WizardStepProps;
}

export interface ImageProps {
  src?: string;
  alt?: string;
  width?: string | number;
  height?: string | number;
  objectFit?: 'contain' | 'cover' | 'fill' | 'none' | 'scale-down';
  caption?: string;
}

export interface PhoneProps {
  /** Dialing prefix rendered ahead of the input, e.g. `+1` */
  countryCode?: string;
}

export interface UrlProps {
  /** Scheme rendered ahead of the input, e.g. `https://` */
  protocol?: string;
}

export interface SliderProps {
  min?: number;
  max?: number;
  step?: number;
  /** Render the current value beside the label */
  showValue?: boolean;
  /** Format the displayed value */
  unit?: string;
}

/** For a container with a title: the level of the heading it draws, 2–6 (3 by default; 4 for a wizard step). */
export interface HeadingLevelProps {
  headingLevel?: 2 | 3 | 4 | 5 | 6;
}

export interface CardProps extends HeadingLevelProps {
  /** Secondary text below the card title */
  description?: string;
  bordered?: boolean;
  padded?: boolean;
  shadow?: boolean;
}

export interface LabelProps {
  /** Id of the control this label describes */
  htmlFor?: string;
}

export interface PanelProps extends HeadingLevelProps {
  /** Start expanded */
  defaultOpen?: boolean;
  collapsible?: boolean;
}

export interface TagsProps {
  /** Maximum number of tags */
  maxTags?: number;
  /** Characters that commit the current entry */
  delimiters?: string[];
  allowDuplicates?: boolean;
}

export interface BreadcrumbProps {
  items?: Array<{ label: string; href?: string; icon?: string }>;
  separator?: string;
  /** Collapse the middle of the trail beyond this many items */
  maxItems?: number;
  showHome?: boolean;
  homeIcon?: string;
  homeHref?: string;
}

export interface PlaceholderProps {
  /** Skeleton shape. Distinct from the field's own `type`. */
  type?: 'graph' | 'image' | 'text' | 'card' | 'avatar' | 'table';
  width?: string | number;
  height?: string | number;
  animated?: boolean;
  /** Line count for the `text` shape */
  lines?: number;
  /** Row count for the `table` shape */
  rows?: number;
  /** Column count for the `table` shape */
  cols?: number;
}

export interface EmbeddedFormProps {
  /** URL the child schema is fetched from */
  formUrl?: string;
  /** Inline child schema, used in preference to `formUrl` */
  formSchema?: FormSchema;
  showBorder?: boolean;
  /** @deprecated Has no effect: an embedded form always takes the host form's theme. */
  inheritTheme?: boolean;
}

export interface HeaderCellProps {
  sortable?: boolean;
  sortDirection?: 'asc' | 'desc' | null;
  align?: 'left' | 'center' | 'right';
  rowSpan?: number;
  colSpan?: number;
}

export interface ContainerProps {
  layout?: 'row' | 'column';
  gap?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  /** Padding step on the spacing scale */
  padding?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8;
  /** Margin step on the spacing scale */
  margin?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8;
  background?: string;
  border?: boolean;
  borderRadius?: boolean;
}

export interface MenuItemSpec {
  label: string;
  value?: string;
  href?: string;
  icon?: string;
  disabled?: boolean;
  /** Render a separator instead of an item */
  divider?: boolean;
  children?: MenuItemSpec[];
}

export interface MenuProps {
  items?: MenuItemSpec[];
  /** Text on the button that opens the menu */
  triggerLabel?: string;
  icon?: string;
  placement?: 'bottom' | 'top' | 'left' | 'right';
}

export type RichTextToolbarButton =
  | 'bold' | 'italic' | 'underline' | 'strike'
  | 'heading' | 'list' | 'orderedList'
  | 'link' | 'image' | 'code' | 'quote' | 'divider'
  | 'undo' | 'redo';

export interface RichTextProps {
  /** Toolbar buttons to show, in order */
  toolbar?: RichTextToolbarButton[];
  minHeight?: number;
  maxHeight?: number;
}

export interface MultiSelectProps {
  searchable?: boolean;
  clearable?: boolean;
  showSelectAll?: boolean;
  maxSelections?: number;
  chipVariant?: 'default' | 'outline' | 'filled';
}

export interface RepeaterProps {
  /**
   * Field definitions repeated for each item. The template is usually the
   * repeater's `children`, which the designer writes; a repeater with no
   * children takes these instead, and `migrateSchema` moves them there.
   */
  fields?: FieldDefinition[];
  minItems?: number;
  maxItems?: number;
  addLabel?: string;
  removeLabel?: string;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  /** Template for each item's heading, e.g. `Item {n}` */
  itemLabel?: string;
}

/** Inclusive date range, as ISO `YYYY-MM-DD` strings. */
export interface DateRangeValue {
  start: string;
  end: string;
}

export interface DateRangeProps {
  /**
   * Shortcut ranges, expressed as a span in days ending today. Declarative so
   * a JSON schema can define them — a `getValue()` callback could not be
   * serialised.
   */
  presets?: Array<{ label: string; days: number }>;
  minDate?: string;
  maxDate?: string;
}

export interface DateTimeProps {
  minDate?: string;
  maxDate?: string;
  minTime?: string;
  maxTime?: string;
  dateFormat?: string;
  timeFormat?: '12h' | '24h';
  showSeconds?: boolean;
}

export interface WizardProps extends HeadingLevelProps {
  /** Render the numbered step indicator and step labels */
  showProgress?: boolean;
  /** Allow jumping forward to a step that has not been reached */
  allowSkip?: boolean;
  nextLabel?: string;
  prevLabel?: string;
  finishLabel?: string;
  /**
   * Validate the current step before advancing. On by default — letting a user
   * reach step 4 and only then learn that step 1 was invalid is the most
   * common complaint about multi-step forms.
   *
   * Set `false` for a wizard used as progressive disclosure over optional
   * fields, where blocking would be wrong.
   */
  validateOnStep?: boolean;
}

export interface WizardStepProps extends HeadingLevelProps {
  /** Supporting text below the step title */
  description?: string;
}

/** Field types with a declared props shape. */
export type KnownFieldType = keyof FieldPropsMap & string;

export interface TextareaProps {
  /** Visible row count */
  rows?: number;
  /** Resize behaviour */
  resize?: 'none' | 'vertical' | 'horizontal' | 'both';
}

/**
 * A matrix row or column with a key of its own: the answer is stored under
 * `value`, so `label` can be reworded without losing what was answered.
 */
export interface MatrixItem {
  value: string;
  label: string;
}

export interface MatrixProps {
  /**
   * Rows: labels, or `{ value, label }` to keep answers when a label is
   * reworded (a bare label is its own key).
   */
  rows?: Array<string | MatrixItem>;
  /** Columns, likewise. */
  columns?: Array<string | MatrixItem>;
  /** Control rendered in each cell */
  inputType?: 'radio' | 'checkbox' | 'text' | 'number' | 'select';
  /** Options when `inputType` is `'select'` */
  selectOptions?: Array<{ value: string; label: string }>;
}

export interface TableColumnSpec {
  id: string;
  header: string;
  type?: 'text' | 'number' | 'select' | 'checkbox' | 'date';
  width?: string;
  options?: Array<{ value: string; label: string }>;
  /**
   * Who fills the column: the person (`entry`, the default), the form
   * (`readOnly`, from `fixedRows`), or the row (`computed`, from `expression`).
   */
  kind?: 'entry' | 'readOnly' | 'computed';
  /** A computed column: over the row's cells, by column id, and the form's fields. */
  expression?: string;
  /** A person must fill this cell in. */
  required?: boolean;
  /** Written after the value: `mm`, `°C`. */
  unit?: string;
  /** Decimals a number shows with; what is stored isn't rounded. */
  decimals?: number;
  /**
   * What the footer shows for the column. Blanks count for nothing; `count`
   * is the cells filled, in a column of any type, unticked boxes not among them.
   */
  total?: 'sum' | 'avg' | 'min' | 'max' | 'count';
}

/** A header above the columns, across `span` of them. */
export interface TableColumnGroup {
  header: string;
  span?: number;
  /** Rows of the header it runs down: it replaces the column header below it. */
  rowSpan?: number;
}

export interface TableProps {
  /** Column definitions */
  columns?: TableColumnSpec[];
  /** Minimum/maximum row counts */
  minRows?: number;
  maxRows?: number;
  allowAdd?: boolean;
  allowDelete?: boolean;
  allowReorder?: boolean;
  /**
   * The table's rows, as presets by column id. Their number is fixed, and
   * `readOnly` columns can't change, in the browser or in a request.
   */
  fixedRows?: Array<Record<string, unknown>>;
  /** Headers above the columns: one row of them, or a list of rows, top first. */
  columnGroups?: TableColumnGroup[] | TableColumnGroup[][];
  /** The footer's label, where a column has a `total`. */
  totalLabel?: string;
}

export interface ButtonProps {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  buttonType?: 'button' | 'submit' | 'reset';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

export interface ProgressProps {
  /** `line` draws a bar, `circle` draws a ring */
  variant?: 'line' | 'circle';
  showValue?: boolean;
  /** Value corresponding to 100% */
  max?: number;
  /** Bar thickness */
  size?: 'sm' | 'md' | 'lg';
  /**
   * Indicator colour. The named values map to theme tokens; any other CSS
   * colour is used as-is. Narrower than {@link BaseFieldProps.color}, which
   * sets the field's text colour.
   */
  // The `& Record<never, never>` keeps autocomplete for the named values while
  // still accepting any CSS colour. A bare `| string` would collapse the union
  // and lose the suggestions; the more common `& {}` spelling is banned by the
  // lint config.
  color?: 'blue' | 'green' | 'yellow' | 'red' | 'purple' | (string & Record<never, never>);
}

export interface DividerProps {
  orientation?: 'horizontal' | 'vertical';
  /** Line style. Named `style` in the designer; not the React `style` prop. */
  style?: 'solid' | 'dashed' | 'dotted';
  /** Line thickness in pixels */
  thickness?: number;
  /** Line colour, defaulting to the `--kwf-border` token */
  color?: string;
}

export interface StaticTextProps {
  content?: string;
  /** Render `content` as HTML. Requires a sanitizer on the provider. */
  html?: boolean;
  bold?: boolean;
}

export interface ProgressCircleProps {
  /** Diameter in pixels */
  size?: number;
  showValue?: boolean;
  max?: number;
  strokeWidth?: number;
  /** How the centre label reads */
  valueFormat?: 'percentage' | 'value' | 'fraction';
  /** Progress stroke colour */
  color?: string;
  /** Track (unfilled) stroke colour */
  trackColor?: string;
  animated?: boolean;
}

export interface HTMLProps {
  /**
   * Raw HTML. Rendered as escaped text unless a sanitizer is supplied to
   * `KraftFormProvider` — secure by default.
   */
  content?: string;
}

export interface HeadingProps {
  level?: 1 | 2 | 3 | 4 | 5 | 6;
}

export interface AlertProps {
  alertType?: 'info' | 'success' | 'warning' | 'error';
  dismissible?: boolean;
  content?: string;
}

export interface CellProps {
  colSpan?: number;
  rowSpan?: number;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'middle' | 'bottom';
}

export interface SlotProps {
  /** Slot identifier used for template composition */
  name?: string;
  /** Text shown when the slot has no child fields */
  fallbackText?: string;
}

export interface ModalProps {
  /** Dialog heading */
  title?: string;
  /** Supporting text below the heading */
  description?: string;
  /**
   * Label for the button that opens the dialog. A schema has no way to drive
   * an imperative `isOpen`, so without a trigger (or `defaultOpen`) the modal
   * would never be reachable.
   */
  triggerLabel?: string;
  /** Render the dialog open on mount */
  defaultOpen?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  showCloseButton?: boolean;
  closeOnOverlayClick?: boolean;
  closeOnEscape?: boolean;
}

export interface QRCodeProps {
  /** Edge length in pixels */
  size?: number;
  /** Error-correction level */
  level?: 'L' | 'M' | 'Q' | 'H';
  /** Show a download button */
  downloadable?: boolean;
}

export interface CheckboxGroupProps {
  layout?: 'vertical' | 'horizontal' | 'grid';
  /** Column count when `layout` is `'grid'` */
  columns?: number;
  /** Render a select-all / deselect-all control */
  showSelectAll?: boolean;
}

export interface ColorProps {
  /** Show the editable hex/rgb/hsl text input */
  showInput?: boolean;
  /** Swatches offered in the dropdown */
  presetColors?: string[];
  /** Notation the value is emitted in */
  format?: 'hex' | 'rgb' | 'hsl';
}

export interface SignatureProps {
  canvasWidth?: number;
  canvasHeight?: number;
  penColor?: string;
  penWidth?: number;
  backgroundColor?: string;
  /**
   * Offer a typed-name alternative. A canvas cannot be operated by keyboard,
   * so this is what makes the field usable without a pointer.
   */
  allowTypedSignature?: boolean;
}

/** Dual-handle range value. */
export interface RangeValue {
  min: number;
  max: number;
}

export interface RangeProps {
  min?: number;
  max?: number;
  step?: number;
  /** Show the numeric bounds beneath the track */
  showLabels?: boolean;
  /** Show editable number inputs alongside the track */
  showInputs?: boolean;
}

export interface NumberFormatProps {
  format?: 'decimal' | 'integer' | 'currency' | 'percentage' | 'custom';
  currency?: string;
  currencyDisplay?: 'symbol' | 'code' | 'name';
  locale?: string;
  decimalPlaces?: number;
  prefix?: string;
  suffix?: string;
  thousandSeparator?: boolean;
}

export interface PatternFormatProps {
  /** Mask pattern, e.g. `(###) ###-####`. `#` marks an input position. */
  format?: string;
  /** Character shown for unfilled positions */
  mask?: string;
  /** Show the full mask before any input */
  allowEmptyFormatting?: boolean;
  /** Placeholder character within the mask. Defaults to `#`. */
  patternChar?: string;
  /**
   * What a position takes: `'digits'` (the default, with the numeric keyboard
   * on phones) or `'alphanumeric'` for codes with letters, such as postcodes.
   */
  accept?: 'digits' | 'alphanumeric';
}

/**
 * Option for select/radio/checkbox group
 */
export interface FieldOption {
  /** Option value */
  value: string | number | boolean;
  /** Display label */
  label: string;
  /** Whether option is disabled */
  disabled?: boolean;
  /** Group name (for grouped options) */
  group?: string;
  /** Supporting text rendered beneath the option label */
  description?: string;
}

/**
 * Validation rule
 */
export interface ValidationRule {
  /** Validation type */
  type: ValidationType | string;
  /** Error message */
  message?: string;
  /**
   * Validation value (e.g., minLength: 5). For `pattern`, a regular
   * expression the whole value must match, as with HTML's `pattern`. For
   * `minLength` / `maxLength` on a list (a multi-select, a checkbox group),
   * the number of items.
   */
  value?: unknown;
  /** For `pattern`: regular-expression flags, any of `i`, `m`, `s`, `u`. */
  flags?: string;
  /** Custom validation function name (registered in validators) */
  validator?: string;
}

/**
 * Built-in validation types
 */
export type ValidationType =
  | 'required'
  | 'minLength'
  | 'maxLength'
  | 'min'
  | 'max'
  | 'pattern'
  | 'email'
  | 'url'
  | 'phone'
  | 'minDate'
  | 'maxDate'
  | 'custom';

/**
 * Conditional logic rule
 */
export interface ConditionalRule {
  /** Condition to evaluate */
  when: ConditionalWhen;
  /** Action to perform when condition is true */
  then: ConditionalAction;
  /** Optional else action */
  else?: ConditionalAction;
}

/**
 * Condition definition
 */
export interface ConditionalWhen {
  /** Field ID to check */
  field: string;
  /** Comparison operator */
  operator: ConditionalOperator;
  /** Value to compare against; not needed by `isEmpty` and `isNotEmpty`. */
  value?: unknown;
  /** Logical operator for combining with other conditions */
  and?: ConditionalWhen[];
  /** Logical OR operator */
  or?: ConditionalWhen[];
}

/**
 * Conditional operators
 */
export type ConditionalOperator =
  | 'equals'
  | 'notEquals'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'isEmpty'
  | 'isNotEmpty'
  | 'matches' // regex
  /** @deprecated Long-form alias for `gt`. */
  | 'greaterThan'
  /** @deprecated Long-form alias for `lt`. */
  | 'lessThan'
  /** @deprecated Long-form alias for `gte`. */
  | 'greaterThanOrEquals'
  /** @deprecated Long-form alias for `lte`. */
  | 'lessThanOrEquals';

/**
 * Action to perform when condition matches
 */
export interface ConditionalAction {
  /** Action type */
  action: 'show' | 'hide' | 'enable' | 'disable' | 'setValue' | 'setProps';
  /**
   * The field this branch acts on, by id or name; the field the rule is on
   * when omitted. `migrateSchema` moves the branch onto that field.
   */
  target?: string;
  /** Value to set (for setValue action) */
  value?: unknown;
  /** Props to set (for setProps action) */
  props?: Partial<FieldProps>;
}

/**
 * Form-level settings
 */
/**
 * A field's text in one language: any of its text props by name (`label`,
 * `placeholder`, `helperText`, a wizard's `nextLabel`), its options' labels
 * by value, and its rules' own messages by the rule's type, or by a custom
 * rule's validator.
 */
export interface FieldTranslation {
  label?: string;
  placeholder?: string;
  helperText?: string;
  tooltip?: string;
  /** Any other text prop of the field's type, by its name. */
  [prop: string]: string | Record<string, string> | undefined;
  /** Option labels by option value: `{ "1": "Pequeño" }` for `{ value: 1 }`. */
  options?: Record<string, string>;
  /** Rule messages by rule type (`required`) or a custom rule's validator. */
  messages?: Record<string, string>;
}

/** The form's own text in one language. */
export interface FormTranslation {
  title?: string;
  description?: string;
  /** The document's header and footer. */
  header?: string;
  footer?: string;
}

/**
 * A form that is a controlled document: its number, revision and issue, and a
 * line above and below it. All optional, and none shown without a value.
 */
export interface FormDocument {
  number?: string;
  revision?: string;
  issued?: string;
  header?: string;
  footer?: string;
}

export interface FormSettings {
  /**
   * Theme for this form: either the name of a registered theme, or a map of
   * `--kwf-*` token overrides (without the prefix) as the designer's theme
   * editor emits. In a map, `base` names the theme the overrides adjust
   * (`{ base: 'dark', primary: '#7c3aed' }`). Values that would close the
   * declaration or load a resource (`url(…)`) are ignored.
   *
   * The `theme` prop on `KraftFormProvider` takes precedence — a host that
   * passes one is making a deliberate choice that the schema should not undo.
   */
  theme?: string | Record<string, string>;
  /** Locale for i18n */
  locale?: string;
  /** The form's title and description in other languages, by locale tag. */
  translations?: Record<string, FormTranslation>;
  /** Layout direction */
  direction?: 'ltr' | 'rtl';
  /** Show validation on blur */
  validateOnBlur?: boolean;
  /** Show validation on change */
  validateOnChange?: boolean;
  /** Show validation on submit */
  validateOnSubmit?: boolean;
  /**
   * Submit the values of fields that conditions hide. Off by default: a value
   * typed while a field was shown (an SSN, before the user switched country)
   * is not sent once the field is hidden, nor is a hidden field's default.
   * Turn on when the backend expects every key.
   */
  submitHiddenFields?: boolean;
  /**
   * Read a top-level `|` in computed expressions as a pipe: `email | domain`
   * is `domain(email)`, `company | default:"—"` is `default(company, "—")`.
   * Off by default, where `|` is bitwise OR; turning it on changes the
   * meaning of `a | b` for the whole form, so write bitwise OR as `(a | b)`.
   * Needs `@kraftwizard/expressions` (or an evaluator that reads `pipes`).
   */
  expressionPipes?: boolean;
  /**
   * Report unfinished responses through the `onPartial` handler (FORM-31).
   * Off by default. Fields marked `sensitive` are never reported.
   */
  partialSubmissions?: boolean;
}

/**
 * Props passed to field components by the renderer.
 *
 * This is the single canonical contract. Component-specific options are read
 * from `field.props`, never spread onto this object — spreading would let a
 * schema author shadow `value`/`onChange`/`disabled`, and it would decouple
 * what a property editor writes from what a component reads.
 *
 * @typeParam T - the field's value type
 * @typeParam TType - the field's literal type string; supplying it narrows
 * `field.props` to that type's entry in {@link FieldPropsMap}, e.g.
 * `FieldComponentProps<MatrixValue, 'matrix'>` types `field.props.rows` as
 * `string[]`.
 */
export interface FieldComponentProps<T = unknown, TType extends string = string> {
  /** Field definition */
  field: FieldDefinition<T, TType>;
  /** Current field value */
  value: T;
  /**
   * Callback to update the value. A method, so a component written for any
   * value (`FieldComponentProps`) can be registered for a type with a
   * narrower one; as a function property it was rejected.
   */
  onChange(value: T): void;
  /** Callback for blur events */
  onBlur?: () => void;
  /** Current validation error */
  error?: string;
  /** Whether the field is disabled */
  disabled?: boolean;
  /** Whether the field is read-only */
  readOnly?: boolean;
  /** Whether the user has interacted with the field */
  touched?: boolean;
  /** Whether the form is currently submitting */
  isSubmitting?: boolean;
  /** Child elements for container components */
  children?: React.ReactNode;
}


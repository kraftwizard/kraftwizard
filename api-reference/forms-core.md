# @kraftwizard/forms-core API reference

KraftWizard Core - JSON schema parser and form renderer for React

Every export of every entry point, with its declaration and documentation,
generated from the published types by `npm run api:docs -- --update`. Not
published: it lives beside the packages, and CI checks it is current.

- [`@kraftwizard/forms-core`](#kraftwizardforms-core)
- [`@kraftwizard/forms-core/server`](#kraftwizardforms-coreserver)
- [`@kraftwizard/forms-core/server/validate`](#kraftwizardforms-coreservervalidate)
- [`@kraftwizard/forms-core/locales`](#kraftwizardforms-corelocales)

## `@kraftwizard/forms-core`

### ActionContext

*interface*

Action context passed to action handlers

```ts
interface ActionContext {
    fieldId: string;
    field: FieldDefinition;
    values: Record<string, unknown>;
    value: unknown;
    previousValue?: unknown;
    setValue: (fieldId: string, value: unknown) => void;
    getValue: (fieldId: string) => unknown;
    setError: (fieldId: string, error: string | undefined) => void;
    validateField: (fieldId: string) => Promise<boolean>;
    submitForm: () => Promise<void>;
    resetForm: () => void;
    data?: Record<string, unknown>;
    registry?: ActionRegistry;
    findElement?: (ref: string) => HTMLElement | null;
    emptyValueOf?: (ref: string) => unknown;
    redacted?: () => {
        values: Record<string, unknown>;
        sensitive: boolean;
    };
}
```

### ActionHandler

*type*

Action handler function

```ts
type ActionHandler = (context: ActionContext) => void | Promise<void>;
```

### addDays

*function*

Whole calendar days to add to a `YYYY-MM-DD`; DST-safe.

```ts
function addDays(value: string, days: number): string;
```

### AlertProps

*interface*

```ts
interface AlertProps {
    alertType?: 'info' | 'success' | 'warning' | 'error';
    dismissible?: boolean;
    content?: string;
}
```

### BaseFieldProps

*interface*

Props common to every field type.

Type-specific props do not live here — they live in `FieldPropsMap`,
keyed by field type. Anything declared here must genuinely make sense for
*all* types, otherwise two types end up fighting over one key (as `rows`
and `variant` previously did).

```ts
interface BaseFieldProps {
    label?: string;
    className?: string;
    row?: number;
    columnSpan?: number;
    placeholder?: string;
    helperText?: string;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    tabIndex?: number;
    autoComplete?: string;
    autoFocus?: boolean;
    min?: number | string;
    max?: number | string;
    step?: number;
    unit?: string;
    decimals?: number;
    displayOnly?: boolean;
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    options?: Array<FieldOption | string>;
    multiple?: boolean;
    clearable?: boolean;
    searchable?: boolean;
    icon?: string;
    color?: string;
    backgroundColor?: string;
    width?: string | number;
    alertType?: 'info' | 'success' | 'warning' | 'error';
    content?: string;
    src?: string;
    alt?: string;
    accept?: string;
    maxSize?: number | string;
    [key: string]: unknown;
}
```

### blankTableRow

*const*

A new row: each column at its empty value.

```ts
const blankTableRow: (columns: unknown) => Row;
```

### BreadcrumbProps

*interface*

```ts
interface BreadcrumbProps {
    items?: Array<{
        label: string;
        href?: string;
        icon?: string;
    }>;
    separator?: string;
    maxItems?: number;
    showHome?: boolean;
    homeIcon?: string;
    homeHref?: string;
}
```

### buildRefToKeyMap

*function*

Maps every way a schema can refer to a field — by `id` or by `name` — onto
its value key.

Conditional rules and computed expressions are authored against whichever
the author had to hand, so both must resolve. Names take precedence on
collision, since a name is explicit and an id is generated.

```ts
function buildRefToKeyMap(schema: Pick<FormSchema, 'fields'>): Map<string, string>;
```

### builtInTypeFacts

*const*

The built-in field types, by type.

```ts
const builtInTypeFacts: Readonly<Record<string, BuiltInTypeFacts>>;
```

### BuiltInTypeFacts

*interface*

```ts
interface BuiltInTypeFacts extends Pick<FieldTypeDescriptor, 'isInput' | 'aliases' | 'impliedRules'> {
    defaultValue?: unknown;
    kind?: ValueKind;
    choices?: 'one' | 'many';
    itemFields?: FieldTypeDescriptor['itemFields'];
}
```

### builtInValueTypes

*const*

What the built-in field types mean for values, without their components,
so a server knows them too. `@kraftwizard/forms-components` registers its types
with these very facts.

```ts
const builtInValueTypes: Readonly<Record<string, ValueTypeShape>>;
```

### ButtonProps

*interface*

```ts
interface ButtonProps {
    variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
    buttonType?: 'button' | 'submit' | 'reset';
    size?: 'sm' | 'md' | 'lg';
    fullWidth?: boolean;
}
```

### CardProps

*interface*

```ts
interface CardProps extends HeadingLevelProps {
    description?: string;
    bordered?: boolean;
    padded?: boolean;
    shadow?: boolean;
}
```

### CellProps

*interface*

```ts
interface CellProps {
    colSpan?: number;
    rowSpan?: number;
    align?: 'left' | 'center' | 'right';
    valign?: 'top' | 'middle' | 'bottom';
}
```

### CheckboxGroupProps

*interface*

```ts
interface CheckboxGroupProps {
    layout?: 'vertical' | 'horizontal' | 'grid';
    columns?: number;
    showSelectAll?: boolean;
}
```

### ColorProps

*interface*

```ts
interface ColorProps {
    showInput?: boolean;
    presetColors?: string[];
    format?: 'hex' | 'rgb' | 'hsl';
}
```

### compilePattern

*function*

`source` compiled once with `flags`, or `null` when it is invalid, could
backtrack exponentially, or has flags other than `isPatternFlags`'.

```ts
function compilePattern(source: string, flags?: string): RegExp | null;
```

### componentRegistry

*const*

Global field type registry.

Backed by `FieldTypeRegistry`. `get()` returns a full
`FieldTypeDescriptor`, which structurally satisfies the older
`ComponentRegistryEntry` shape, so existing consumers are unaffected.

```ts
const componentRegistry: FieldTypeRegistry;
```

### ComponentRegistryEntry

*interface*

Component registry entry

```ts
interface ComponentRegistryEntry {
    component: React.ComponentType<FieldComponentProps<unknown>>;
    defaultProps?: Record<string, unknown>;
}
```

### ComputedContext

*interface*

Expression context for computed fields

```ts
interface ComputedContext {
    values: Record<string, unknown>;
    field: {
        id: string;
        type: string;
    };
    resolveRef?: (ref: string) => string;
    pipes?: boolean;
}
```

### ComputedSpec

*interface*

Declaration of a computed field value.

The expression is evaluated by an allowlisted AST interpreter, never by
`eval` or the `Function` constructor, so forms remain usable under a strict
Content-Security-Policy.

```ts
interface ComputedSpec {
    expression: string | ((context: ComputedContext) => unknown);
    dependencies?: string[];
    blankWhen?: string[];
    onError?: 'default' | 'null' | 'throw';
    defaultValue?: unknown;
}
```

### computedValue

*function*

What a field's `computed` spec gives for `values`, as the form computes it:
`onError` and `defaultValue` applied, `self` the field's own value. A
server re-checking a submission gets the value the browser showed.
`undefined` for a field without one, or when nothing could be computed
(no evaluator installed); `onError: 'throw'` throws.

```ts
function computedValue(field: Pick<FieldDefinition, 'id' | 'name' | 'type' | 'computed' | 'dependencies'>, values: Record<string, unknown>, resolveRef?: (ref: string) => string, key?: string, options?: {
    pipes?: boolean;
}): unknown;
```

### ConditionalAction

*interface*

Action to perform when condition matches

```ts
interface ConditionalAction {
    action: 'show' | 'hide' | 'enable' | 'disable' | 'setValue' | 'setProps';
    target?: string;
    value?: unknown;
    props?: Partial<FieldProps>;
}
```

### ConditionalOperator

*type*

Conditional operators

```ts
type ConditionalOperator = 'equals' | 'notEquals' | 'contains' | 'notContains' | 'startsWith' | 'endsWith' | 'gt' | 'gte' | 'lt' | 'lte' | 'isEmpty' | 'isNotEmpty' | 'matches' | 'greaterThan' | 'lessThan' | 'greaterThanOrEquals' | 'lessThanOrEquals';
```

### ConditionalRule

*interface*

Conditional logic rule

```ts
interface ConditionalRule {
    when: ConditionalWhen;
    then: ConditionalAction;
    else?: ConditionalAction;
}
```

### ConditionalWhen

*interface*

Condition definition

```ts
interface ConditionalWhen {
    field: string;
    operator: ConditionalOperator;
    value?: unknown;
    and?: ConditionalWhen[];
    or?: ConditionalWhen[];
}
```

### ConditionResult

*interface*

Result of condition evaluation

```ts
interface ConditionResult {
    visible: boolean;
    disabled: boolean;
    propsOverride?: Partial<FieldProps>;
    valueOverride?: unknown;
}
```

### ContainerProps

*interface*

```ts
interface ContainerProps {
    layout?: 'row' | 'column';
    gap?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
    padding?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8;
    margin?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8;
    background?: string;
    border?: boolean;
    borderRadius?: boolean;
}
```

### createFormStore

*function*

Create form store factory: the form store (./formStoreCore), held in
zustand so components subscribe to the parts they read.

```ts
function createFormStore(schemaInput: FormSchema, options?: CreateFormStoreOptions): zustand.UseBoundStore<Omit<zustand.StoreApi<FormStore>, "subscribe"> & {
    subscribe: {
        (listener: (selectedState: FormStore, previousSelectedState: FormStore) => void): () => void;
        <U>(selector: (state: FormStore) => U, listener: (selectedState: U, previousSelectedState: U) => void, options?: {
            equalityFn?: ((a: U, b: U) => boolean) | undefined;
            fireImmediately?: boolean;
        } | undefined): () => void;
    };
}>;
```

### CreateFormStoreOptions

*interface*

```ts
interface CreateFormStoreOptions {
    initialValues?: Record<string, unknown>;
    values?: Record<string, unknown>;
    onSubmit?: (values: Record<string, unknown>) => void | Promise<unknown>;
    onChange?: (values: Record<string, unknown>) => void;
    onError?: (errors: Record<string, string>) => void;
    registry?: FieldTypeRegistry;
    from?: {
        getState: () => FormStore;
    };
    locale?: string | (() => string | undefined);
    timeZone?: string;
}
```

### dateBounds

*function*

The effective earliest and latest selectable dates for a date field,
combining explicit bounds with "disable past" / "disable future".

```ts
function dateBounds(props: {
    minDate?: unknown;
    maxDate?: unknown;
    disablePast?: unknown;
    disableFuture?: unknown;
}): {
    min?: string;
    max?: string;
};
```

### DateRangeProps

*interface*

```ts
interface DateRangeProps {
    presets?: Array<{
        label: string;
        days: number;
    }>;
    minDate?: string;
    maxDate?: string;
}
```

### DateRangeValue

*interface*

Inclusive date range, as ISO `YYYY-MM-DD` strings.

```ts
interface DateRangeValue {
    start: string;
    end: string;
}
```

### DateTimeProps

*interface*

```ts
interface DateTimeProps {
    minDate?: string;
    maxDate?: string;
    minTime?: string;
    maxTime?: string;
    dateFormat?: string;
    timeFormat?: '12h' | '24h';
    showSeconds?: boolean;
}
```

### DecorateFieldArgs

*interface*

```ts
interface DecorateFieldArgs {
    field: FieldDefinition;
    path: number[];
    rendered: ReactNode;
    isContainer: boolean;
}
```

### DEFAULT_URL_SCHEMES

*const*

Schemes permitted by default.

```ts
const DEFAULT_URL_SCHEMES: readonly [
    "http",
    "https",
    "mailto",
    "tel"
];
```

### defineField

*function*

Authoring helper that narrows `props` to the field's type.

`FieldDefinition['type']` keeps an open `string` member so custom types stay
possible, and the cost of that escape hatch is that TypeScript will not
reject a bad `props` inside a bare array literal:

```ts
const fields: FieldDefinition[] = [
  { id: 'a', type: 'textarea', props: { rowz: 4 } },  // no error — `string` branch
];
```

Wrapping the literal restores the narrowing:

```ts
const fields = [
  defineField({ id: 'a', name: 'bio', type: 'textarea', props: { rows: 4 } }),
  defineField({ id: 'b', name: 'plan', type: 'select', props: { rowz: 4 } }),
  //                                                           ^ error
];
```

Purely a type-level identity function — it emits nothing at runtime beyond
returning its argument.

```ts
function defineField<TType extends KnownFieldType, T = unknown>(field: FieldDefinition<T, TType>): FieldDefinition<T, TType>;
```

### describePatternProblem

*function*

What to tell an author about a pattern that is not used.

```ts
function describePatternProblem(problem: PatternProblem): string;
```

### DividerProps

*interface*

```ts
interface DividerProps {
    orientation?: 'horizontal' | 'vertical';
    style?: 'solid' | 'dashed' | 'dotted';
    thickness?: number;
    color?: string;
}
```

### EmbeddedFormProps

*interface*

```ts
interface EmbeddedFormProps {
    formUrl?: string;
    formSchema?: FormSchema;
    showBorder?: boolean;
    inheritTheme?: boolean;
}
```

### evaluateExpression

*function*

Evaluate an expression string with the given context.

This previously built a function with `new Function(...)` from a string
taken straight out of schema JSON — arbitrary code execution if that schema
came from a database, an API, or another user, and unusable under a
Content-Security-Policy without `unsafe-eval`. Evaluation now goes through
an installed evaluator; `@kraftwizard/expressions` parses to an AST and walks
it against an allowlist, with no path from a string to executable code.

```ts
function evaluateExpression(expression: string, context: ComputedContext): unknown;
```

### evaluateFieldConditions

*function*

Evaluate all conditions for a field and return the combined result.

Rules apply in order and a later rule wins. A `show` or `enable` rule with
no `else` also means "and otherwise not": the field starts hidden (or
disabled) and the rule reveals it. The designer writes exactly that — a
`then` and no `else` — and `show` used to set visibility to the value it
already had, so "Show Team size when plan is team" hid nothing. Several
such rules are alternatives: any one that holds shows the field. A `hide`
or `disable` rule leaves the field shown and enabled while unmet, which is
its inverse already, and an explicit `else` always decides for itself.

```ts
function evaluateFieldConditions(conditions: ConditionalRule[] | undefined, values: Record<string, unknown>, resolveRef?: RefResolver, initial?: {
    disabled?: boolean;
}): ConditionResult;
```

### ExpressionEvaluator

*type*

Signature of an expression evaluator.

Supplied by `@kraftwizard/expressions`, or by any other implementation the
host prefers.

```ts
type ExpressionEvaluator = (expression: string, context: {
    values: Record<string, unknown>;
    self?: unknown;
    extras?: Record<string, unknown>;
    pipes?: boolean;
}) => unknown;
```

### FieldA11y

*interface*

```ts
interface FieldA11y {
    inputId: string;
    errorId: string;
    helperId: string;
    labelProps: {
        htmlFor: string;
    };
    inputProps: {
        id: string;
        name: string;
        required?: boolean;
        disabled?: boolean;
        readOnly?: boolean;
        'aria-invalid'?: true;
        'aria-required'?: true;
        'aria-errormessage'?: string;
        'aria-describedby'?: string;
    };
    errorProps: {
        id: string;
        role: 'alert';
    };
    helperProps: {
        id: string;
    };
}
```

### FieldA11yOptions

*interface*

Derives the accessibility wiring for a field.

Every input-bearing component needs the same set of relationships — a label
bound by `htmlFor`, an error node referenced by `aria-errormessage`, helper
text referenced by `aria-describedby`, and `aria-invalid`/`aria-required`
flags. Hand-rolling that per component is why 37 of 63 components shipped
with no ARIA at all. This derives it once.

Lives in core rather than the component package so alternative component
libraries (a future MUI or shadcn adapter) get the same semantics for free.

```ts
interface FieldA11yOptions {
    error?: string;
    helperText?: string;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    tip?: string;
}
```

### FieldAction

*interface*

Field action configuration

```ts
interface FieldAction {
    type: FieldActionType;
    handler: string | ActionHandler;
    preventDefault?: boolean;
    stopPropagation?: boolean;
    debounce?: number;
    data?: Record<string, unknown>;
}
```

### FieldActionSpec

*interface*

A single side effect.

```ts
interface FieldActionSpec {
    type: string;
    params?: Record<string, unknown>;
    debounce?: number;
}
```

### FieldActionsSpec

*interface*

Side effects bound to a field's lifecycle events.

```ts
interface FieldActionsSpec {
    onChange?: FieldActionSpec[];
    onBlur?: FieldActionSpec[];
    onFocus?: FieldActionSpec[];
    onClick?: FieldActionSpec[];
}
```

### FieldActionType

*type*

Field action types

```ts
type FieldActionType = 'onChange' | 'onBlur' | 'onFocus' | 'onDidMount' | 'onWillUnmount' | 'onValidate' | 'onClick' | 'onSubmit';
```

### FieldCategory

*type*

Palette grouping for a field type.

```ts
type FieldCategory = 'field' | 'static' | 'structure' | 'template' | 'advanced';
```

### FieldComponentProps

*interface*

Props passed to field components by the renderer.

This is the single canonical contract. Component-specific options are read
from `field.props`, never spread onto this object — spreading would let a
schema author shadow `value`/`onChange`/`disabled`, and it would decouple
what a property editor writes from what a component reads.

```ts
interface FieldComponentProps<T = unknown, TType extends string = string> {
    field: FieldDefinition<T, TType>;
    value: T;
    onChange(value: T): void;
    onBlur?: () => void;
    error?: string;
    disabled?: boolean;
    readOnly?: boolean;
    touched?: boolean;
    isSubmitting?: boolean;
    children?: React.ReactNode;
}
```

### FieldDefinition

*interface*

Field definition - represents any form field or layout component

```ts
interface FieldDefinition<T = unknown, TType extends string = string> {
    id: string;
    name?: string;
    type: TType;
    label?: string;
    props?: FieldPropsFor<TType>;
    defaultValue?: T;
    validation?: ValidationRule[];
    conditions?: ConditionalRule[];
    computed?: ComputedSpec;
    dependencies?: string[];
    actions?: FieldActionsSpec;
    children?: FieldDefinition[];
    sensitive?: boolean;
    translations?: Record<string, FieldTranslation>;
    className?: string;
    style?: React.CSSProperties;
}
```

### FieldGroupA11y

*interface*

For controls that are not a single focusable element — a matrix grid, a
checkbox group, a signature canvas — spread these onto the group wrapper
instead of `inputProps`, and label it with `aria-labelledby`.

```ts
interface FieldGroupA11y {
    role: 'group';
    'aria-labelledby'?: string;
    'aria-invalid'?: true;
    'aria-required'?: true;
    'aria-errormessage'?: string;
    'aria-describedby'?: string;
}
```

### FieldOption

*interface*

Option for select/radio/checkbox group

```ts
interface FieldOption {
    value: string | number | boolean;
    label: string;
    disabled?: boolean;
    group?: string;
    description?: string;
}
```

### FieldProps

*type*

```ts
type FieldProps = BaseFieldProps;
```

**Deprecated.** Use `BaseFieldProps` for the shared props, or
`FieldPropsFor` to get a specific type's full props.

### FieldPropsFor

*type*

Resolves a field type to its props shape: known types get their
`FieldPropsMap` entry merged over `BaseFieldProps`; anything
else (custom types) gets the base plus the open index signature.

```ts
type FieldPropsFor<TType extends string> = TType extends KnownFieldType ? BaseFieldProps & FieldPropsMap[TType] : BaseFieldProps;
```

### FieldPropsMap

*interface*

Per-field-type props.

This interface is open for declaration merging, which is how consumers add
type-safe props for their own components:

```ts
declare module '@kraftwizard/forms-core' {
  interface FieldPropsMap {
    'my-rating': { max: number; icon: 'star' | 'heart' };
  }
}
```

Only types whose props differ from `BaseFieldProps` need an entry.

```ts
interface FieldPropsMap {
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
    datetime: DateTimeProps;
    wizard: WizardProps;
    wizardStep: WizardStepProps;
}
```

### FieldState

*interface*

A field as it stands for the current values: conditions applied on top of
its own props and its type's defaults.

```ts
interface FieldState {
    visible: boolean;
    disabled: boolean;
    props: Record<string, unknown>;
    propsOverride?: Partial<FieldProps>;
    valueOverride?: unknown;
}
```

### FieldTranslation

*interface*

A field's text in one language: any of its text props by name (`label`,
`placeholder`, `helperText`, a wizard's `nextLabel`), its options' labels
by value, and its rules' own messages by the rule's type, or by a custom
rule's validator.

```ts
interface FieldTranslation {
    label?: string;
    placeholder?: string;
    helperText?: string;
    tooltip?: string;
    [prop: string]: string | Record<string, string> | undefined;
    options?: Record<string, string>;
    messages?: Record<string, string>;
}
```

### FieldType

*type*

Built-in field types

```ts
type FieldType = 'text' | 'textarea' | 'email' | 'password' | 'number' | 'phone' | 'url' | 'search' | 'select' | 'multiselect' | 'radio' | 'checkbox' | 'checkboxGroup' | 'switch' | 'autocomplete' | 'date' | 'datetime' | 'time' | 'calendar' | 'file' | 'rating' | 'slider' | 'matrix' | 'tags' | 'richtext' | 'html' | 'image' | 'panel' | 'tabs' | 'wizard' | 'wizardStep' | 'divider' | 'spacer' | 'label' | 'heading' | 'staticText' | 'alert' | 'tooltip' | 'breadcrumb' | 'button' | 'custom';
```

### FieldTypeDescriptor

*interface*

```ts
interface FieldTypeDescriptor<TValue = unknown, TType extends string = string> {
    type: TType;
    component: React__default.ComponentType<FieldComponentProps<TValue, TType>>;
    label: string;
    category?: FieldCategory;
    palette?: boolean;
    icon?: string;
    defaultProps?: Record<string, unknown>;
    defaultValue?: TValue | ((props: Record<string, unknown>, field?: FieldDefinition) => TValue);
    isInput?: boolean;
    isContainer?: boolean;
    ownsChildLayout?: boolean;
    ownsChildValues?: boolean;
    sectionFields?: (field: FieldDefinition) => FieldDefinition[] | undefined;
    labelPlacement?: 'above' | 'inline';
    allowedChildTypes?: string[];
    allowedParentTypes?: string[];
    starterChildren?: (props: Record<string, unknown>) => Array<{
        type: string;
        props?: Record<string, unknown>;
    }>;
    impliedRules?: (props: Record<string, unknown>) => ValidationRule[];
    itemFields?: (field: FieldDefinition) => FieldDefinition[] | undefined;
    isEmpty?: (value: unknown, field: FieldDefinition) => boolean;
    submitsForm?: (props: Record<string, unknown>) => boolean;
    sensitive?: boolean;
    properties?: PropertySpec[];
    supports?: SharedPropertySupport;
    formatValue?: (value: TValue, field: FieldDefinition, locale?: string) => string;
    a11yFixture?: Record<string, unknown>;
    aliases?: string[];
}
```

### FieldTypeRegistry

*class*

Registry of field type descriptors.

`get()` returns the descriptor itself, which structurally satisfies the
older `ComponentRegistryEntry` shape (`component` + `defaultProps`), so
existing consumers keep working unchanged.

```ts
class FieldTypeRegistry {
    private descriptors;
    private listeners;
    private version;
    private changed;
    subscribe(listener: () => void): () => void;
    getVersion(): number;
    register<TValue = unknown, TType extends string = string>(descriptor: FieldTypeDescriptor<TValue, TType>): void;
    get(type: string): FieldTypeDescriptor | undefined;
    has(type: string): boolean;
    unregister(type: string): boolean;
    getTypes(): string[];
    getDescriptors(): FieldTypeDescriptor[];
    getByCategory(category: FieldCategory): FieldTypeDescriptor[];
    clear(): void;
}
```

### findOption

*function*

The option a stored value refers to.

```ts
function findOption(options: FieldOption[], value: unknown): FieldOption | undefined;
```

### FormActions

*interface*

Form store actions

```ts
interface FormActions {
    setValue: (fieldId: string, value: unknown) => void;
    setValues: (values: Record<string, unknown>) => void;
    setError: (fieldId: string, error: string | undefined) => void;
    setErrors: (errors: Record<string, string | undefined>) => void;
    setTouched: (fieldId: string, touched?: boolean) => void;
    reset: (values?: Record<string, unknown>) => void;
    getPartialValues: () => Record<string, unknown>;
    conditionValues: () => Record<string, unknown>;
    visibleErrorCount: () => number;
    clearErrors: () => void;
    validateField: (fieldId: string) => Promise<boolean>;
    validateForm: () => Promise<boolean>;
    submit: () => Promise<void>;
    remapItems: (containerKey: string, order: number[]) => void;
    registerSection: (containerKey: string, fields: FieldDefinition[]) => void;
}
```

### formatDate

*function*

Format a date according to the current locale

```ts
function formatDate(date: Date | string, format?: string, localeCode?: string): string;
```

### formatDatePattern

*function*

Format a stored date with a display pattern: `YYYY`, `MM`, `DD`, `MMM`
(short month name in `locale`), `MMMM` (full month name). Without a
pattern the locale's medium date is used, e.g. "15 Jan 2026".

```ts
function formatDatePattern(value: unknown, pattern?: string, locale?: string): string;
```

### formatLocalDate

*function*

A `Date` → `YYYY-MM-DD` from its **local** calendar parts.

```ts
function formatLocalDate(date: Date): string;
```

### formatLocalDateTime

*function*

A `Date` → `YYYY-MM-DDTHH:mm` (or with `:ss`) in local wall-clock time.

```ts
function formatLocalDateTime(date: Date, withSeconds?: boolean): string;
```

### formatNumber

*function*

Format a number according to the current locale

```ts
function formatNumber(num: number, options?: {
    decimals?: number;
    currency?: boolean;
}, localeCode?: string): string;
```

### FormDocument

*interface*

A form that is a controlled document: its number, revision and issue, and a
line above and below it. All optional, and none shown without a value.

```ts
interface FormDocument {
    number?: string;
    revision?: string;
    issued?: string;
    header?: string;
    footer?: string;
}
```

### FormEventHandlers

*interface*

Event handlers for form events

```ts
interface FormEventHandlers {
    onChange?: (values: Record<string, unknown>) => void;
    onSubmit?: (values: Record<string, unknown>) => void | Promise<unknown>;
    onError?: (errors: Record<string, string>) => void;
    onRenderError?: (error: unknown, field?: FieldDefinition) => void;
    onStepChange?: (from: FormStepInfo, to: FormStepInfo) => void;
    onFieldFocus?: (key: string) => void;
    onFieldBlur?: (key: string) => void;
    onPartial?: (partial: PartialSubmission) => void;
}
```

### FormHandle

*interface*

What `formRef` gives a host: the form's values and its main actions.

```ts
interface FormHandle {
    getValues: () => Record<string, unknown>;
    setValues: (values: Record<string, unknown>) => void;
    reset: (values?: Record<string, unknown>) => void;
    validate: () => Promise<boolean>;
    submit: () => Promise<void>;
    setErrors: (errors: Record<string, string | undefined>) => void;
}
```

### FormRenderer

*const*

FormRenderer Component
Renders the form fields from the schema using registered components

```ts
const FormRenderer: React__default.NamedExoticComponent<FormRendererProps>;
```

### FormRendererProps

*interface*

Props for FormRenderer component

```ts
interface FormRendererProps {
    fields?: FieldDefinition[];
    className?: string;
    asForm?: boolean;
    onSubmit?: (e: React__default.FormEvent) => void;
    submitLabel?: string | boolean;
    beforeFields?: React__default.ReactNode;
    afterFields?: React__default.ReactNode;
}
```

### FormSchema

*interface*

Root form schema definition

```ts
interface FormSchema {
    $schema?: string;
    id: string;
    version: string;
    formatVersion?: number;
    title?: string;
    name?: string;
    description?: string;
    document?: FormDocument;
    fields: FieldDefinition[];
    settings?: FormSettings;
}
```

### FormSection

*function*

Render another form's fields as a section of this one.

Each field binds to the record under `field`'s key — `{ billing: { street } }`
— and its error and touched state live under `billing.street`, the key the
store validates it by. Conditions inside the section read its own fields
first, then the host form's. The store must know the fields: inline ones
are compiled with it, and ones loaded later are handed over with
`registerSection` before they render.

Rendering the fields with `FormRenderer` bound them to the host form's
top-level keys instead, where nothing validated them, and two copies of a
section shared one set of values.

```ts
function FormSection({ field, fields }: FormSectionProps): React__default.JSX.Element;
```

### FormSectionProps

*interface*

Props for FormSection

```ts
interface FormSectionProps {
    field: FieldDefinition;
    fields: FieldDefinition[];
}
```

### FormSettings

*interface*

```ts
interface FormSettings {
    theme?: string | Record<string, string>;
    locale?: string;
    translations?: Record<string, FormTranslation>;
    direction?: 'ltr' | 'rtl';
    validateOnBlur?: boolean;
    validateOnChange?: boolean;
    validateOnSubmit?: boolean;
    submitHiddenFields?: boolean;
    expressionPipes?: boolean;
    partialSubmissions?: boolean;
}
```

### FormState

*interface*

Form state types

```ts
interface FormState {
    values: Record<string, unknown>;
    errors: Record<string, string | undefined>;
    touched: Record<string, boolean>;
    dirty: Record<string, boolean>;
    isSubmitting: boolean;
    isValidating: boolean;
    isValid: boolean;
    isDirty: boolean;
    submitCount: number;
    submitError?: string;
}
```

### FormStepInfo

*interface*

A wizard step, as `onStepChange` and `onPartial` report it.

```ts
interface FormStepInfo {
    wizard: string;
    index: number;
    id: string;
    label: string;
}
```

### FormStore

*type*

Combined form store type

```ts
type FormStore = FormState & FormActions;
```

### FormStoreInstance

*type*

Type for the created store

```ts
type FormStoreInstance = ReturnType<typeof createFormStore>;
```

### FormTranslation

*interface*

The form's own text in one language.

```ts
interface FormTranslation {
    title?: string;
    description?: string;
    header?: string;
    footer?: string;
}
```

### getAllowedApiHosts

*function*

Hosts currently permitted for `callApi` globally.

```ts
function getAllowedApiHosts(): string[];
```

### getAvailableLocales

*function*

Get all available locales

```ts
function getAvailableLocales(): Array<{
    code: string;
    name: string;
}>;
```

### getColumnSpan

*function*

A field's column span, clamped to the grid. Defaults to full width.

```ts
function getColumnSpan(field: FieldDefinition): number;
```

### getFieldGroupA11y

*function*

Group-level ARIA for composite controls. Pass the id of the element that
labels the group (usually `${inputId}-label`).

```ts
function getFieldGroupA11y(a11y: FieldA11y, options?: FieldA11yOptions & {
    labelledBy?: string;
}): FieldGroupA11y;
```

### getFieldKey

*function*

The key a field's value is stored and submitted under.

`id` is generated (`text-1738169400123`) and exists for selection and
drag-and-drop. Keying submissions by it produces payloads no backend can
consume, so `name` wins when present. The builder derives `name` from the
field label.

```ts
function getFieldKey(field: Pick<FieldDefinition, 'id' | 'name'>): string;
```

### getFieldStyleOverrides

*function*

Per-field colour overrides from the designer's Style tab.

These are applied as the theme's own custom properties rather than as
`color` / `background` directly. Setting `--kwf-text` on the wrapper means the
label, the input text, the helper text and any nested control all follow,
because every base rule already resolves through those tokens — whereas a
plain `color` on the wrapper would be overridden by `.kwf-input`'s own
`text-kwf-text` and silently do nothing to the field the author was looking at.

`props.color` and `props.backgroundColor` were written by the Style tab and
read by nothing before this.

```ts
function getFieldStyleOverrides(field: FieldDefinition): React__default.CSSProperties;
```

### getFieldWidthStyle

*function*

Inline style for a field's wrapper element within a row.

Explicit rows lay out as a 12-column **grid**, not flex. Flex cannot express
"half width" once a gap exists: two items at `flex: 0 0 50%` plus a 1rem gap
total more than 100%, so they wrap onto separate lines and the field that was
set to Half renders full width on its own row — which looked exactly like the
width control doing nothing. Grid subtracts the gap from the tracks for you.

Stacked (implicit) rows always render full width.

The span goes through `--kwf-cell-span`, which the components' stylesheet
sets to the full grid when the row is narrow (a phone, a sidebar), so
fields side by side on a desktop stack there instead of squeezing. With no
stylesheet the variable is unset and the span applies as before.

```ts
function getFieldWidthStyle(field: FieldDefinition, explicitRow: boolean): React__default.CSSProperties;
```

### getLocale

*function*

Get the current locale

```ts
function getLocale(localeCode?: string): LocaleConfig;
```

### getLocaleCode

*function*

Get the current locale code

```ts
function getLocaleCode(): string;
```

### getRegisteredActionNames

*function*

Every action name available globally, built-ins plus registered customs.

```ts
function getRegisteredActionNames(): string[];
```

### getRowStyle

*function*

Style for a row container. Explicit rows are a 12-column grid.

```ts
function getRowStyle(explicitRow: boolean): React__default.CSSProperties;
```

### getTextDirection

*function*

The direction a locale is written in: a registered locale of that tag or
language says so itself; any other follows its language.

It read the resolved locale's direction only, and with no Arabic or Hebrew
locale registered `ar`, `he` and `ar-EG` resolved to English: left to right,
although the provider lays out an Arabic or Hebrew form by this.

```ts
function getTextDirection(localeCode?: string): 'ltr' | 'rtl';
```

### groupFieldsByRow

*function*

Group a flat field list into rows.

Two ways a field ends up beside another:

1. **By width.** Consecutive fields pack into the same row while their column
   spans still fit the 12-column grid. Setting two fields to "Half" puts them
   side by side, which is what someone reaching for a width control expects.
2. **By explicit row.** `props.row` pins a field to a numbered row, which is
   what the schema format has always supported and what hand-written schemas
   use. It overrides the flow and interrupts it.

A field that has not asked for a narrower width spans the full grid and
therefore still gets a row to itself — so this is backwards compatible with
every schema written before flowing existed.

An explicit row number is a position, and fields without one take the
positions left over, in order. Both kinds used to be numbered in one map
from 0, so the first unrowed field after `row: 0` fields *replaced* their
row — the bundled Contact form lost First and Last name that way and could
never be submitted. Explicit rows are now collected first and implicit rows
skip their numbers, so no row is ever overwritten.

```ts
function groupFieldsByRow(fields: FieldDefinition[]): FieldDefinition[][];
```

### hasExpressionEvaluator

*function*

Whether an evaluator has been installed.

```ts
function hasExpressionEvaluator(): boolean;
```

### HeaderCellProps

*interface*

```ts
interface HeaderCellProps {
    sortable?: boolean;
    sortDirection?: 'asc' | 'desc' | null;
    align?: 'left' | 'center' | 'right';
    rowSpan?: number;
    colSpan?: number;
}
```

### HeadingLevelProps

*interface*

For a container with a title: the level of the heading it draws, 2–6 (3 by default; 4 for a wizard step).

```ts
interface HeadingLevelProps {
    headingLevel?: 2 | 3 | 4 | 5 | 6;
}
```

### HeadingProps

*interface*

```ts
interface HeadingProps {
    level?: 1 | 2 | 3 | 4 | 5 | 6;
}
```

### HTMLProps

*interface*

```ts
interface HTMLProps {
    content?: string;
}
```

### ImageProps

*interface*

```ts
interface ImageProps {
    src?: string;
    alt?: string;
    width?: string | number;
    height?: string | number;
    objectFit?: 'contain' | 'cover' | 'fill' | 'none' | 'scale-down';
    caption?: string;
}
```

### isExplicitRow

*function*

True when a row must lay its children out horizontally.

That is the case whenever the row holds more than one field, when a field
asked for an explicit row, or when a lone field asked to be narrower than the
full grid — a single half-width field should render at half width, not
stretch because it happens to be alone.

```ts
function isExplicitRow(row: FieldDefinition[]): boolean;
```

### isFieldList

*function*

Whether `value` is a list of field definitions, children included.

```ts
function isFieldList(value: unknown): value is FieldDefinition[];
```

### isFormSchema

*function*

Whether `value` has the shape of a form schema: an object with a field list.

```ts
function isFormSchema(value: unknown): value is FormSchema;
```

### isInputType

*function*

Whether a field type holds a value. Unknown types are assumed to.

```ts
function isInputType(descriptor: FieldTypeDescriptor | undefined): boolean;
```

### isPatternFlags

*const*

Flags a schema pattern may carry: `i`, `m`, `s` and `u`, each once. `g`
and `y` would make a test depend on the one before it.

```ts
const isPatternFlags: (flags: string) => boolean;
```

### isSensitiveField

*function*

Whether a field is marked sensitive, or of a sensitive type. Not its containers: see `stripSensitiveValues`.

```ts
function isSensitiveField(field: FieldDefinition, types?: ValueTypeLookup): boolean;
```

### itemFieldPath

*function*

The key a field inside one item of an `ownsChildValues` container (a
repeater) is validated, touched and reported under: `lines.0.sku` for the
`sku` field of the first item of `lines`.

The same dotted form most form libraries use, so an `onError` payload maps
straight onto a server's field errors.

```ts
function itemFieldPath(containerKey: string, index: number, fieldKey: string): string;
```

### keyForValue

*function*

The Radix key of the option matching `value`, or `''` when none does.

```ts
function keyForValue(options: FieldOption[], value: unknown): string;
```

### KnownFieldType

*type*

Field types with a declared props shape.

```ts
type KnownFieldType = keyof FieldPropsMap & string;
```

### KraftForm

*function*

KraftWizard Component
All-in-one component that wraps provider and renderer

```ts
function KraftForm({ className, asForm, onSubmit, submitLabel, beforeFields, afterFields, children, ...providerProps }: KraftFormProps): React$1.JSX.Element;
```

**Example:**

```ts
<KraftForm
  schema={myFormSchema}
  initialValues={{ name: 'John' }}
  handlers={{
    onSubmit: (values) => console.log(values),
  }}
/>
```

### KraftFormProps

*interface*

Props for KraftForm component
Combines provider and renderer props

```ts
interface KraftFormProps extends KraftFormProviderProps, Omit<FormRendererProps, 'fields' | 'onSubmit'> {
    onSubmit?: (values: Record<string, unknown>) => void | Promise<unknown>;
    submitLabel?: string | boolean;
    children?: React.ReactNode;
}
```

### KraftFormProvider

*function*

```ts
function KraftFormProvider({ schema: schemaProp, initialValues, formRef, idPrefix: idPrefixProp, handlers, theme, locale: localeProp, debug, colorScheme, sanitize, trustSchemaStyles, actions, allowedApiHosts, fetcher, fetchCacheTtl, rootClassName, nonce, partialDebounceMs, children, }: KraftFormProviderProps): React__default.JSX.Element;
```

### KraftFormProviderProps

*interface*

KraftWizard provider props

```ts
interface KraftFormProviderProps {
    schema: FormSchema;
    initialValues?: Record<string, unknown>;
    formRef?: React__default.Ref<FormHandle>;
    idPrefix?: string;
    handlers?: FormEventHandlers;
    theme?: string | Record<string, string>;
    locale?: string;
    debug?: boolean;
    colorScheme?: 'light' | 'dark';
    sanitize?: (html: string) => string;
    trustSchemaStyles?: boolean;
    actions?: Record<string, ActionHandler>;
    allowedApiHosts?: string[];
    fetcher?: (url: string) => Promise<unknown>;
    fetchCacheTtl?: number;
    rootClassName?: string;
    nonce?: string;
    partialDebounceMs?: number;
    children?: React__default.ReactNode;
}
```

### LabelProps

*interface*

```ts
interface LabelProps {
    htmlFor?: string;
}
```

### LocaleConfig

*interface*

Locale configuration

```ts
interface LocaleConfig {
    code: string;
    name: string;
    direction: 'ltr' | 'rtl';
    dateFormat: string;
    timeFormat: string;
    numberFormat: {
        decimalSeparator: string;
        thousandsSeparator: string;
        currencySymbol: string;
        currencyPosition: 'before' | 'after';
    };
    translations: TranslationDictionary;
}
```

### MatrixItem

*interface*

A matrix row or column with a key of its own: the answer is stored under
`value`, so `label` can be reworded without losing what was answered.

```ts
interface MatrixItem {
    value: string;
    label: string;
}
```

### MatrixProps

*interface*

```ts
interface MatrixProps {
    rows?: Array<string | MatrixItem>;
    columns?: Array<string | MatrixItem>;
    inputType?: 'radio' | 'checkbox' | 'text' | 'number' | 'select';
    selectOptions?: Array<{
        value: string;
        label: string;
    }>;
}
```

### MAX_PATTERN_INPUT

*const*

The longest input a schema pattern is tested against; longer input does not match.

```ts
const MAX_PATTERN_INPUT = 5000;
```

### MenuItemSpec

*interface*

```ts
interface MenuItemSpec {
    label: string;
    value?: string;
    href?: string;
    icon?: string;
    disabled?: boolean;
    divider?: boolean;
    children?: MenuItemSpec[];
}
```

### MenuProps

*interface*

```ts
interface MenuProps {
    items?: MenuItemSpec[];
    triggerLabel?: string;
    icon?: string;
    placement?: 'bottom' | 'top' | 'left' | 'right';
}
```

### migrateSchema

*function*

A copy of `schema` in the current contract, or `schema` itself when it
already is. `fromVersion` defaults to the schema's own `formatVersion`; a
schema without one is format 0.

```ts
function migrateSchema<T extends FormSchema>(schema: T, fromVersion?: number): T;
```

### ModalProps

*interface*

```ts
interface ModalProps {
    title?: string;
    description?: string;
    triggerLabel?: string;
    defaultOpen?: boolean;
    size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
    showCloseButton?: boolean;
    closeOnOverlayClick?: boolean;
    closeOnEscape?: boolean;
}
```

### MultiSelectProps

*interface*

```ts
interface MultiSelectProps {
    searchable?: boolean;
    clearable?: boolean;
    showSelectAll?: boolean;
    maxSelections?: number;
    chipVariant?: 'default' | 'outline' | 'filled';
}
```

### normalizeOptions

*function*

Normalise author-written options. Schemas often use bare strings
(`['Red', 'Green']`); every component used to assume objects.

```ts
function normalizeOptions(options: unknown): FieldOption[];
```

### NumberFormatProps

*interface*

```ts
interface NumberFormatProps {
    format?: 'decimal' | 'integer' | 'currency' | 'percentage' | 'custom';
    currency?: string;
    currencyDisplay?: 'symbol' | 'code' | 'name';
    locale?: string;
    decimalPlaces?: number;
    prefix?: string;
    suffix?: string;
    thousandSeparator?: boolean;
}
```

### optionKey

*const*

A stable string key for the option at `index`, for widgets needing strings.

```ts
const optionKey: (index: number) => string;
```

### PanelProps

*interface*

```ts
interface PanelProps extends HeadingLevelProps {
    defaultOpen?: boolean;
    collapsible?: boolean;
}
```

### parseLocalDate

*function*

`YYYY-MM-DD` → a local `Date` at midnight, or `null` if not a valid date.

```ts
function parseLocalDate(value: unknown): Date | null;
```

### parseLocalDateTime

*function*

A stored date-time → a local `Date`.

Accepts the canonical `YYYY-MM-DDTHH:mm[:ss]` (local wall-clock), and also a
zoned ISO string (`…Z` / `…+05:30`) as older versions stored, which is
converted to the user's local time.

```ts
function parseLocalDateTime(value: unknown): Date | null;
```

### PartialSubmission

*interface*

What `onPartial` reports.

```ts
interface PartialSubmission {
    values: Record<string, unknown>;
    currentStep: FormStepInfo | null;
    furthestStep: FormStepInfo | null;
}
```

### PatternEngine

*type*

A regular-expression engine that runs in linear time, such as re2-wasm.

```ts
type PatternEngine = (source: string, flags: string) => {
    test(value: string): boolean;
};
```

### PatternFormatProps

*interface*

```ts
interface PatternFormatProps {
    format?: string;
    mask?: string;
    allowEmptyFormatting?: boolean;
    patternChar?: string;
    accept?: 'digits' | 'alphanumeric';
}
```

### patternProblem

*function*

Why `source` is not used as a schema pattern, or `null` when it is fine.

```ts
function patternProblem(source: string): PatternProblem | null;
```

### PatternProblem

*type*

Why a pattern is not used.

```ts
type PatternProblem = 'invalid' | 'too-long' | 'nested-quantifier' | 'overlapping-repeats' | 'large-repeat';
```

### PhoneProps

*interface*

```ts
interface PhoneProps {
    countryCode?: string;
}
```

### PlaceholderProps

*interface*

```ts
interface PlaceholderProps {
    type?: 'graph' | 'image' | 'text' | 'card' | 'avatar' | 'table';
    width?: string | number;
    height?: string | number;
    animated?: boolean;
    lines?: number;
    rows?: number;
    cols?: number;
}
```

### PortalContainerProvider

*function*

Popups beneath this render into `node` — the renderer's node inside its
`<form>` — falling back to the form root's while `node` is not mounted.

```ts
function PortalContainerProvider({ node, children }: {
    node: HTMLElement | null;
    children?: React__default.ReactNode;
}): React__default.JSX.Element;
```

### ProgressCircleProps

*interface*

```ts
interface ProgressCircleProps {
    size?: number;
    showValue?: boolean;
    max?: number;
    strokeWidth?: number;
    valueFormat?: 'percentage' | 'value' | 'fraction';
    color?: string;
    trackColor?: string;
    animated?: boolean;
}
```

### ProgressProps

*interface*

```ts
interface ProgressProps {
    variant?: 'line' | 'circle';
    showValue?: boolean;
    max?: number;
    size?: 'sm' | 'md' | 'lg';
    color?: 'blue' | 'green' | 'yellow' | 'red' | 'purple' | (string & Record<never, never>);
}
```

### PropertyKind

*type*

How a property is edited in the designer.

```ts
type PropertyKind = 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'color' | 'date' | 'options' | 'list' | 'records' | 'tableColumns' | 'tableRows' | 'tableGroups' | 'matrix' | 'childItems' | 'childIndex' | 'json';
```

### PropertySpec

*interface*

One property the designer can edit for a field type.

The designer's properties panel used to be a hand-written `switch` over
field types, and it drifted from the components: 36 settings wrote keys
nothing read (Image width wrote `imgWidth`, the component read `width`),
and many options components did read had no editor at all. A type now
declares its editable properties here, the panel is generated from them,
and a test checks every declared key has a visible effect.

```ts
interface PropertySpec {
    key: string;
    label: string;
    kind: PropertyKind;
    group?: string;
    hint?: string;
    placeholder?: string;
    choices?: Array<{
        value: string | number | boolean;
        label: string;
    }>;
    min?: number;
    max?: number;
    step?: number;
    itemFields?: Array<{
        key: string;
        label: string;
        kind?: 'text' | 'number' | 'boolean';
    }>;
    childType?: string;
    showWhen?: (props: Record<string, unknown>) => boolean;
}
```

### QRCodeProps

*interface*

```ts
interface QRCodeProps {
    size?: number;
    level?: 'L' | 'M' | 'Q' | 'H';
    downloadable?: boolean;
}
```

### RangeProps

*interface*

```ts
interface RangeProps {
    min?: number;
    max?: number;
    step?: number;
    showLabels?: boolean;
    showInputs?: boolean;
}
```

### RangeValue

*interface*

Dual-handle range value.

```ts
interface RangeValue {
    min: number;
    max: number;
}
```

### registerAction

*function*

Register a custom action globally.

```ts
function registerAction(name: string, handler: ActionHandler): void;
```

### registerFieldType

*function*

Register a field type with full metadata.

```ts
function registerFieldType<TValue = unknown, TType extends string = string>(descriptor: FieldTypeDescriptor<TValue, TType>): void;
```

### registerLocale

*function*

Register a new locale

```ts
function registerLocale(locale: LocaleConfig): void;
```

### registerValidator

*function*

Register a custom validator

```ts
function registerValidator(name: string, validator: ValidatorFunction): void;
```

### RemoteOptionsMapping

*interface*

```ts
interface RemoteOptionsMapping {
    valueField?: string;
    labelField?: string;
    itemsPath?: string;
}
```

### RenderMode

*type*

Render mode.

The builder used to carry its own copies of the renderer — a static preview
switch on the canvas and a second, independent renderer in the preview panel.
Instead of forking, the one renderer takes a mode plus a decorator slot, so
design-time chrome wraps the *real* components rather than replacing them.

- `runtime` — a live form; the default.
- `design`  — the builder canvas. Components render for real but are made
              inert via CSS so clicks reach the selection chrome.
- `preview` — an interactive preview inside the builder.

```ts
type RenderMode = 'runtime' | 'design' | 'preview';
```

### RenderModeContextValue

*interface*

```ts
interface RenderModeContextValue {
    mode: RenderMode;
    decorateField?: (args: DecorateFieldArgs) => ReactNode;
    sanitize?: (html: string) => string;
}
```

### RenderModeProvider

*function*

Provide a render mode to the subtree.

`sanitize` is inherited from an enclosing provider when not given. The
builder nests a design-mode provider inside the form's own provider, and the
inner one used to replace the whole value — silently dropping the sanitizer,
so HTML fields fell back to escaped text on the canvas even when the host
had configured one.

```ts
function RenderModeProvider({ children, mode, decorateField, sanitize, }: RenderModeProviderProps): React$1.JSX.Element;
```

### RenderModeProviderProps

*interface*

```ts
interface RenderModeProviderProps extends RenderModeContextValue {
    children?: ReactNode;
}
```

### RepeaterProps

*interface*

```ts
interface RepeaterProps {
    fields?: FieldDefinition[];
    minItems?: number;
    maxItems?: number;
    addLabel?: string;
    removeLabel?: string;
    collapsible?: boolean;
    defaultCollapsed?: boolean;
    itemLabel?: string;
}
```

### resolveDefaultValue

*function*

Resolve a descriptor's initial value, invoking the factory form so mutable
defaults (arrays, objects) are never shared between field instances.

Only an omitted default falls back to `''`. A declared `null` is kept: it
used to be coalesced to `''` as well, so a number field started as the
string `''` despite declaring otherwise.

```ts
function resolveDefaultValue(descriptor: FieldTypeDescriptor | undefined, field?: {
    props?: Record<string, unknown>;
}): unknown;
```

### resolveFieldState

*function*

The one reading of a field's conditions that the renderer and the store
share.

They used to decide separately: the renderer merged `setProps` overrides
into what it drew, while the store validated the static props and looked
only at visibility. A condition that required a field put an asterisk on
screen and never validated; one that relaxed a required field still
blocked; one that disabled a required field left an error on a control
nobody could edit. Both now ask this.

```ts
function resolveFieldState(field: FieldDefinition, values: Record<string, unknown>, resolveRef?: RefResolver, descriptor?: DefaultsSource): FieldState;
```

### resolveLocale

*function*

Resolve a locale by code: the exact tag, else its language, else any
registered locale of that language, else the process default.

Only the exact tag and a bare language were tried, so a locale registered
as `de-DE` was not reached from `de` or `de-AT`, and `es_ES` fell back to
English.

```ts
function resolveLocale(localeCode?: string): LocaleConfig;
```

### RichTextProps

*interface*

```ts
interface RichTextProps {
    toolbar?: RichTextToolbarButton[];
    minHeight?: number;
    maxHeight?: number;
}
```

### RichTextToolbarButton

*type*

```ts
type RichTextToolbarButton = 'bold' | 'italic' | 'underline' | 'strike' | 'heading' | 'list' | 'orderedList' | 'link' | 'image' | 'code' | 'quote' | 'divider' | 'undo' | 'redo';
```

### safeImageSrc

*function*

An image source safe to render: http(s), relative, or an inline raster
`data:image/*` URL (the image field's upload path). Never `javascript:`,
and never a `data:` URL of any other type — `data:text/html` in an `<img>`
is inert, but the same value copied into a link is not. Nor an SVG data
URL: inert in an `<img>`, it runs script when opened as a document (a new
tab, an `<object>`), and this is exported as a general "safe image" check.

```ts
function safeImageSrc(raw: string | undefined | null): string | undefined;
```

### safeRel

*function*

`rel` for a link, hardened when it targets a new browsing context.
Without `noopener`, the opened page can reach back via `window.opener`.
A named target (`target="help"`) opens a new context too, the first time;
only `_blank` was hardened. Without a `rel` given, the result is
`undefined` exactly when the link stays in this page.

```ts
function safeRel(target?: string, rel?: string): string | undefined;
```

### safeUrl

*function*

Return the URL if it is safe to navigate to, otherwise `undefined`.

Relative URLs (`/about`, `./next`, `#section`) are allowed through — they
cannot carry a scheme, so they cannot be `javascript:`. With `hosts`, a
relative URL must resolve to a listed host like any other: it reaches the
page's own host, which is allowed only if that host is listed.

Every URL is resolved the way the browser will resolve it before anything
is checked, and the checks read the result. Deciding from the text was what
let `\\evil.example` through: it has no scheme, so it was returned as a
relative path — but browsers read `\` as `/` in http(s) URLs, and it
resolves to https://evil.example/. With one host allowlisted for `callApi`,
a hostile schema could post everything a user typed to any origin.

```ts
function safeUrl(raw: string | undefined | null, options?: SafeUrlOptions): string | undefined;
```

### SafeUrlOptions

*interface*

```ts
interface SafeUrlOptions {
    schemes?: readonly string[];
    hosts?: readonly string[];
}
```

### sameOptionValue

*function*

Whether a stored value refers to an option value. Compares the string forms
too, so a value saved as `"1"` by older versions still selects `{ value: 1 }`.

```ts
function sameOptionValue(a: unknown, b: unknown): boolean;
```

### SCHEMA_FORMAT_VERSION

*const*

The schema contract this version of the library reads.

```ts
const SCHEMA_FORMAT_VERSION = 1;
```

### SchemaIssue

*interface*

```ts
interface SchemaIssue {
    path: string;
    code: SchemaIssueCode;
    severity: 'error' | 'warning';
    message: string;
}
```

### SchemaIssueCode

*type*

Checking schema JSON before it is trusted.

A schema arrives from a database, an API or another user, and nothing
checked it: two fields sharing a name silently merged into one value (the
first one's `required` lost), a misspelt rule type (`"requird"`) validated
nothing, a field named `constructor` corrupted the form's state, and a
missing `fields` array crashed the renderer. These surfaced far from their
cause. `validateSchema` reports them where they are.

```ts
type SchemaIssueCode = 'not-an-object' | 'missing-fields' | 'field-shape' | 'too-deep' | 'duplicate-id' | 'duplicate-key' | 'reserved-key' | 'unknown-type' | 'unknown-rule' | 'unknown-operator' | 'unknown-action' | 'unknown-reference' | 'computed-cycle' | 'unsafe-pattern' | 'expression-syntax' | 'expression-xor' | 'expression-function' | 'expression-arguments' | 'expression-name';
```

### SchemaValidation

*interface*

```ts
interface SchemaValidation {
    valid: boolean;
    issues: SchemaIssue[];
}
```

### SectionScope

*interface*

The section of an embedded form that fields are rendering in.

An embedded form's fields hold their values in a record under the embed's
key — `{ billing: { street } }` — so the same section can be embedded twice
(billing and shipping) without the two copies sharing values. Inside one,
the renderer binds each field to its place in that record, evaluates its
conditions against the section's own fields, and prefixes its DOM id.

```ts
interface SectionScope {
    key: string;
    path: readonly string[];
    resolveRef: (ref: string) => string;
    locate: (ref: string) => {
        key: string;
        path: readonly string[];
    };
    idPrefix: string;
    domId: (ref: string) => string | undefined;
}
```

### setAllowedApiHosts

*function*

Allowlist hosts the `callApi` action may contact.

Empty means `callApi` is disabled, which is the default. The action posts
form values to a URL taken from the schema, so an unrestricted version lets
anyone who can author a schema exfiltrate what users type.

```ts
function setAllowedApiHosts(hosts: string[]): void;
```

### setExpressionEvaluator

*function*

Install the expression evaluator used by computed fields.

```ts
import { evaluateExpression } from '@kraftwizard/expressions';
import { setExpressionEvaluator } from '@kraftwizard/forms-core';
setExpressionEvaluator(evaluateExpression);
```

This is injected rather than bundled so that forms without computed fields
pay nothing for the parser.

```ts
function setExpressionEvaluator(evaluator: ExpressionEvaluator | null): void;
```

### setLocale

*function*

Set the process-wide default locale.

Prefer passing `locale` to `KraftFormProvider`, which scopes it to one form.
Note this does not touch `document`: mutating `documentElement.dir` from a
component is a side effect on the whole page, and the provider now sets
`dir` on its own root element instead.

```ts
function setLocale(localeCode: string): boolean;
```

### setPatternEngine

*function*

Run schema patterns on `next`, a linear-time engine, instead of the
built-in `RegExp`; `null` goes back to it. For a server checking
submissions against patterns other people wrote:

```ts
import { RE2 } from 're2-wasm';
setPatternEngine((source, flags) => new RE2(source, `${flags}u`));
```

Which patterns are used does not change: a pattern `patternProblem`
refuses checks nothing here either, so a server agrees with the browser.
A pattern the engine cannot compile (re2 has no lookarounds or
back-references) runs on `RegExp`, as before.

```ts
function setPatternEngine(next: PatternEngine | null): void;
```

### SharedPropertySupport

*interface*

Which shared properties apply to a type. Unset entries default from
`isInput`: inputs get all of them, display and structure types get none.

```ts
interface SharedPropertySupport {
    label?: boolean;
    placeholder?: boolean;
    helperText?: boolean;
    tooltip?: boolean;
    size?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
}
```

### SignatureProps

*interface*

```ts
interface SignatureProps {
    canvasWidth?: number;
    canvasHeight?: number;
    penColor?: string;
    penWidth?: number;
    backgroundColor?: string;
    allowTypedSignature?: boolean;
}
```

### SliderProps

*interface*

```ts
interface SliderProps {
    min?: number;
    max?: number;
    step?: number;
    showValue?: boolean;
    unit?: string;
}
```

### SlotProps

*interface*

```ts
interface SlotProps {
    name?: string;
    fallbackText?: string;
}
```

### StaticTextProps

*interface*

```ts
interface StaticTextProps {
    content?: string;
    html?: boolean;
    bold?: boolean;
}
```

### StripSensitiveOptions

*interface*

```ts
interface StripSensitiveOptions {
    types?: ValueTypeLookup;
    sections?: (key: string) => FieldDefinition[] | undefined;
}
```

### stripSensitiveValues

*function*

`values` without the values of sensitive fields, at any depth: a repeater's
sensitive columns from every row, a sensitive container's or embedded
form's fields whole. Keys no field holds are kept. `values` isn't changed.

```ts
function stripSensitiveValues(schema: Pick<FormSchema, 'fields'>, values: Record<string, unknown>, options?: StripSensitiveOptions): Record<string, unknown>;
```

### StyleNonceProvider

*function*

Gives the components beneath it the nonce for the `<style>` elements they
add, as `KraftFormProvider`'s `nonce` does — for a host that renders forms
inside its own tree, such as the builder. An inner `nonce` wins; unset,
the outer one is kept.

```ts
function StyleNonceProvider({ nonce, children }: {
    nonce?: string;
    children?: React__default.ReactNode;
}): React__default.JSX.Element;
```

### t

*function*

Get a translation by key (dot notation supported)

```ts
function t(key: string, params?: Record<string, string | number>, localeCode?: string): string;
```

### TableColumn

*type*

```ts
type TableColumn = TableColumnSpec;
```

### TableColumnGroup

*interface*

A header above the columns, across `span` of them.

```ts
interface TableColumnGroup {
    header: string;
    span?: number;
    rowSpan?: number;
}
```

### TableColumnSpec

*interface*

```ts
interface TableColumnSpec {
    id: string;
    header: string;
    type?: 'text' | 'number' | 'select' | 'checkbox' | 'date';
    width?: string;
    options?: Array<{
        value: string;
        label: string;
    }>;
    kind?: 'entry' | 'readOnly' | 'computed';
    expression?: string;
    required?: boolean;
    unit?: string;
    decimals?: number;
    total?: 'sum' | 'avg' | 'min' | 'max' | 'count';
}
```

### tableHeaderRows

*function*

A table's header rows, from `columnGroups`, with the columns each stands
above: spans read left to right, skipping columns a cell from the row above
still runs down. `paths` is the headers above each column, and `covered`
the columns whose own header a cell runs down over.

```ts
function tableHeaderRows(groups: unknown, columnCount: number): {
    rows: {
        header: string;
        span: number;
        rowSpan: number;
    }[][];
    paths: string[][];
    covered: boolean[];
};
```

### tableItemFields

*function*

The fields of a table's row, so its rows go through what a repeater's do:
computed per row, validated, recomputed on a server. A table of plain text
and number columns has none, and stays a value the store doesn't look into.

```ts
function tableItemFields(field: FieldDefinition): FieldDefinition[] | undefined;
```

### TableProps

*interface*

```ts
interface TableProps {
    columns?: TableColumnSpec[];
    minRows?: number;
    maxRows?: number;
    allowAdd?: boolean;
    allowDelete?: boolean;
    allowReorder?: boolean;
    fixedRows?: Array<Record<string, unknown>>;
    columnGroups?: TableColumnGroup[] | TableColumnGroup[][];
    totalLabel?: string;
}
```

### tableRows

*function*

The rows a table starts with: its fixed rows, or `minRows` blank ones.

```ts
function tableRows(props?: Record<string, unknown>): Row[];
```

### tableTotal

*function*

What a table's footer shows for a column; `null` with no readings. Blanks
count for nothing. `count` is how many cells are filled, in a column of any
type, so 0 is an answer; the others read numbers. A number column counts
only numbers, so `count` is what `avg` divides by.

```ts
function tableTotal(rows: unknown[], column: TableColumn): number | null;
```

### TagsProps

*interface*

```ts
interface TagsProps {
    maxTags?: number;
    delimiters?: string[];
    allowDuplicates?: boolean;
}
```

### testPattern

*function*

Whether `value` matches the schema pattern `source`: `undefined` when the
pattern is not used (see `compilePattern`), `false` for input longer
than `MAX_PATTERN_INPUT`.

```ts
function testPattern(source: string, value: string, flags?: string): boolean | undefined;
```

### TextareaProps

*interface*

```ts
interface TextareaProps {
    rows?: number;
    resize?: 'none' | 'vertical' | 'horizontal' | 'both';
}
```

### todayLocal

*function*

Today's calendar date as `YYYY-MM-DD`: here, or in the time zone a
`withToday` around the call names.

```ts
function todayLocal(): string;
```

### translateSchema

*function*

`schema` with its text in `locale`: each field's text props, option labels
and rule messages, and the form's title, description, header and footer. The same object
when nothing is translated, so a schema without translations is the
schema it was.

```ts
function translateSchema<T extends FormSchema>(schema: T, locale: string): T;
```

### TranslationDictionary

*interface*

Translation dictionary structure

```ts
interface TranslationDictionary {
    [key: string]: string | TranslationDictionary;
}
```

### translationFor

*function*

A schema's own text in other languages (`translations` on a field, and on
`settings` for the form): the form reads the entry for its locale, by its
exact tag, else its language, else any tag of that language, as locales
resolve. Text an entry doesn't give stays as written.

```ts
function translationFor<T>(table: Record<string, T> | undefined, locale: string): T | undefined;
```

### unregisterAction

*function*

Unregister a global custom action.

```ts
function unregisterAction(name: string): void;
```

### UrlProps

*interface*

```ts
interface UrlProps {
    protocol?: string;
}
```

### useChildConditions

*function*

How each of a container's children stands under its conditions right now:
whether it is visible, whether it is disabled, and the props a rule sets.

A container that lists its children itself — a wizard's step indicator, a
tab strip — needs this before it renders them. Visibility used to be
decided only inside each child's own renderer, which returns nothing for a
hidden child, so the wizard still listed a hidden "Business" step and Next
landed on a blank page; a step's label set by a rule was ignored too.

Evaluated exactly as the renderer evaluates each child, inside an embedded
form's section included.

```ts
function useChildConditions(children: readonly FieldDefinition[] | undefined): ConditionResult[];
```

### useDescendantHasError

*function*

Whether any field inside `container` currently shows an error, and the
submit count, so a container can reveal itself after a failed submit.

Without this, a required field inside a collapsed panel, an inactive tab
or a closed modal blocked submission while showing nothing: its error
rendered nowhere the user could see, and nothing moved focus to it.

```ts
function useDescendantHasError(container: FieldDefinition | undefined): {
    hasError: boolean;
    submitCount: number;
    firstErrorChild: number;
    childHasError: boolean[];
};
```

### useEditable

*function*

Whether the user may change a field, and the ARIA that says so.

`readOnly` was only ever an HTML attribute on text inputs. Browsers ignore
`readonly` on checkboxes and radios, and every custom widget (switch,
slider, chips, table rows, signature pad) ignored the prop outright — so a
"read only" consent box could be unticked. Components gate every change
through `canEdit`, and spread `editableProps` on their interactive root.

```ts
function useEditable({ disabled, readOnly }: {
    disabled?: boolean;
    readOnly?: boolean;
}): {
    canEdit: boolean;
    guard: <Args extends unknown[]>(handler: (...args: Args) => void) => (...args: Args) => void;
    editableProps: {
        readonly 'aria-readonly': true | undefined;
        readonly 'aria-disabled': true | undefined;
    };
};
```

### useField

*function*

A single field's state and handlers, for building a custom field.

`fieldRef` is the field's `id` or its `name`. Its value, error and touched
state are read and written under the key the form keeps them by — `name`,
falling back to `id` — as every other part of the library does. The hook
read and wrote `values[id]`, so for any named field the value never
arrived, and looking a field up by name threw.

```ts
function useField<T = unknown>(fieldRef: string): UseFieldReturn<T>;
```

### useFieldA11y

*function*

```ts
function useFieldA11y(field: Pick<FieldDefinition, 'id' | 'name'>, options?: FieldA11yOptions): FieldA11y;
```

### UseFieldReturn

*interface*

Field state returned by useField hook

```ts
interface UseFieldReturn<T = unknown> {
    value: T;
    setValue: (value: T) => void;
    error: string | undefined;
    touched: boolean;
    dirty: boolean;
    onBlur: () => void;
    inputProps: {
        value?: Exclude<T, null | undefined | boolean> | '';
        checked?: boolean;
        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
        onBlur: () => void;
        disabled?: boolean;
        readOnly?: boolean;
        required?: boolean;
        id: string;
        name: string;
        'aria-invalid'?: boolean;
        'aria-describedby'?: string;
    };
    field: FieldDefinition<T>;
    isSubmitting: boolean;
}
```

### useFormDirty

*function*

Hook to check if form is dirty

```ts
function useFormDirty(): boolean;
```

### useFormSchema

*function*

Hook to access form schema

```ts
function useFormSchema(): FormSchema;
```

### useFormState

*function*

Subscribe to a slice of form state, re-rendering only when it changes.

```tsx
const errors = useFormState((s) => s.errors);
```

For custom field components that need more than their own props, such as
a container validating a step. Import this rather than `zustand` directly:
the store is an implementation detail of `@kraftwizard/forms-core`, and a package
that imports it without declaring it breaks under strict installs (pnpm).

```ts
function useFormState<T>(selector: (state: FormStore) => T): T;
```

### useFormStore

*function*

Hook to access form store

```ts
function useFormStore(): FormStoreInstance;
```

### useFormSubmitting

*function*

Hook to check if form is submitting

```ts
function useFormSubmitting(): boolean;
```

### useFormValid

*function*

Hook to check if form is valid

```ts
function useFormValid(): boolean;
```

### useFormValue

*function*

Hook to get a specific form value.

Accepts either a field `name` or its `id`.

```ts
function useFormValue<T = unknown>(fieldRef: string): T;
```

### useFormValues

*function*

Hook to get all form values

```ts
function useFormValues(): Record<string, unknown>;
```

### useIsDesignMode

*function*

True when rendering inside the builder canvas.

```ts
function useIsDesignMode(): boolean;
```

### useKraftForm

*function*

Hook to access form state and actions
Provides the full form store API

The selectors are wrapped in `useShallow` because they build a fresh object
literal on every call. Without it zustand sees a new reference on every
store notification and re-renders the consumer on any change, however
unrelated.

```ts
function useKraftForm(): FormState & FormActions;
```

### useKraftFormContext

*function*

Hook to access KraftWizard context

```ts
function useKraftFormContext(): KraftFormContextValue;
```

### useLocale

*function*

The form's locale code, for `Intl` formatting.

```ts
function useLocale(): string;
```

### usePortalContainer

*function*

Where a component should portal popups: a node inside the form root, so
they inherit its theme. `undefined` outside a form (portal to <body>).

```ts
function usePortalContainer(): HTMLElement | undefined;
```

### useRemoteOptions

*function*

Options loaded from `optionsUrl`, mapped with `optionsMapping`.

The designer offered "External Data URL" and a field mapping for every
choice field, and nothing ever fetched them. When no URL is set this
returns the static options unchanged.

The URL goes through the form's fetch policy (see `security/fetch`): the
page's own origin, or a host in `allowedApiHosts`; never `javascript:` or
`data:`. Fields sharing a list (a country select in billing and shipping)
fetch it once while the response is fresh.

```ts
function useRemoteOptions(staticOptions: unknown, optionsUrl?: unknown, mapping?: RemoteOptionsMapping): {
    options: FieldOption[];
    loading: boolean;
    error: string | null;
};
```

### useRenderMode

*function*

```ts
function useRenderMode(): RenderModeContextValue;
```

### useRevealOnFailedSubmit

*function*

Run `reveal` once per failed submit when a field inside `container` has
an error — for a container to open, switch tab or change step.

Keyed on the submit *finishing*: `submitCount` rises when a submit starts,
before validation has set any errors, so reacting to it alone saw no
error and never revealed anything.

```ts
function useRevealOnFailedSubmit(container: FieldDefinition | undefined, reveal: (firstErrorChild: number) => void): {
    childHasError: boolean[];
    hasError: boolean;
};
```

### useSanitizer

*function*

Sanitizer from context, or `undefined` when none is configured.
Callers must fall back to escaping rather than injecting raw HTML.

```ts
function useSanitizer(): ((html: string) => string) | undefined;
```

### useSectionScope

*function*

The embedded-form section being rendered, or `null` at the form's top
level. A custom container that validates its children by key (as the
wizard validates a step) needs it to name them as the store does:
`${scope.key}.${key}` inside a section.

```ts
function useSectionScope(): SectionScope | null;
```

### useStyleNonce

*function*

The nonce for a `<style>` element a component adds; `undefined` when none was given.

```ts
function useStyleNonce(): string | undefined;
```

### useT

*function*

Translate UI text in the form's locale.

The locale was resolved into context (`locale` prop, else
`settings.locale`) and then read by nothing, so every component spoke
English regardless. `fallback` is returned when the key is missing from
every locale, which keeps a custom component readable before its strings
are registered.

```ts
function useT(): (key: string, fallback?: string, params?: Record<string, string | number>) => string;
```

### useTextDirection

*function*

Which way the form reads, for components that lay out or move by
direction — Radix primitives take it as `dir`, which they cannot read from
the `dir` attribute: tabs, menus and sliders stayed left to right in a
right-to-left form.

```ts
function useTextDirection(): 'ltr' | 'rtl';
```

### validateSchema

*function*

Check a schema's structure and references. Never throws.

```ts
const { valid, issues } = validateSchema(json);
if (!valid) console.error(issues);
```

```ts
function validateSchema(schema: unknown, options?: ValidateSchemaOptions): SchemaValidation;
```

### ValidateSchemaOptions

*interface*

```ts
interface ValidateSchemaOptions {
    registry?: {
        get(type: string): {
            ownsChildValues?: boolean;
        } | undefined;
        has(type: string): boolean;
    };
    expressions?: (schema: unknown) => SchemaIssue[];
}
```

### ValidationRule

*interface*

Validation rule

```ts
interface ValidationRule {
    type: ValidationType | string;
    message?: string;
    value?: unknown;
    flags?: string;
    validator?: string;
}
```

### ValidationType

*type*

Built-in validation types

```ts
type ValidationType = 'required' | 'minLength' | 'maxLength' | 'min' | 'max' | 'pattern' | 'email' | 'url' | 'phone' | 'minDate' | 'maxDate' | 'custom';
```

### ValidatorFunction

*type*

A custom validator, as `registerValidator` takes it: given the value, its
rule and all of the form's values, it returns the message to show, or
`undefined` when the value is valid.

```ts
type ValidatorFunction = (value: unknown, rule: ValidationRule, values: Record<string, unknown>) => string | undefined | Promise<string | undefined>;
```

### ValueFieldLookup

*interface*

The slice of a registry `walkValueFields` needs.

```ts
interface ValueFieldLookup {
    get(type: string): {
        ownsChildValues?: boolean;
    } | undefined;
}
```

### valueForKey

*function*

The original option value behind a Radix key.

```ts
function valueForKey(options: FieldOption[], key: string): FieldOption['value'] | undefined;
```

### ValueKind

*type*

The shape of value a type takes, as a submission carries it.

```ts
type ValueKind = 'string' | 'number' | 'boolean' | 'choice' | 'choices' | 'record' | 'records';
```

### ValueTypeLookup

*interface*

Field types by name: a registry, or any `{ get(type) }`.

```ts
interface ValueTypeLookup {
    get(type: string): ValueTypeShape | undefined;
}
```

### valueTypeOf

*function*

A type's shape: the built-in facts, with a registered descriptor's over them.

```ts
function valueTypeOf(type: string, types?: ValueTypeLookup): ValueTypeShape;
```

### ValueTypeShape

*interface*

What the rule needs to know of a field type.

```ts
interface ValueTypeShape {
    sensitive?: boolean;
    ownsChildValues?: boolean;
    sectionFields?: (field: FieldDefinition) => FieldDefinition[] | undefined;
}
```

### walkFields

*function*

Depth-first walk over a field tree, including layout containers.

```ts
function walkFields(fields: FieldDefinition[], visit: (field: FieldDefinition, path: number[]) => void, parentPath?: number[]): void;
```

### walkValueFields

*function*

Walk the fields that are form values, not merely every node in the tree.

Identical to `walkFields` except that it does not descend into a container
whose descriptor declares `ownsChildValues` (a repeater's children are its
item template, not form fields). Use it anywhere the question is "which
keys does this form hold" — seeding values, validation, step gating.

`ancestors` is the chain of containers around `field`, outermost first. A
field is on screen only while every one of them is, so anything deciding
visibility needs it.

```ts
function walkValueFields(fields: FieldDefinition[], registry: ValueFieldLookup, visit: (field: FieldDefinition, ancestors: readonly FieldDefinition[]) => void): void;
```

### WizardProps

*interface*

```ts
interface WizardProps extends HeadingLevelProps {
    showProgress?: boolean;
    allowSkip?: boolean;
    nextLabel?: string;
    prevLabel?: string;
    finishLabel?: string;
    validateOnStep?: boolean;
}
```

### WizardStepProps

*interface*

```ts
interface WizardStepProps extends HeadingLevelProps {
    description?: string;
}
```

## `@kraftwizard/forms-core/server`

### buildRefToKeyMap

*function*

Maps every way a schema can refer to a field — by `id` or by `name` — onto
its value key.

Conditional rules and computed expressions are authored against whichever
the author had to hand, so both must resolve. Names take precedence on
collision, since a name is explicit and an id is generated.

```ts
function buildRefToKeyMap(schema: Pick<FormSchema, 'fields'>): Map<string, string>;
```

### builtInValueTypes

*const*

What the built-in field types mean for values, without their components,
so a server knows them too. `@kraftwizard/forms-components` registers its types
with these very facts.

```ts
const builtInValueTypes: Readonly<Record<string, ValueTypeShape>>;
```

### compilePattern

*function*

`source` compiled once with `flags`, or `null` when it is invalid, could
backtrack exponentially, or has flags other than `isPatternFlags`'.

```ts
function compilePattern(source: string, flags?: string): RegExp | null;
```

### ComputedContext

*interface*

Expression context for computed fields

```ts
interface ComputedContext {
    values: Record<string, unknown>;
    field: {
        id: string;
        type: string;
    };
    resolveRef?: (ref: string) => string;
    pipes?: boolean;
}
```

### computedValue

*function*

What a field's `computed` spec gives for `values`, as the form computes it:
`onError` and `defaultValue` applied, `self` the field's own value. A
server re-checking a submission gets the value the browser showed.
`undefined` for a field without one, or when nothing could be computed
(no evaluator installed); `onError: 'throw'` throws.

```ts
function computedValue(field: Pick<FieldDefinition, 'id' | 'name' | 'type' | 'computed' | 'dependencies'>, values: Record<string, unknown>, resolveRef?: (ref: string) => string, key?: string, options?: {
    pipes?: boolean;
}): unknown;
```

### ConditionalRule

*interface*

Conditional logic rule

```ts
interface ConditionalRule {
    when: ConditionalWhen;
    then: ConditionalAction;
    else?: ConditionalAction;
}
```

### ConditionResult

*interface*

Result of condition evaluation

```ts
interface ConditionResult {
    visible: boolean;
    disabled: boolean;
    propsOverride?: Partial<FieldProps>;
    valueOverride?: unknown;
}
```

### DEFAULT_URL_SCHEMES

*const*

Schemes permitted by default.

```ts
const DEFAULT_URL_SCHEMES: readonly [
    "http",
    "https",
    "mailto",
    "tel"
];
```

### describePatternProblem

*function*

What to tell an author about a pattern that is not used.

```ts
function describePatternProblem(problem: PatternProblem): string;
```

### evaluateExpression

*function*

Evaluate an expression string with the given context.

This previously built a function with `new Function(...)` from a string
taken straight out of schema JSON — arbitrary code execution if that schema
came from a database, an API, or another user, and unusable under a
Content-Security-Policy without `unsafe-eval`. Evaluation now goes through
an installed evaluator; `@kraftwizard/expressions` parses to an AST and walks
it against an allowlist, with no path from a string to executable code.

```ts
function evaluateExpression(expression: string, context: ComputedContext): unknown;
```

### evaluateFieldConditions

*function*

Evaluate all conditions for a field and return the combined result.

Rules apply in order and a later rule wins. A `show` or `enable` rule with
no `else` also means "and otherwise not": the field starts hidden (or
disabled) and the rule reveals it. The designer writes exactly that — a
`then` and no `else` — and `show` used to set visibility to the value it
already had, so "Show Team size when plan is team" hid nothing. Several
such rules are alternatives: any one that holds shows the field. A `hide`
or `disable` rule leaves the field shown and enabled while unmet, which is
its inverse already, and an explicit `else` always decides for itself.

```ts
function evaluateFieldConditions(conditions: ConditionalRule[] | undefined, values: Record<string, unknown>, resolveRef?: RefResolver, initial?: {
    disabled?: boolean;
}): ConditionResult;
```

### ExpressionEvaluator

*type*

Signature of an expression evaluator.

Supplied by `@kraftwizard/expressions`, or by any other implementation the
host prefers.

```ts
type ExpressionEvaluator = (expression: string, context: {
    values: Record<string, unknown>;
    self?: unknown;
    extras?: Record<string, unknown>;
    pipes?: boolean;
}) => unknown;
```

### FieldDefinition

*interface*

Field definition - represents any form field or layout component

```ts
interface FieldDefinition<T = unknown, TType extends string = string> {
    id: string;
    name?: string;
    type: TType;
    label?: string;
    props?: FieldPropsFor<TType>;
    defaultValue?: T;
    validation?: ValidationRule[];
    conditions?: ConditionalRule[];
    computed?: ComputedSpec;
    dependencies?: string[];
    actions?: FieldActionsSpec;
    children?: FieldDefinition[];
    sensitive?: boolean;
    translations?: Record<string, FieldTranslation>;
    className?: string;
    style?: React.CSSProperties;
}
```

### FieldOption

*interface*

Option for select/radio/checkbox group

```ts
interface FieldOption {
    value: string | number | boolean;
    label: string;
    disabled?: boolean;
    group?: string;
    description?: string;
}
```

### FieldState

*interface*

A field as it stands for the current values: conditions applied on top of
its own props and its type's defaults.

```ts
interface FieldState {
    visible: boolean;
    disabled: boolean;
    props: Record<string, unknown>;
    propsOverride?: Partial<FieldProps>;
    valueOverride?: unknown;
}
```

### FormSchema

*interface*

Root form schema definition

```ts
interface FormSchema {
    $schema?: string;
    id: string;
    version: string;
    formatVersion?: number;
    title?: string;
    name?: string;
    description?: string;
    document?: FormDocument;
    fields: FieldDefinition[];
    settings?: FormSettings;
}
```

### getFieldKey

*function*

The key a field's value is stored and submitted under.

`id` is generated (`text-1738169400123`) and exists for selection and
drag-and-drop. Keying submissions by it produces payloads no backend can
consume, so `name` wins when present. The builder derives `name` from the
field label.

```ts
function getFieldKey(field: Pick<FieldDefinition, 'id' | 'name'>): string;
```

### hasExpressionEvaluator

*function*

Whether an evaluator has been installed.

```ts
function hasExpressionEvaluator(): boolean;
```

### isFieldList

*function*

Whether `value` is a list of field definitions, children included.

```ts
function isFieldList(value: unknown): value is FieldDefinition[];
```

### isFormSchema

*function*

Whether `value` has the shape of a form schema: an object with a field list.

```ts
function isFormSchema(value: unknown): value is FormSchema;
```

### isSensitiveField

*function*

Whether a field is marked sensitive, or of a sensitive type. Not its containers: see `stripSensitiveValues`.

```ts
function isSensitiveField(field: FieldDefinition, types?: ValueTypeLookup): boolean;
```

### MAX_PATTERN_INPUT

*const*

The longest input a schema pattern is tested against; longer input does not match.

```ts
const MAX_PATTERN_INPUT = 5000;
```

### migrateSchema

*function*

A copy of `schema` in the current contract, or `schema` itself when it
already is. `fromVersion` defaults to the schema's own `formatVersion`; a
schema without one is format 0.

```ts
function migrateSchema<T extends FormSchema>(schema: T, fromVersion?: number): T;
```

### normalizeOptions

*function*

Normalise author-written options. Schemas often use bare strings
(`['Red', 'Green']`); every component used to assume objects.

```ts
function normalizeOptions(options: unknown): FieldOption[];
```

### PatternEngine

*type*

A regular-expression engine that runs in linear time, such as re2-wasm.

```ts
type PatternEngine = (source: string, flags: string) => {
    test(value: string): boolean;
};
```

### patternProblem

*function*

Why `source` is not used as a schema pattern, or `null` when it is fine.

```ts
function patternProblem(source: string): PatternProblem | null;
```

### PatternProblem

*type*

Why a pattern is not used.

```ts
type PatternProblem = 'invalid' | 'too-long' | 'nested-quantifier' | 'overlapping-repeats' | 'large-repeat';
```

### RefResolver

*type*

Resolves a schema's reference to a field — which may be an `id` or a
`name` — to the key its value is stored under.

```ts
type RefResolver = (ref: string) => string;
```

### resolveFieldState

*function*

The one reading of a field's conditions that the renderer and the store
share.

They used to decide separately: the renderer merged `setProps` overrides
into what it drew, while the store validated the static props and looked
only at visibility. A condition that required a field put an asterisk on
screen and never validated; one that relaxed a required field still
blocked; one that disabled a required field left an error on a control
nobody could edit. Both now ask this.

```ts
function resolveFieldState(field: FieldDefinition, values: Record<string, unknown>, resolveRef?: RefResolver, descriptor?: DefaultsSource): FieldState;
```

### safeImageSrc

*function*

An image source safe to render: http(s), relative, or an inline raster
`data:image/*` URL (the image field's upload path). Never `javascript:`,
and never a `data:` URL of any other type — `data:text/html` in an `<img>`
is inert, but the same value copied into a link is not. Nor an SVG data
URL: inert in an `<img>`, it runs script when opened as a document (a new
tab, an `<object>`), and this is exported as a general "safe image" check.

```ts
function safeImageSrc(raw: string | undefined | null): string | undefined;
```

### safeRel

*function*

`rel` for a link, hardened when it targets a new browsing context.
Without `noopener`, the opened page can reach back via `window.opener`.
A named target (`target="help"`) opens a new context too, the first time;
only `_blank` was hardened. Without a `rel` given, the result is
`undefined` exactly when the link stays in this page.

```ts
function safeRel(target?: string, rel?: string): string | undefined;
```

### safeUrl

*function*

Return the URL if it is safe to navigate to, otherwise `undefined`.

Relative URLs (`/about`, `./next`, `#section`) are allowed through — they
cannot carry a scheme, so they cannot be `javascript:`. With `hosts`, a
relative URL must resolve to a listed host like any other: it reaches the
page's own host, which is allowed only if that host is listed.

Every URL is resolved the way the browser will resolve it before anything
is checked, and the checks read the result. Deciding from the text was what
let `\\evil.example` through: it has no scheme, so it was returned as a
relative path — but browsers read `\` as `/` in http(s) URLs, and it
resolves to https://evil.example/. With one host allowlisted for `callApi`,
a hostile schema could post everything a user typed to any origin.

```ts
function safeUrl(raw: string | undefined | null, options?: SafeUrlOptions): string | undefined;
```

### SCHEMA_FORMAT_VERSION

*const*

The schema contract this version of the library reads.

```ts
const SCHEMA_FORMAT_VERSION = 1;
```

### SchemaIssue

*interface*

```ts
interface SchemaIssue {
    path: string;
    code: SchemaIssueCode;
    severity: 'error' | 'warning';
    message: string;
}
```

### SchemaIssueCode

*type*

Checking schema JSON before it is trusted.

A schema arrives from a database, an API or another user, and nothing
checked it: two fields sharing a name silently merged into one value (the
first one's `required` lost), a misspelt rule type (`"requird"`) validated
nothing, a field named `constructor` corrupted the form's state, and a
missing `fields` array crashed the renderer. These surfaced far from their
cause. `validateSchema` reports them where they are.

```ts
type SchemaIssueCode = 'not-an-object' | 'missing-fields' | 'field-shape' | 'too-deep' | 'duplicate-id' | 'duplicate-key' | 'reserved-key' | 'unknown-type' | 'unknown-rule' | 'unknown-operator' | 'unknown-action' | 'unknown-reference' | 'computed-cycle' | 'unsafe-pattern' | 'expression-syntax' | 'expression-xor' | 'expression-function' | 'expression-arguments' | 'expression-name';
```

### SchemaValidation

*interface*

```ts
interface SchemaValidation {
    valid: boolean;
    issues: SchemaIssue[];
}
```

### setExpressionEvaluator

*function*

Install the expression evaluator used by computed fields.

```ts
import { evaluateExpression } from '@kraftwizard/expressions';
import { setExpressionEvaluator } from '@kraftwizard/forms-core';
setExpressionEvaluator(evaluateExpression);
```

This is injected rather than bundled so that forms without computed fields
pay nothing for the parser.

```ts
function setExpressionEvaluator(evaluator: ExpressionEvaluator | null): void;
```

### setPatternEngine

*function*

Run schema patterns on `next`, a linear-time engine, instead of the
built-in `RegExp`; `null` goes back to it. For a server checking
submissions against patterns other people wrote:

```ts
import { RE2 } from 're2-wasm';
setPatternEngine((source, flags) => new RE2(source, `${flags}u`));
```

Which patterns are used does not change: a pattern `patternProblem`
refuses checks nothing here either, so a server agrees with the browser.
A pattern the engine cannot compile (re2 has no lookarounds or
back-references) runs on `RegExp`, as before.

```ts
function setPatternEngine(next: PatternEngine | null): void;
```

### StripSensitiveOptions

*interface*

```ts
interface StripSensitiveOptions {
    types?: ValueTypeLookup;
    sections?: (key: string) => FieldDefinition[] | undefined;
}
```

### stripSensitiveValues

*function*

`values` without the values of sensitive fields, at any depth: a repeater's
sensitive columns from every row, a sensitive container's or embedded
form's fields whole. Keys no field holds are kept. `values` isn't changed.

```ts
function stripSensitiveValues(schema: Pick<FormSchema, 'fields'>, values: Record<string, unknown>, options?: StripSensitiveOptions): Record<string, unknown>;
```

### TableColumn

*type*

```ts
type TableColumn = TableColumnSpec;
```

### tableHeaderRows

*function*

A table's header rows, from `columnGroups`, with the columns each stands
above: spans read left to right, skipping columns a cell from the row above
still runs down. `paths` is the headers above each column, and `covered`
the columns whose own header a cell runs down over.

```ts
function tableHeaderRows(groups: unknown, columnCount: number): {
    rows: {
        header: string;
        span: number;
        rowSpan: number;
    }[][];
    paths: string[][];
    covered: boolean[];
};
```

### tableTotal

*function*

What a table's footer shows for a column; `null` with no readings. Blanks
count for nothing. `count` is how many cells are filled, in a column of any
type, so 0 is an answer; the others read numbers. A number column counts
only numbers, so `count` is what `avg` divides by.

```ts
function tableTotal(rows: unknown[], column: TableColumn): number | null;
```

### testPattern

*function*

Whether `value` matches the schema pattern `source`: `undefined` when the
pattern is not used (see `compilePattern`), `false` for input longer
than `MAX_PATTERN_INPUT`.

```ts
function testPattern(source: string, value: string, flags?: string): boolean | undefined;
```

### validateSchema

*function*

Check a schema's structure and references. Never throws.

```ts
const { valid, issues } = validateSchema(json);
if (!valid) console.error(issues);
```

```ts
function validateSchema(schema: unknown, options?: ValidateSchemaOptions): SchemaValidation;
```

### ValidateSchemaOptions

*interface*

```ts
interface ValidateSchemaOptions {
    registry?: {
        get(type: string): {
            ownsChildValues?: boolean;
        } | undefined;
        has(type: string): boolean;
    };
    expressions?: (schema: unknown) => SchemaIssue[];
}
```

### ValidationRule

*interface*

Validation rule

```ts
interface ValidationRule {
    type: ValidationType | string;
    message?: string;
    value?: unknown;
    flags?: string;
    validator?: string;
}
```

### ValueFieldLookup

*interface*

The slice of a registry `walkValueFields` needs.

```ts
interface ValueFieldLookup {
    get(type: string): {
        ownsChildValues?: boolean;
    } | undefined;
}
```

### ValueTypeLookup

*interface*

Field types by name: a registry, or any `{ get(type) }`.

```ts
interface ValueTypeLookup {
    get(type: string): ValueTypeShape | undefined;
}
```

### valueTypeOf

*function*

A type's shape: the built-in facts, with a registered descriptor's over them.

```ts
function valueTypeOf(type: string, types?: ValueTypeLookup): ValueTypeShape;
```

### ValueTypeShape

*interface*

What the rule needs to know of a field type.

```ts
interface ValueTypeShape {
    sensitive?: boolean;
    ownsChildValues?: boolean;
    sectionFields?: (field: FieldDefinition) => FieldDefinition[] | undefined;
}
```

### walkFields

*function*

Depth-first walk over a field tree, including layout containers.

```ts
function walkFields(fields: FieldDefinition[], visit: (field: FieldDefinition, path: number[]) => void, parentPath?: number[]): void;
```

### walkValueFields

*function*

Walk the fields that are form values, not merely every node in the tree.

Identical to `walkFields` except that it does not descend into a container
whose descriptor declares `ownsChildValues` (a repeater's children are its
item template, not form fields). Use it anywhere the question is "which
keys does this form hold" — seeding values, validation, step gating.

`ancestors` is the chain of containers around `field`, outermost first. A
field is on screen only while every one of them is, so anything deciding
visibility needs it.

```ts
function walkValueFields(fields: FieldDefinition[], registry: ValueFieldLookup, visit: (field: FieldDefinition, ancestors: readonly FieldDefinition[]) => void): void;
```

## `@kraftwizard/forms-core/server/validate`

### builtInTypeFacts

*const*

The built-in field types, by type.

```ts
const builtInTypeFacts: Readonly<Record<string, BuiltInTypeFacts>>;
```

### BuiltInTypeFacts

*interface*

```ts
interface BuiltInTypeFacts extends Pick<FieldTypeDescriptor, 'isInput' | 'aliases' | 'impliedRules'> {
    defaultValue?: unknown;
    kind?: ValueKind;
    choices?: 'one' | 'many';
    itemFields?: FieldTypeDescriptor['itemFields'];
}
```

### FormSchema

*interface*

Root form schema definition

```ts
interface FormSchema {
    $schema?: string;
    id: string;
    version: string;
    formatVersion?: number;
    title?: string;
    name?: string;
    description?: string;
    document?: FormDocument;
    fields: FieldDefinition[];
    settings?: FormSettings;
}
```

### fromFormData

*function*

Submitted `FormData` as the values the form held (F-14): the inverse of
`toFormData` from `@kraftwizard/forms-components`, for a server to pass to
`validateValues`. `FormData` holds only text and files, so a number came
back as `"3"`, a tick box as `"true"`, a list as JSON text, and each was
refused or misread. Each field's entry is read as its type's value:

- a number or a boolean from its text, a choice as its option's value, a
  list, a record or a repeater's items from JSON (a list may also be sent
  as one entry per item, as an HTML form sends it);
- a file field's files as `{ name, size, type, file }`, in a repeater's
  items too (`lines.0.doc`);
- a type core does not know, from JSON where its text is JSON.

Text that is not the value its type takes is kept as text, for
`validateValues` to refuse. Entries no field holds are left out.

```ts
function fromFormData(schema: Pick<FormSchema, 'fields'>, data: FormData): Record<string, unknown>;
```

### PatternEngine

*type*

A regular-expression engine that runs in linear time, such as re2-wasm.

```ts
type PatternEngine = (source: string, flags: string) => {
    test(value: string): boolean;
};
```

### setExpressionEvaluator

*function*

Install the expression evaluator used by computed fields.

```ts
import { evaluateExpression } from '@kraftwizard/expressions';
import { setExpressionEvaluator } from '@kraftwizard/forms-core';
setExpressionEvaluator(evaluateExpression);
```

This is injected rather than bundled so that forms without computed fields
pay nothing for the parser.

```ts
function setExpressionEvaluator(evaluator: ExpressionEvaluator | null): void;
```

### setPatternEngine

*function*

Run schema patterns on `next`, a linear-time engine, instead of the
built-in `RegExp`; `null` goes back to it. For a server checking
submissions against patterns other people wrote:

```ts
import { RE2 } from 're2-wasm';
setPatternEngine((source, flags) => new RE2(source, `${flags}u`));
```

Which patterns are used does not change: a pattern `patternProblem`
refuses checks nothing here either, so a server agrees with the browser.
A pattern the engine cannot compile (re2 has no lookarounds or
back-references) runs on `RegExp`, as before.

```ts
function setPatternEngine(next: PatternEngine | null): void;
```

### validateValues

*function*

Check submitted values the way the form does, and stricter where only a
request could differ.

It runs the form store the renderer runs — the same rules (required,
lengths, bounds, email, URL, pattern, phone, date limits, custom
validators), the same conditions deciding what is shown, and the same
computed values, computed again rather than taken from the request — then
submits. It always checks, whatever `settings.validateOnSubmit` says, and
on top it checks that each value has its type's shape and that a choice is
one of the field's options. A field that conditions hide is neither
checked nor kept, nor is a key no field holds, so `values` is what
`onSubmit` would have received. The browser's checks help people fill a
form in; this is the one an API can rely on.

It throws only when the server cannot check the form at all: the form has
computed fields and no expression evaluator is installed
(`setExpressionEvaluator`).

```ts
import { validateValues } from '@kraftwizard/forms-core/server/validate';

const result = await validateValues(form.schema, await req.json());
if (!result.valid) return Response.json({ errors: result.errors }, { status: 422 });
```

```ts
function validateValues(schema: FormSchema, values: Record<string, unknown>, options?: ValidateValuesOptions): Promise<ValuesValidation>;
```

### ValidateValuesOptions

*interface*

```ts
interface ValidateValuesOptions {
    registry?: FieldTypeRegistry;
    locale?: string;
    keepUnknownKeys?: boolean;
    timeZone?: string;
}
```

### ValueKind

*type*

The shape of value a type takes, as a submission carries it.

```ts
type ValueKind = 'string' | 'number' | 'boolean' | 'choice' | 'choices' | 'record' | 'records';
```

### ValuesValidation

*type*

The outcome of `validateValues`: the values the form would submit, or the
errors it would show, keyed as the renderer keys them — by field name, and
by item path inside a repeater (`lines.1.sku`). A request that is not a
form's values at all, or a schema that is not a valid form, is reported
under `_form`, with the schema's problems in `issues`.

```ts
type ValuesValidation = {
    valid: true;
    values: Record<string, unknown>;
    errors: Record<string, never>;
} | {
    valid: false;
    values?: undefined;
    errors: Record<string, string>;
    issues?: SchemaIssue[];
};
```

## `@kraftwizard/forms-core/locales`

### frenchLocale

*const*

Core's own strings in French: validation messages and the components'
labels. The designer's language menu offered French while nothing defined
it, so choosing it silently stayed in English.

```ts
const frenchLocale: LocaleConfig;
```

### registerShippedLocales

*function*

Register Spanish (`es`, `es-ES`) and French (`fr`, `fr-FR`), each unless
a locale is registered under that code already. Safe to call more than
once.

```ts
function registerShippedLocales(): void;
```

### spanishLocale

*const*

Core's own strings in Spanish: validation messages and the components' labels.

```ts
const spanishLocale: LocaleConfig;
```

# @kraftwizard/forms-core — public API

Every export, by entry point, with its signature. Generated from the built
declarations by `npm run api:report -- --update`; CI fails when the exports
or their signatures differ from this file, so a change to the public API is
a reviewed change here. Each line is a semver commitment.

## `@kraftwizard/forms-core`

243 exports.

| Export | Kind |
|---|---|
| `ActionContext` | interface |
| `ActionHandler` | type |
| `AlertProps` | interface |
| `BaseFieldProps` | interface |
| `BreadcrumbProps` | interface |
| `BuiltInTypeFacts` | interface |
| `ButtonProps` | interface |
| `CardProps` | interface |
| `CellProps` | interface |
| `CheckboxGroupProps` | interface |
| `ColorProps` | interface |
| `ComponentRegistryEntry` | interface |
| `ComputedContext` | interface |
| `ComputedSpec` | interface |
| `ConditionResult` | interface |
| `ConditionalAction` | interface |
| `ConditionalOperator` | type |
| `ConditionalRule` | interface |
| `ConditionalWhen` | interface |
| `ContainerProps` | interface |
| `CreateFormStoreOptions` | interface |
| `DEFAULT_URL_SCHEMES` | const |
| `DateRangeProps` | interface |
| `DateRangeValue` | interface |
| `DateTimeProps` | interface |
| `DecorateFieldArgs` | interface |
| `DividerProps` | interface |
| `EmbeddedFormProps` | interface |
| `ExpressionEvaluator` | type |
| `FieldA11y` | interface |
| `FieldA11yOptions` | interface |
| `FieldAction` | interface |
| `FieldActionSpec` | interface |
| `FieldActionType` | type |
| `FieldActionsSpec` | interface |
| `FieldCategory` | type |
| `FieldComponentProps` | interface |
| `FieldDefinition` | interface |
| `FieldGroupA11y` | interface |
| `FieldOption` | interface |
| `FieldProps` | type |
| `FieldPropsFor` | type |
| `FieldPropsMap` | interface |
| `FieldState` | interface |
| `FieldTranslation` | interface |
| `FieldType` | type |
| `FieldTypeDescriptor` | interface |
| `FieldTypeRegistry` | class |
| `FormActions` | interface |
| `FormDocument` | interface |
| `FormEventHandlers` | interface |
| `FormHandle` | interface |
| `FormRenderer` | const |
| `FormRendererProps` | interface |
| `FormSchema` | interface |
| `FormSection` | function |
| `FormSectionProps` | interface |
| `FormSettings` | interface |
| `FormState` | interface |
| `FormStepInfo` | interface |
| `FormStore` | type |
| `FormStoreInstance` | type |
| `FormTranslation` | interface |
| `HTMLProps` | interface |
| `HeaderCellProps` | interface |
| `HeadingLevelProps` | interface |
| `HeadingProps` | interface |
| `ImageProps` | interface |
| `KnownFieldType` | type |
| `KraftForm` | function |
| `KraftFormProps` | interface |
| `KraftFormProvider` | function |
| `KraftFormProviderProps` | interface |
| `LabelProps` | interface |
| `LocaleConfig` | interface |
| `MAX_PATTERN_INPUT` | const |
| `MatrixItem` | interface |
| `MatrixProps` | interface |
| `MenuItemSpec` | interface |
| `MenuProps` | interface |
| `ModalProps` | interface |
| `MultiSelectProps` | interface |
| `NumberFormatProps` | interface |
| `PanelProps` | interface |
| `PartialSubmission` | interface |
| `PatternEngine` | type |
| `PatternFormatProps` | interface |
| `PatternProblem` | type |
| `PhoneProps` | interface |
| `PlaceholderProps` | interface |
| `PortalContainerProvider` | function |
| `ProgressCircleProps` | interface |
| `ProgressProps` | interface |
| `PropertyKind` | type |
| `PropertySpec` | interface |
| `QRCodeProps` | interface |
| `RangeProps` | interface |
| `RangeValue` | interface |
| `RemoteOptionsMapping` | interface |
| `RenderMode` | type |
| `RenderModeContextValue` | interface |
| `RenderModeProvider` | function |
| `RenderModeProviderProps` | interface |
| `RepeaterProps` | interface |
| `RichTextProps` | interface |
| `RichTextToolbarButton` | type |
| `SCHEMA_FORMAT_VERSION` | const |
| `SafeUrlOptions` | interface |
| `SchemaIssue` | interface |
| `SchemaIssueCode` | type |
| `SchemaValidation` | interface |
| `SectionScope` | interface |
| `SharedPropertySupport` | interface |
| `SignatureProps` | interface |
| `SliderProps` | interface |
| `SlotProps` | interface |
| `StaticTextProps` | interface |
| `StripSensitiveOptions` | interface |
| `StyleNonceProvider` | function |
| `TableColumn` | type |
| `TableColumnGroup` | interface |
| `TableColumnSpec` | interface |
| `TableProps` | interface |
| `TagsProps` | interface |
| `TextareaProps` | interface |
| `TranslationDictionary` | interface |
| `UrlProps` | interface |
| `UseFieldReturn` | interface |
| `ValidateSchemaOptions` | interface |
| `ValidationRule` | interface |
| `ValidationType` | type |
| `ValidatorFunction` | type |
| `ValueFieldLookup` | interface |
| `ValueKind` | type |
| `ValueTypeLookup` | interface |
| `ValueTypeShape` | interface |
| `WizardProps` | interface |
| `WizardStepProps` | interface |
| `addDays` | function |
| `blankTableRow` | const |
| `buildRefToKeyMap` | function |
| `builtInTypeFacts` | const |
| `builtInValueTypes` | const |
| `compilePattern` | function |
| `componentRegistry` | const |
| `computedValue` | function |
| `createFormStore` | function |
| `dateBounds` | function |
| `defineField` | function |
| `describePatternProblem` | function |
| `evaluateExpression` | function |
| `evaluateFieldConditions` | function |
| `findOption` | function |
| `formatDate` | function |
| `formatDatePattern` | function |
| `formatLocalDate` | function |
| `formatLocalDateTime` | function |
| `formatNumber` | function |
| `getAllowedApiHosts` | function |
| `getAvailableLocales` | function |
| `getColumnSpan` | function |
| `getFieldGroupA11y` | function |
| `getFieldKey` | function |
| `getFieldStyleOverrides` | function |
| `getFieldWidthStyle` | function |
| `getLocale` | function |
| `getLocaleCode` | function |
| `getRegisteredActionNames` | function |
| `getRowStyle` | function |
| `getTextDirection` | function |
| `groupFieldsByRow` | function |
| `hasExpressionEvaluator` | function |
| `isExplicitRow` | function |
| `isFieldList` | function |
| `isFormSchema` | function |
| `isInputType` | function |
| `isPatternFlags` | const |
| `isSensitiveField` | function |
| `itemFieldPath` | function |
| `keyForValue` | function |
| `migrateSchema` | function |
| `normalizeOptions` | function |
| `optionKey` | const |
| `parseLocalDate` | function |
| `parseLocalDateTime` | function |
| `patternProblem` | function |
| `registerAction` | function |
| `registerFieldType` | function |
| `registerLocale` | function |
| `registerValidator` | function |
| `resolveDefaultValue` | function |
| `resolveFieldState` | function |
| `resolveLocale` | function |
| `safeImageSrc` | function |
| `safeRel` | function |
| `safeUrl` | function |
| `sameOptionValue` | function |
| `setAllowedApiHosts` | function |
| `setExpressionEvaluator` | function |
| `setLocale` | function |
| `setPatternEngine` | function |
| `stripSensitiveValues` | function |
| `t` | function |
| `tableHeaderRows` | function |
| `tableItemFields` | function |
| `tableRows` | function |
| `tableTotal` | function |
| `testPattern` | function |
| `todayLocal` | function |
| `translateSchema` | function |
| `translationFor` | function |
| `unregisterAction` | function |
| `useChildConditions` | function |
| `useDescendantHasError` | function |
| `useEditable` | function |
| `useField` | function |
| `useFieldA11y` | function |
| `useFormDirty` | function |
| `useFormSchema` | function |
| `useFormState` | function |
| `useFormStore` | function |
| `useFormSubmitting` | function |
| `useFormValid` | function |
| `useFormValue` | function |
| `useFormValues` | function |
| `useIsDesignMode` | function |
| `useKraftForm` | function |
| `useKraftFormContext` | function |
| `useLocale` | function |
| `usePortalContainer` | function |
| `useRemoteOptions` | function |
| `useRenderMode` | function |
| `useRevealOnFailedSubmit` | function |
| `useSanitizer` | function |
| `useSectionScope` | function |
| `useStyleNonce` | function |
| `useT` | function |
| `useTextDirection` | function |
| `validateSchema` | function |
| `valueForKey` | function |
| `valueTypeOf` | function |
| `walkFields` | function |
| `walkValueFields` | function |

<details><summary>Signatures</summary>

```ts
ActionContext: { data?: Record<string, unknown> | undefined; emptyValueOf?: ((ref: string) => unknown) | undefined; field: FieldDefinition<unknown, string>; fieldId: string; findElement?: ((ref: string) => HTMLElement | null) | undefined; getValue: (fieldId: string) => unknown; previousValue?: unknown; redacted?: (() => { values: Record<string, unknown>; sensitive: boolean; }) | undefined; registry?: ActionRegistry | undefined; resetForm: () => void; setError: (fieldId: string, error: string | undefined) => void; setValue: (fieldId: string, value: unknown) => void; submitForm: () => Promise<void>; validateField: (fieldId: string) => Promise<boolean>; value: unknown; values: Record<string, unknown> }
ActionHandler: (context: ActionContext) => void | Promise<void>
AlertProps: { alertType?: 'info' | 'success' | 'warning' | 'error' | undefined; content?: string | undefined; dismissible?: boolean | undefined }
BaseFieldProps: { accept?: string | undefined; alertType?: 'info' | 'success' | 'warning' | 'error' | undefined; alt?: string | undefined; autoComplete?: string | undefined; autoFocus?: boolean | undefined; backgroundColor?: string | undefined; className?: string | undefined; clearable?: boolean | undefined; color?: string | undefined; columnSpan?: number | undefined; content?: string | undefined; decimals?: number | undefined; disabled?: boolean | undefined; displayOnly?: boolean | undefined; helperText?: string | undefined; icon?: string | undefined; label?: string | undefined; max?: string | number | undefined; maxLength?: number | undefined; maxSize?: string | number | undefined; min?: string | number | undefined; minLength?: number | undefined; multiple?: boolean | undefined; options?: (string | FieldOption)[] | undefined; pattern?: string | undefined; placeholder?: string | undefined; readOnly?: boolean | undefined; required?: boolean | undefined; row?: number | undefined; searchable?: boolean | undefined; src?: string | undefined; step?: number | undefined; tabIndex?: number | undefined; unit?: string | undefined; width?: string | number | undefined }
BreadcrumbProps: { homeHref?: string | undefined; homeIcon?: string | undefined; items?: { label: string; href?: string; icon?: string; }[] | undefined; maxItems?: number | undefined; separator?: string | undefined; showHome?: boolean | undefined }
BuiltInTypeFacts: { aliases?: string[] | undefined; choices?: 'one' | 'many' | undefined; defaultValue?: unknown; impliedRules?: ((props: Record<string, unknown>) => ValidationRule[]) | undefined; isInput?: boolean | undefined; itemFields?: ((field: FieldDefinition) => FieldDefinition[] | undefined) | undefined; kind?: ValueKind | undefined }
ButtonProps: { buttonType?: 'button' | 'submit' | 'reset' | undefined; fullWidth?: boolean | undefined; size?: 'sm' | 'md' | 'lg' | undefined; variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | undefined }
CardProps: { bordered?: boolean | undefined; description?: string | undefined; headingLevel?: 2 | 3 | 4 | 5 | 6 | undefined; padded?: boolean | undefined; shadow?: boolean | undefined }
CellProps: { align?: 'left' | 'center' | 'right' | undefined; colSpan?: number | undefined; rowSpan?: number | undefined; valign?: 'top' | 'middle' | 'bottom' | undefined }
CheckboxGroupProps: { columns?: number | undefined; layout?: 'vertical' | 'horizontal' | 'grid' | undefined; showSelectAll?: boolean | undefined }
ColorProps: { format?: 'hex' | 'rgb' | 'hsl' | undefined; presetColors?: string[] | undefined; showInput?: boolean | undefined }
ComponentRegistryEntry: { component: React$1.ComponentType<FieldComponentProps<unknown, string>>; defaultProps?: Record<string, unknown> | undefined }
ComputedContext: { field: { id: string; type: string; }; pipes?: boolean | undefined; resolveRef?: ((ref: string) => string) | undefined; values: Record<string, unknown> }
ComputedSpec: { blankWhen?: string[] | undefined; defaultValue?: unknown; dependencies?: string[] | undefined; expression: string | ((context: ComputedContext) => unknown); onError?: 'default' | 'null' | 'throw' | undefined }
ConditionResult: { disabled: boolean; propsOverride?: Partial<BaseFieldProps> | undefined; valueOverride?: unknown; visible: boolean }
ConditionalAction: { action: 'show' | 'hide' | 'enable' | 'disable' | 'setValue' | 'setProps'; props?: Partial<BaseFieldProps> | undefined; target?: string | undefined; value?: unknown }
ConditionalOperator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'startsWith' | 'endsWith' | 'gt' | 'gte' | 'lt' | 'lte' | 'isEmpty' | 'isNotEmpty' | 'matches' | 'greaterThan' | 'lessThan' | 'greaterThanOrEquals' | 'lessThanOrEquals'
ConditionalRule: { else?: ConditionalAction | undefined; then: ConditionalAction; when: ConditionalWhen }
ConditionalWhen: { and?: ConditionalWhen[] | undefined; field: string; operator: ConditionalOperator; or?: ConditionalWhen[] | undefined; value?: unknown }
ContainerProps: { background?: string | undefined; border?: boolean | undefined; borderRadius?: boolean | undefined; gap?: 'sm' | 'md' | 'lg' | 'none' | 'xl' | undefined; layout?: 'row' | 'column' | undefined; margin?: 0 | 2 | 3 | 4 | 5 | 6 | 1 | 8 | undefined; padding?: 0 | 2 | 3 | 4 | 5 | 6 | 1 | 8 | undefined }
CreateFormStoreOptions: { from?: { getState: () => FormStore; } | undefined; initialValues?: Record<string, unknown> | undefined; locale?: string | (() => string | undefined) | undefined; onChange?: ((values: Record<string, unknown>) => void) | undefined; onError?: ((errors: Record<string, string>) => void) | undefined; onSubmit?: ((values: Record<string, unknown>) => void | Promise<unknown>) | undefined; registry?: FieldTypeRegistry | undefined; timeZone?: string | undefined; values?: Record<string, unknown> | undefined }
DEFAULT_URL_SCHEMES: readonly ['http', 'https', 'mailto', 'tel']
DateRangeProps: { maxDate?: string | undefined; minDate?: string | undefined; presets?: { label: string; days: number; }[] | undefined }
DateRangeValue: { end: string; start: string }
DateTimeProps: { dateFormat?: string | undefined; maxDate?: string | undefined; maxTime?: string | undefined; minDate?: string | undefined; minTime?: string | undefined; showSeconds?: boolean | undefined; timeFormat?: '12h' | '24h' | undefined }
DecorateFieldArgs: { field: FieldDefinition<unknown, string>; isContainer: boolean; path: number[]; rendered: React$1.ReactNode }
DividerProps: { color?: string | undefined; orientation?: 'vertical' | 'horizontal' | undefined; style?: 'solid' | 'dashed' | 'dotted' | undefined; thickness?: number | undefined }
EmbeddedFormProps: { formSchema?: FormSchema | undefined; formUrl?: string | undefined; inheritTheme?: boolean | undefined; showBorder?: boolean | undefined }
ExpressionEvaluator: (expression: string, context: { values: Record<string, unknown>; self?: unknown; extras?: Record<string, unknown>; pipes?: boolean; }) => unknown
FieldA11y: { errorId: string; errorProps: { id: string; role: 'alert'; }; helperId: string; helperProps: { id: string; }; inputId: string; inputProps: { id: string; name: string; required?: boolean; disabled?: boolean; readOnly?: boolean; 'aria-invalid'?: true; 'aria-required'?: true; 'aria-errormessage'?: string; 'aria-describedby'?: string; }; labelProps: { htmlFor: string; } }
FieldA11yOptions: { disabled?: boolean | undefined; error?: string | undefined; helperText?: string | undefined; readOnly?: boolean | undefined; required?: boolean | undefined; tip?: string | undefined }
FieldAction: { data?: Record<string, unknown> | undefined; debounce?: number | undefined; handler: string | ActionHandler; preventDefault?: boolean | undefined; stopPropagation?: boolean | undefined; type: FieldActionType }
FieldActionSpec: { debounce?: number | undefined; params?: Record<string, unknown> | undefined; type: string }
FieldActionType: 'onChange' | 'onBlur' | 'onFocus' | 'onDidMount' | 'onWillUnmount' | 'onValidate' | 'onClick' | 'onSubmit'
FieldActionsSpec: { onBlur?: FieldActionSpec[] | undefined; onChange?: FieldActionSpec[] | undefined; onClick?: FieldActionSpec[] | undefined; onFocus?: FieldActionSpec[] | undefined }
FieldCategory: 'field' | 'static' | 'structure' | 'template' | 'advanced'
FieldComponentProps: { children?: React$1.ReactNode; disabled?: boolean | undefined; error?: string | undefined; field: FieldDefinition<T, TType>; isSubmitting?: boolean | undefined; onBlur?: (() => void) | undefined; onChange: (value: T) => void; readOnly?: boolean | undefined; touched?: boolean | undefined; value: T }
FieldDefinition: { actions?: FieldActionsSpec | undefined; children?: FieldDefinition<unknown, string>[] | undefined; className?: string | undefined; computed?: ComputedSpec | undefined; conditions?: ConditionalRule[] | undefined; defaultValue?: T | undefined; dependencies?: string[] | undefined; id: string; label?: string | undefined; name?: string | undefined; props?: FieldPropsFor<TType> | undefined; sensitive?: boolean | undefined; style?: React$1.CSSProperties | undefined; translations?: Record<string, FieldTranslation> | undefined; type: TType; validation?: ValidationRule[] | undefined }
FieldGroupA11y: { aria-describedby?: string | undefined; aria-errormessage?: string | undefined; aria-invalid?: true | undefined; aria-labelledby?: string | undefined; aria-required?: true | undefined; role: 'group' }
FieldOption: { description?: string | undefined; disabled?: boolean | undefined; group?: string | undefined; label: string; value: string | number | boolean }
FieldProps: BaseFieldProps
FieldPropsFor: TType extends KnownFieldType ? BaseFieldProps & FieldPropsMap[TType] : BaseFieldProps
FieldPropsMap: { alert: AlertProps; breadcrumb: BreadcrumbProps; button: ButtonProps; card: CardProps; cell: CellProps; checkboxGroup: CheckboxGroupProps; color: ColorProps; container: ContainerProps; dateRange: DateRangeProps; datetime: DateTimeProps; divider: DividerProps; embeddedForm: EmbeddedFormProps; headerCell: HeaderCellProps; heading: HeadingProps; html: HTMLProps; image: ImageProps; label: LabelProps; matrix: MatrixProps; menu: MenuProps; modal: ModalProps; modalLayout: ModalProps; multiselect: MultiSelectProps; numberFormat: NumberFormatProps; panel: PanelProps; patternFormat: PatternFormatProps; phone: PhoneProps; placeholder: PlaceholderProps; progress: ProgressProps; progressCircle: ProgressCircleProps; qrcode: QRCodeProps; range: RangeProps; repeater: RepeaterProps; reset: ButtonProps; richtext: RichTextProps; signature: SignatureProps; slider: SliderProps; slot: SlotProps; staticText: StaticTextProps; table: TableProps; tags: TagsProps; textarea: TextareaProps; url: UrlProps; wizard: WizardProps; wizardStep: WizardStepProps }
FieldState: { disabled: boolean; props: Record<string, unknown>; propsOverride?: Partial<BaseFieldProps> | undefined; valueOverride?: unknown; visible: boolean }
FieldTranslation: { helperText?: string | undefined; label?: string | undefined; messages?: Record<string, string> | undefined; options?: Record<string, string> | undefined; placeholder?: string | undefined; tooltip?: string | undefined }
FieldType: 'number' | 'button' | 'alert' | 'textarea' | 'matrix' | 'divider' | 'staticText' | 'html' | 'heading' | 'checkboxGroup' | 'image' | 'phone' | 'url' | 'slider' | 'label' | 'panel' | 'tags' | 'breadcrumb' | 'richtext' | 'multiselect' | 'datetime' | 'wizard' | 'wizardStep' | 'text' | 'email' | 'password' | 'search' | 'select' | 'radio' | 'checkbox' | 'switch' | 'autocomplete' | 'date' | 'time' | 'calendar' | 'file' | 'rating' | 'tabs' | 'spacer' | 'tooltip' | 'custom'
FieldTypeDescriptor: { a11yFixture?: Record<string, unknown> | undefined; aliases?: string[] | undefined; allowedChildTypes?: string[] | undefined; allowedParentTypes?: string[] | undefined; category?: FieldCategory | undefined; component: React$1.ComponentType<FieldComponentProps<TValue, TType>>; defaultProps?: Record<string, unknown> | undefined; defaultValue?: TValue | ((props: Record<string, unknown>, field?: FieldDefinition) => TValue) | undefined; formatValue?: ((value: TValue, field: FieldDefinition, locale?: string) => string) | undefined; icon?: string | undefined; impliedRules?: ((props: Record<string, unknown>) => ValidationRule[]) | undefined; isContainer?: boolean | undefined; isEmpty?: ((value: unknown, field: FieldDefinition) => boolean) | undefined; isInput?: boolean | undefined; itemFields?: ((field: FieldDefinition) => FieldDefinition[] | undefined) | undefined; label: string; labelPlacement?: 'above' | 'inline' | undefined; ownsChildLayout?: boolean | undefined; ownsChildValues?: boolean | undefined; palette?: boolean | undefined; properties?: PropertySpec[] | undefined; sectionFields?: ((field: FieldDefinition) => FieldDefinition[] | undefined) | undefined; sensitive?: boolean | undefined; starterChildren?: ((props: Record<string, unknown>) => Array<{ type: string; props?: Record<string, unknown>; }>) | undefined; submitsForm?: ((props: Record<string, unknown>) => boolean) | undefined; supports?: SharedPropertySupport | undefined; type: TType }
FieldTypeRegistry: new () { clear: () => void; get: (type: string) => FieldTypeDescriptor | undefined; getByCategory: (category: FieldCategory) => FieldTypeDescriptor[]; getDescriptors: () => FieldTypeDescriptor[]; getTypes: () => string[]; getVersion: () => number; has: (type: string) => boolean; register: <TValue = unknown, TType extends string = string>(descriptor: FieldTypeDescriptor<TValue, TType>) => void; subscribe: (listener: () => void) => () => void; unregister: (type: string) => boolean }
FormActions: { clearErrors: () => void; conditionValues: () => Record<string, unknown>; getPartialValues: () => Record<string, unknown>; registerSection: (containerKey: string, fields: FieldDefinition[]) => void; remapItems: (containerKey: string, order: number[]) => void; reset: (values?: Record<string, unknown>) => void; setError: (fieldId: string, error: string | undefined) => void; setErrors: (errors: Record<string, string | undefined>) => void; setTouched: (fieldId: string, touched?: boolean) => void; setValue: (fieldId: string, value: unknown) => void; setValues: (values: Record<string, unknown>) => void; submit: () => Promise<void>; validateField: (fieldId: string) => Promise<boolean>; validateForm: () => Promise<boolean>; visibleErrorCount: () => number }
FormDocument: { footer?: string | undefined; header?: string | undefined; issued?: string | undefined; number?: string | undefined; revision?: string | undefined }
FormEventHandlers: { onChange?: ((values: Record<string, unknown>) => void) | undefined; onError?: ((errors: Record<string, string>) => void) | undefined; onFieldBlur?: ((key: string) => void) | undefined; onFieldFocus?: ((key: string) => void) | undefined; onPartial?: ((partial: PartialSubmission) => void) | undefined; onRenderError?: ((error: unknown, field?: FieldDefinition) => void) | undefined; onStepChange?: ((from: FormStepInfo, to: FormStepInfo) => void) | undefined; onSubmit?: ((values: Record<string, unknown>) => void | Promise<unknown>) | undefined }
FormHandle: { getValues: () => Record<string, unknown>; reset: (values?: Record<string, unknown>) => void; setErrors: (errors: Record<string, string | undefined>) => void; setValues: (values: Record<string, unknown>) => void; submit: () => Promise<void>; validate: () => Promise<boolean> }
FormRenderer: React$1.NamedExoticComponent<FormRendererProps>
FormRendererProps: { afterFields?: React$1.ReactNode; asForm?: boolean | undefined; beforeFields?: React$1.ReactNode; className?: string | undefined; fields?: FieldDefinition<unknown, string>[] | undefined; onSubmit?: ((e: React__default.FormEvent) => void) | undefined; submitLabel?: string | boolean | undefined }
FormSchema: { $schema?: string | undefined; description?: string | undefined; document?: FormDocument | undefined; fields: FieldDefinition<unknown, string>[]; formatVersion?: number | undefined; id: string; name?: string | undefined; settings?: FormSettings | undefined; title?: string | undefined; version: string }
FormSection: ({ field, fields }: FormSectionProps) => React__default.JSX.Element
FormSectionProps: { field: FieldDefinition<unknown, string>; fields: FieldDefinition<unknown, string>[] }
FormSettings: { direction?: 'ltr' | 'rtl' | undefined; expressionPipes?: boolean | undefined; locale?: string | undefined; partialSubmissions?: boolean | undefined; submitHiddenFields?: boolean | undefined; theme?: string | Record<string, string> | undefined; translations?: Record<string, FormTranslation> | undefined; validateOnBlur?: boolean | undefined; validateOnChange?: boolean | undefined; validateOnSubmit?: boolean | undefined }
FormState: { dirty: Record<string, boolean>; errors: Record<string, string | undefined>; isDirty: boolean; isSubmitting: boolean; isValid: boolean; isValidating: boolean; submitCount: number; submitError?: string | undefined; touched: Record<string, boolean>; values: Record<string, unknown> }
FormStepInfo: { id: string; index: number; label: string; wizard: string }
FormStore: FormState & FormActions
FormStoreInstance: { (): FormStore; <U>(selector: (state: FormStore) => U): U; <U>(selector: (state: FormStore) => U, equalityFn: (a: U, b: U) => boolean): U; } & Omit<zustand.StoreApi<FormStore>, 'subscribe'> & { subscribe: { (listener: (selectedState: FormStore, previousSelectedState: FormStore) => void): () => void; <U>(selector: (state: FormStore) => U, listener: (selectedState: U, previousSelectedState: U) => void, options?: { equalityFn?: ((a: U, b: U) => boolean) | undefined; fireImmediately?: boolean; } | undefined): () => void; }; }
FormTranslation: { description?: string | undefined; footer?: string | undefined; header?: string | undefined; title?: string | undefined }
HTMLProps: { content?: string | undefined }
HeaderCellProps: { align?: 'left' | 'center' | 'right' | undefined; colSpan?: number | undefined; rowSpan?: number | undefined; sortDirection?: 'asc' | 'desc' | null | undefined; sortable?: boolean | undefined }
HeadingLevelProps: { headingLevel?: 2 | 3 | 4 | 5 | 6 | undefined }
HeadingProps: { level?: 2 | 3 | 4 | 5 | 6 | 1 | undefined }
ImageProps: { alt?: string | undefined; caption?: string | undefined; height?: string | number | undefined; objectFit?: 'none' | 'contain' | 'cover' | 'fill' | 'scale-down' | undefined; src?: string | undefined; width?: string | number | undefined }
KnownFieldType: 'button' | 'reset' | 'alert' | 'textarea' | 'matrix' | 'table' | 'progress' | 'progressCircle' | 'divider' | 'staticText' | 'html' | 'heading' | 'cell' | 'slot' | 'modal' | 'modalLayout' | 'qrcode' | 'checkboxGroup' | 'color' | 'signature' | 'range' | 'numberFormat' | 'patternFormat' | 'image' | 'phone' | 'url' | 'slider' | 'card' | 'label' | 'panel' | 'tags' | 'breadcrumb' | 'placeholder' | 'embeddedForm' | 'headerCell' | 'container' | 'menu' | 'richtext' | 'multiselect' | 'repeater' | 'dateRange' | 'datetime' | 'wizard' | 'wizardStep'
KraftForm: ({ className, asForm, onSubmit, submitLabel, beforeFields, afterFields, children, ...providerProps }: KraftFormProps) => React$1.JSX.Element
KraftFormProps: { actions?: Record<string, ActionHandler> | undefined; afterFields?: React$1.ReactNode; allowedApiHosts?: string[] | undefined; asForm?: boolean | undefined; beforeFields?: React$1.ReactNode; children?: React$1.ReactNode; className?: string | undefined; colorScheme?: 'light' | 'dark' | undefined; debug?: boolean | undefined; fetchCacheTtl?: number | undefined; fetcher?: ((url: string) => Promise<unknown>) | undefined; formRef?: React$1.Ref<FormHandle> | undefined; handlers?: FormEventHandlers | undefined; idPrefix?: string | undefined; initialValues?: Record<string, unknown> | undefined; locale?: string | undefined; nonce?: string | undefined; onSubmit?: ((values: Record<string, unknown>) => void | Promise<unknown>) | undefined; partialDebounceMs?: number | undefined; rootClassName?: string | undefined; sanitize?: ((html: string) => string) | undefined; schema: FormSchema; submitLabel?: string | boolean | undefined; theme?: string | Record<string, string> | undefined; trustSchemaStyles?: boolean | undefined }
KraftFormProvider: ({ schema: schemaProp, initialValues, formRef, idPrefix: idPrefixProp, handlers, theme, locale: localeProp, debug, colorScheme, sanitize, trustSchemaStyles, actions, allowedApiHosts, fetcher, fetchCacheTtl, rootClassName, nonce, partialDebounceMs, children, }: KraftFormProviderProps) => React__default.JSX.Element
KraftFormProviderProps: { actions?: Record<string, ActionHandler> | undefined; allowedApiHosts?: string[] | undefined; children?: React$1.ReactNode; colorScheme?: 'light' | 'dark' | undefined; debug?: boolean | undefined; fetchCacheTtl?: number | undefined; fetcher?: ((url: string) => Promise<unknown>) | undefined; formRef?: React$1.Ref<FormHandle> | undefined; handlers?: FormEventHandlers | undefined; idPrefix?: string | undefined; initialValues?: Record<string, unknown> | undefined; locale?: string | undefined; nonce?: string | undefined; partialDebounceMs?: number | undefined; rootClassName?: string | undefined; sanitize?: ((html: string) => string) | undefined; schema: FormSchema; theme?: string | Record<string, string> | undefined; trustSchemaStyles?: boolean | undefined }
LabelProps: { htmlFor?: string | undefined }
LocaleConfig: { code: string; dateFormat: string; direction: 'ltr' | 'rtl'; name: string; numberFormat: { decimalSeparator: string; thousandsSeparator: string; currencySymbol: string; currencyPosition: 'before' | 'after'; }; timeFormat: string; translations: TranslationDictionary }
MAX_PATTERN_INPUT: 5000
MatrixItem: { label: string; value: string }
MatrixProps: { columns?: (string | MatrixItem)[] | undefined; inputType?: 'number' | 'text' | 'select' | 'radio' | 'checkbox' | undefined; rows?: (string | MatrixItem)[] | undefined; selectOptions?: { value: string; label: string; }[] | undefined }
MenuItemSpec: { children?: MenuItemSpec[] | undefined; disabled?: boolean | undefined; divider?: boolean | undefined; href?: string | undefined; icon?: string | undefined; label: string; value?: string | undefined }
MenuProps: { icon?: string | undefined; items?: MenuItemSpec[] | undefined; placement?: 'left' | 'right' | 'top' | 'bottom' | undefined; triggerLabel?: string | undefined }
ModalProps: { closeOnEscape?: boolean | undefined; closeOnOverlayClick?: boolean | undefined; defaultOpen?: boolean | undefined; description?: string | undefined; showCloseButton?: boolean | undefined; size?: 'sm' | 'md' | 'lg' | 'xl' | 'full' | undefined; title?: string | undefined; triggerLabel?: string | undefined }
MultiSelectProps: { chipVariant?: 'outline' | 'default' | 'filled' | undefined; clearable?: boolean | undefined; maxSelections?: number | undefined; searchable?: boolean | undefined; showSelectAll?: boolean | undefined }
NumberFormatProps: { currency?: string | undefined; currencyDisplay?: 'symbol' | 'code' | 'name' | undefined; decimalPlaces?: number | undefined; format?: 'custom' | 'decimal' | 'integer' | 'currency' | 'percentage' | undefined; locale?: string | undefined; prefix?: string | undefined; suffix?: string | undefined; thousandSeparator?: boolean | undefined }
PanelProps: { collapsible?: boolean | undefined; defaultOpen?: boolean | undefined; headingLevel?: 2 | 3 | 4 | 5 | 6 | undefined }
PartialSubmission: { currentStep: FormStepInfo | null; furthestStep: FormStepInfo | null; values: Record<string, unknown> }
PatternEngine: (source: string, flags: string) => { test(value: string): boolean; }
PatternFormatProps: { accept?: 'digits' | 'alphanumeric' | undefined; allowEmptyFormatting?: boolean | undefined; format?: string | undefined; mask?: string | undefined; patternChar?: string | undefined }
PatternProblem: 'invalid' | 'too-long' | 'nested-quantifier' | 'overlapping-repeats' | 'large-repeat'
PhoneProps: { countryCode?: string | undefined }
PlaceholderProps: { animated?: boolean | undefined; cols?: number | undefined; height?: string | number | undefined; lines?: number | undefined; rows?: number | undefined; type?: 'table' | 'image' | 'card' | 'text' | 'graph' | 'avatar' | undefined; width?: string | number | undefined }
PortalContainerProvider: ({ node, children }: { node: HTMLElement | null; children?: React__default.ReactNode; }) => React__default.JSX.Element
ProgressCircleProps: { animated?: boolean | undefined; color?: string | undefined; max?: number | undefined; showValue?: boolean | undefined; size?: number | undefined; strokeWidth?: number | undefined; trackColor?: string | undefined; valueFormat?: 'percentage' | 'value' | 'fraction' | undefined }
ProgressProps: { color?: 'blue' | 'green' | 'yellow' | 'red' | 'purple' | (string & Record<never, never>) | undefined; max?: number | undefined; showValue?: boolean | undefined; size?: 'sm' | 'md' | 'lg' | undefined; variant?: 'line' | 'circle' | undefined }
PropertyKind: 'number' | 'boolean' | 'records' | 'textarea' | 'matrix' | 'color' | 'options' | 'text' | 'select' | 'date' | 'list' | 'tableColumns' | 'tableRows' | 'tableGroups' | 'childItems' | 'childIndex' | 'json'
PropertySpec: { childType?: string | undefined; choices?: { value: string | number | boolean; label: string; }[] | undefined; group?: string | undefined; hint?: string | undefined; itemFields?: { key: string; label: string; kind?: 'text' | 'number' | 'boolean'; }[] | undefined; key: string; kind: PropertyKind; label: string; max?: number | undefined; min?: number | undefined; placeholder?: string | undefined; showWhen?: ((props: Record<string, unknown>) => boolean) | undefined; step?: number | undefined }
QRCodeProps: { downloadable?: boolean | undefined; level?: 'L' | 'M' | 'Q' | 'H' | undefined; size?: number | undefined }
RangeProps: { max?: number | undefined; min?: number | undefined; showInputs?: boolean | undefined; showLabels?: boolean | undefined; step?: number | undefined }
RangeValue: { max: number; min: number }
RemoteOptionsMapping: { itemsPath?: string | undefined; labelField?: string | undefined; valueField?: string | undefined }
RenderMode: 'runtime' | 'design' | 'preview'
RenderModeContextValue: { decorateField?: ((args: DecorateFieldArgs) => ReactNode) | undefined; mode: RenderMode; sanitize?: ((html: string) => string) | undefined }
RenderModeProvider: ({ children, mode, decorateField, sanitize, }: RenderModeProviderProps) => React$1.JSX.Element
RenderModeProviderProps: { children?: React$1.ReactNode; decorateField?: ((args: DecorateFieldArgs) => ReactNode) | undefined; mode: RenderMode; sanitize?: ((html: string) => string) | undefined }
RepeaterProps: { addLabel?: string | undefined; collapsible?: boolean | undefined; defaultCollapsed?: boolean | undefined; fields?: FieldDefinition<unknown, string>[] | undefined; itemLabel?: string | undefined; maxItems?: number | undefined; minItems?: number | undefined; removeLabel?: string | undefined }
RichTextProps: { maxHeight?: number | undefined; minHeight?: number | undefined; toolbar?: RichTextToolbarButton[] | undefined }
RichTextToolbarButton: 'divider' | 'heading' | 'image' | 'code' | 'list' | 'bold' | 'italic' | 'underline' | 'strike' | 'orderedList' | 'link' | 'quote' | 'undo' | 'redo'
SCHEMA_FORMAT_VERSION: 1
SafeUrlOptions: { hosts?: readonly string[] | undefined; schemes?: readonly string[] | undefined }
SchemaIssue: { code: SchemaIssueCode; message: string; path: string; severity: 'warning' | 'error' }
SchemaIssueCode: 'not-an-object' | 'missing-fields' | 'field-shape' | 'too-deep' | 'duplicate-id' | 'duplicate-key' | 'reserved-key' | 'unknown-type' | 'unknown-rule' | 'unknown-operator' | 'unknown-action' | 'unknown-reference' | 'computed-cycle' | 'unsafe-pattern' | 'expression-syntax' | 'expression-xor' | 'expression-function' | 'expression-arguments' | 'expression-name'
SchemaValidation: { issues: SchemaIssue[]; valid: boolean }
SectionScope: { domId: (ref: string) => string | undefined; idPrefix: string; key: string; locate: (ref: string) => { key: string; path: readonly string[]; }; path: readonly string[]; resolveRef: (ref: string) => string }
SharedPropertySupport: { disabled?: boolean | undefined; helperText?: boolean | undefined; label?: boolean | undefined; placeholder?: boolean | undefined; readOnly?: boolean | undefined; size?: boolean | undefined; tooltip?: boolean | undefined }
SignatureProps: { allowTypedSignature?: boolean | undefined; backgroundColor?: string | undefined; canvasHeight?: number | undefined; canvasWidth?: number | undefined; penColor?: string | undefined; penWidth?: number | undefined }
SliderProps: { max?: number | undefined; min?: number | undefined; showValue?: boolean | undefined; step?: number | undefined; unit?: string | undefined }
SlotProps: { fallbackText?: string | undefined; name?: string | undefined }
StaticTextProps: { bold?: boolean | undefined; content?: string | undefined; html?: boolean | undefined }
StripSensitiveOptions: { sections?: ((key: string) => FieldDefinition[] | undefined) | undefined; types?: ValueTypeLookup | undefined }
StyleNonceProvider: ({ nonce, children }: { nonce?: string; children?: React__default.ReactNode; }) => React__default.JSX.Element
TableColumn: TableColumnSpec
TableColumnGroup: { header: string; rowSpan?: number | undefined; span?: number | undefined }
TableColumnSpec: { decimals?: number | undefined; expression?: string | undefined; header: string; id: string; kind?: 'readOnly' | 'entry' | 'computed' | undefined; options?: { value: string; label: string; }[] | undefined; required?: boolean | undefined; total?: 'min' | 'max' | 'sum' | 'avg' | 'count' | undefined; type?: 'number' | 'text' | 'select' | 'checkbox' | 'date' | undefined; unit?: string | undefined; width?: string | undefined }
TableProps: { allowAdd?: boolean | undefined; allowDelete?: boolean | undefined; allowReorder?: boolean | undefined; columnGroups?: TableColumnGroup[] | TableColumnGroup[][] | undefined; columns?: TableColumnSpec[] | undefined; fixedRows?: Record<string, unknown>[] | undefined; maxRows?: number | undefined; minRows?: number | undefined; totalLabel?: string | undefined }
TagsProps: { allowDuplicates?: boolean | undefined; delimiters?: string[] | undefined; maxTags?: number | undefined }
TextareaProps: { resize?: 'vertical' | 'horizontal' | 'none' | 'both' | undefined; rows?: number | undefined }
TranslationDictionary: {  }
UrlProps: { protocol?: string | undefined }
UseFieldReturn: { dirty: boolean; error: string | undefined; field: FieldDefinition<T, string>; inputProps: { value?: Exclude<T, null | undefined | boolean> | ''; checked?: boolean; onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void; onBlur: () => void; disabled?: boolean; readOnly?: boolean; required?: boolean; id: string; name: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string; }; isSubmitting: boolean; onBlur: () => void; setValue: (value: T) => void; touched: boolean; value: T }
ValidateSchemaOptions: { expressions?: ((schema: unknown) => SchemaIssue[]) | undefined; registry?: { get(type: string): { ownsChildValues?: boolean; } | undefined; has(type: string): boolean; } | undefined }
ValidationRule: { flags?: string | undefined; message?: string | undefined; type: string; validator?: string | undefined; value?: unknown }
ValidationType: 'phone' | 'url' | 'required' | 'min' | 'max' | 'minLength' | 'maxLength' | 'pattern' | 'email' | 'custom' | 'minDate' | 'maxDate'
ValidatorFunction: (value: unknown, rule: ValidationRule, values: Record<string, unknown>) => string | undefined | Promise<string | undefined>
ValueFieldLookup: { get: (type: string) => { ownsChildValues?: boolean; } | undefined }
ValueKind: 'string' | 'number' | 'boolean' | 'choice' | 'choices' | 'record' | 'records'
ValueTypeLookup: { get: (type: string) => ValueTypeShape | undefined }
ValueTypeShape: { ownsChildValues?: boolean | undefined; sectionFields?: ((field: FieldDefinition) => FieldDefinition[] | undefined) | undefined; sensitive?: boolean | undefined }
WizardProps: { allowSkip?: boolean | undefined; finishLabel?: string | undefined; headingLevel?: 2 | 3 | 4 | 5 | 6 | undefined; nextLabel?: string | undefined; prevLabel?: string | undefined; showProgress?: boolean | undefined; validateOnStep?: boolean | undefined }
WizardStepProps: { description?: string | undefined; headingLevel?: 2 | 3 | 4 | 5 | 6 | undefined }
addDays: (value: string, days: number) => string
blankTableRow: (columns: unknown) => Row
buildRefToKeyMap: (schema: Pick<FormSchema, 'fields'>) => Map<string, string>
builtInTypeFacts: Readonly<Record<string, BuiltInTypeFacts>>
builtInValueTypes: Readonly<Record<string, ValueTypeShape>>
compilePattern: (source: string, flags?: string) => RegExp | null
componentRegistry: FieldTypeRegistry
computedValue: (field: Pick<FieldDefinition, 'id' | 'name' | 'type' | 'computed' | 'dependencies'>, values: Record<string, unknown>, resolveRef?: (ref: string) => string, key?: string, options?: { pipes?: boolean; }) => unknown
createFormStore: (schemaInput: FormSchema, options?: CreateFormStoreOptions) => zustand.UseBoundStore<Omit<zustand.StoreApi<FormStore>, 'subscribe'> & { subscribe: { (listener: (selectedState: FormStore, previousSelectedState: FormStore) => void): () => void; <U>(selector: (state: FormStore) => U, listener: (selectedState: U, previousSelectedState: U) => void, options?: { equalityFn?: ((a: U, b: U) => boolean) | undefined; fireImmediately?: boolean; } | undefined): () => void; }; }>
dateBounds: (props: { minDate?: unknown; maxDate?: unknown; disablePast?: unknown; disableFuture?: unknown; }) => { min?: string; max?: string; }
defineField: <TType extends KnownFieldType, T = unknown>(field: FieldDefinition<T, TType>) => FieldDefinition<T, TType>
describePatternProblem: (problem: PatternProblem) => string
evaluateExpression: (expression: string, context: ComputedContext) => unknown
evaluateFieldConditions: (conditions: ConditionalRule[] | undefined, values: Record<string, unknown>, resolveRef?: RefResolver, initial?: { disabled?: boolean; }) => ConditionResult
findOption: (options: FieldOption[], value: unknown) => FieldOption | undefined
formatDate: (date: Date | string, format?: string, localeCode?: string) => string
formatDatePattern: (value: unknown, pattern?: string, locale?: string) => string
formatLocalDate: (date: Date) => string
formatLocalDateTime: (date: Date, withSeconds?: boolean) => string
formatNumber: (num: number, options?: { decimals?: number; currency?: boolean; }, localeCode?: string) => string
getAllowedApiHosts: () => string[]
getAvailableLocales: () => Array<{ code: string; name: string; }>
getColumnSpan: (field: FieldDefinition) => number
getFieldGroupA11y: (a11y: FieldA11y, options?: FieldA11yOptions & { labelledBy?: string; }) => FieldGroupA11y
getFieldKey: (field: Pick<FieldDefinition, 'id' | 'name'>) => string
getFieldStyleOverrides: (field: FieldDefinition) => React__default.CSSProperties
getFieldWidthStyle: (field: FieldDefinition, explicitRow: boolean) => React__default.CSSProperties
getLocale: (localeCode?: string) => LocaleConfig
getLocaleCode: () => string
getRegisteredActionNames: () => string[]
getRowStyle: (explicitRow: boolean) => React__default.CSSProperties
getTextDirection: (localeCode?: string) => 'ltr' | 'rtl'
groupFieldsByRow: (fields: FieldDefinition[]) => FieldDefinition[][]
hasExpressionEvaluator: () => boolean
isExplicitRow: (row: FieldDefinition[]) => boolean
isFieldList: (value: unknown) => value is FieldDefinition[]
isFormSchema: (value: unknown) => value is FormSchema
isInputType: (descriptor: FieldTypeDescriptor | undefined) => boolean
isPatternFlags: (flags: string) => boolean
isSensitiveField: (field: FieldDefinition, types?: ValueTypeLookup) => boolean
itemFieldPath: (containerKey: string, index: number, fieldKey: string) => string
keyForValue: (options: FieldOption[], value: unknown) => string
migrateSchema: <T extends FormSchema>(schema: T, fromVersion?: number) => T
normalizeOptions: (options: unknown) => FieldOption[]
optionKey: (index: number) => string
parseLocalDate: (value: unknown) => Date | null
parseLocalDateTime: (value: unknown) => Date | null
patternProblem: (source: string) => PatternProblem | null
registerAction: (name: string, handler: ActionHandler) => void
registerFieldType: <TValue = unknown, TType extends string = string>(descriptor: FieldTypeDescriptor<TValue, TType>) => void
registerLocale: (locale: LocaleConfig) => void
registerValidator: (name: string, validator: ValidatorFunction) => void
resolveDefaultValue: (descriptor: FieldTypeDescriptor | undefined, field?: { props?: Record<string, unknown>; }) => unknown
resolveFieldState: (field: FieldDefinition, values: Record<string, unknown>, resolveRef?: RefResolver, descriptor?: DefaultsSource) => FieldState
resolveLocale: (localeCode?: string) => LocaleConfig
safeImageSrc: (raw: string | undefined | null) => string | undefined
safeRel: (target?: string, rel?: string) => string | undefined
safeUrl: (raw: string | undefined | null, options?: SafeUrlOptions) => string | undefined
sameOptionValue: (a: unknown, b: unknown) => boolean
setAllowedApiHosts: (hosts: string[]) => void
setExpressionEvaluator: (evaluator: ExpressionEvaluator | null) => void
setLocale: (localeCode: string) => boolean
setPatternEngine: (next: PatternEngine | null) => void
stripSensitiveValues: (schema: Pick<FormSchema, 'fields'>, values: Record<string, unknown>, options?: StripSensitiveOptions) => Record<string, unknown>
t: (key: string, params?: Record<string, string | number>, localeCode?: string) => string
tableHeaderRows: (groups: unknown, columnCount: number) => { rows: { header: string; span: number; rowSpan: number; }[][]; paths: string[][]; covered: boolean[]; }
tableItemFields: (field: FieldDefinition) => FieldDefinition[] | undefined
tableRows: (props?: Record<string, unknown>) => Row[]
tableTotal: (rows: unknown[], column: TableColumn) => number | null
testPattern: (source: string, value: string, flags?: string) => boolean | undefined
todayLocal: () => string
translateSchema: <T extends FormSchema>(schema: T, locale: string) => T
translationFor: <T>(table: Record<string, T> | undefined, locale: string) => T | undefined
unregisterAction: (name: string) => void
useChildConditions: (children: readonly FieldDefinition[] | undefined) => ConditionResult[]
useDescendantHasError: (container: FieldDefinition | undefined) => { hasError: boolean; submitCount: number; firstErrorChild: number; childHasError: boolean[]; }
useEditable: ({ disabled, readOnly }: { disabled?: boolean; readOnly?: boolean; }) => { canEdit: boolean; guard: <Args extends unknown[]>(handler: (...args: Args) => void) => (...args: Args) => void; editableProps: { readonly 'aria-readonly': true | undefined; readonly 'aria-disabled': true | undefined; }; }
useField: <T = unknown>(fieldRef: string) => UseFieldReturn<T>
useFieldA11y: (field: Pick<FieldDefinition, 'id' | 'name'>, options?: FieldA11yOptions) => FieldA11y
useFormDirty: () => boolean
useFormSchema: () => FormSchema
useFormState: <T>(selector: (state: FormStore) => T) => T
useFormStore: () => FormStoreInstance
useFormSubmitting: () => boolean
useFormValid: () => boolean
useFormValue: <T = unknown>(fieldRef: string) => T
useFormValues: () => Record<string, unknown>
useIsDesignMode: () => boolean
useKraftForm: () => FormState & FormActions
useKraftFormContext: () => KraftFormContextValue
useLocale: () => string
usePortalContainer: () => HTMLElement | undefined
useRemoteOptions: (staticOptions: unknown, optionsUrl?: unknown, mapping?: RemoteOptionsMapping) => { options: FieldOption[]; loading: boolean; error: string | null; }
useRenderMode: () => RenderModeContextValue
useRevealOnFailedSubmit: (container: FieldDefinition | undefined, reveal: (firstErrorChild: number) => void) => { childHasError: boolean[]; hasError: boolean; }
useSanitizer: () => ((html: string) => string) | undefined
useSectionScope: () => SectionScope | null
useStyleNonce: () => string | undefined
useT: () => (key: string, fallback?: string, params?: Record<string, string | number>) => string
useTextDirection: () => 'ltr' | 'rtl'
validateSchema: (schema: unknown, options?: ValidateSchemaOptions) => SchemaValidation
valueForKey: (options: FieldOption[], key: string) => FieldOption['value'] | undefined
valueTypeOf: (type: string, types?: ValueTypeLookup) => ValueTypeShape
walkFields: (fields: FieldDefinition[], visit: (field: FieldDefinition, path: number[]) => void, parentPath?: number[]) => void
walkValueFields: (fields: FieldDefinition[], registry: ValueFieldLookup, visit: (field: FieldDefinition, ancestors: readonly FieldDefinition[]) => void) => void
```

</details>

## `@kraftwizard/forms-core/server`

53 exports.

| Export | Kind |
|---|---|
| `ComputedContext` | interface |
| `ConditionResult` | interface |
| `ConditionalRule` | interface |
| `DEFAULT_URL_SCHEMES` | const |
| `ExpressionEvaluator` | type |
| `FieldDefinition` | interface |
| `FieldOption` | interface |
| `FieldState` | interface |
| `FormSchema` | interface |
| `MAX_PATTERN_INPUT` | const |
| `PatternEngine` | type |
| `PatternProblem` | type |
| `RefResolver` | type |
| `SCHEMA_FORMAT_VERSION` | const |
| `SchemaIssue` | interface |
| `SchemaIssueCode` | type |
| `SchemaValidation` | interface |
| `StripSensitiveOptions` | interface |
| `TableColumn` | type |
| `ValidateSchemaOptions` | interface |
| `ValidationRule` | interface |
| `ValueFieldLookup` | interface |
| `ValueTypeLookup` | interface |
| `ValueTypeShape` | interface |
| `buildRefToKeyMap` | function |
| `builtInValueTypes` | const |
| `compilePattern` | function |
| `computedValue` | function |
| `describePatternProblem` | function |
| `evaluateExpression` | function |
| `evaluateFieldConditions` | function |
| `getFieldKey` | function |
| `hasExpressionEvaluator` | function |
| `isFieldList` | function |
| `isFormSchema` | function |
| `isSensitiveField` | function |
| `migrateSchema` | function |
| `normalizeOptions` | function |
| `patternProblem` | function |
| `resolveFieldState` | function |
| `safeImageSrc` | function |
| `safeRel` | function |
| `safeUrl` | function |
| `setExpressionEvaluator` | function |
| `setPatternEngine` | function |
| `stripSensitiveValues` | function |
| `tableHeaderRows` | function |
| `tableTotal` | function |
| `testPattern` | function |
| `validateSchema` | function |
| `valueTypeOf` | function |
| `walkFields` | function |
| `walkValueFields` | function |

<details><summary>Signatures</summary>

```ts
ComputedContext: { field: { id: string; type: string; }; pipes?: boolean | undefined; resolveRef?: ((ref: string) => string) | undefined; values: Record<string, unknown> }
ConditionResult: { disabled: boolean; propsOverride?: Partial<BaseFieldProps> | undefined; valueOverride?: unknown; visible: boolean }
ConditionalRule: { else?: ConditionalAction | undefined; then: ConditionalAction; when: ConditionalWhen }
DEFAULT_URL_SCHEMES: readonly ['http', 'https', 'mailto', 'tel']
ExpressionEvaluator: (expression: string, context: { values: Record<string, unknown>; self?: unknown; extras?: Record<string, unknown>; pipes?: boolean; }) => unknown
FieldDefinition: { actions?: FieldActionsSpec | undefined; children?: FieldDefinition<unknown, string>[] | undefined; className?: string | undefined; computed?: ComputedSpec | undefined; conditions?: ConditionalRule[] | undefined; defaultValue?: T | undefined; dependencies?: string[] | undefined; id: string; label?: string | undefined; name?: string | undefined; props?: FieldPropsFor<TType> | undefined; sensitive?: boolean | undefined; style?: CSSProperties | undefined; translations?: Record<string, FieldTranslation> | undefined; type: TType; validation?: ValidationRule[] | undefined }
FieldOption: { description?: string | undefined; disabled?: boolean | undefined; group?: string | undefined; label: string; value: string | number | boolean }
FieldState: { disabled: boolean; props: Record<string, unknown>; propsOverride?: Partial<BaseFieldProps> | undefined; valueOverride?: unknown; visible: boolean }
FormSchema: { $schema?: string | undefined; description?: string | undefined; document?: FormDocument | undefined; fields: FieldDefinition<unknown, string>[]; formatVersion?: number | undefined; id: string; name?: string | undefined; settings?: FormSettings | undefined; title?: string | undefined; version: string }
MAX_PATTERN_INPUT: 5000
PatternEngine: (source: string, flags: string) => { test(value: string): boolean; }
PatternProblem: 'invalid' | 'too-long' | 'nested-quantifier' | 'overlapping-repeats' | 'large-repeat'
RefResolver: (ref: string) => string
SCHEMA_FORMAT_VERSION: 1
SchemaIssue: { code: SchemaIssueCode; message: string; path: string; severity: 'error' | 'warning' }
SchemaIssueCode: 'not-an-object' | 'missing-fields' | 'field-shape' | 'too-deep' | 'duplicate-id' | 'duplicate-key' | 'reserved-key' | 'unknown-type' | 'unknown-rule' | 'unknown-operator' | 'unknown-action' | 'unknown-reference' | 'computed-cycle' | 'unsafe-pattern' | 'expression-syntax' | 'expression-xor' | 'expression-function' | 'expression-arguments' | 'expression-name'
SchemaValidation: { issues: SchemaIssue[]; valid: boolean }
StripSensitiveOptions: { sections?: ((key: string) => FieldDefinition[] | undefined) | undefined; types?: ValueTypeLookup | undefined }
TableColumn: TableColumnSpec
ValidateSchemaOptions: { expressions?: ((schema: unknown) => SchemaIssue[]) | undefined; registry?: { get(type: string): { ownsChildValues?: boolean; } | undefined; has(type: string): boolean; } | undefined }
ValidationRule: { flags?: string | undefined; message?: string | undefined; type: string; validator?: string | undefined; value?: unknown }
ValueFieldLookup: { get: (type: string) => { ownsChildValues?: boolean; } | undefined }
ValueTypeLookup: { get: (type: string) => ValueTypeShape | undefined }
ValueTypeShape: { ownsChildValues?: boolean | undefined; sectionFields?: ((field: FieldDefinition) => FieldDefinition[] | undefined) | undefined; sensitive?: boolean | undefined }
buildRefToKeyMap: (schema: Pick<FormSchema, 'fields'>) => Map<string, string>
builtInValueTypes: Readonly<Record<string, ValueTypeShape>>
compilePattern: (source: string, flags?: string) => RegExp | null
computedValue: (field: Pick<FieldDefinition, 'id' | 'name' | 'type' | 'computed' | 'dependencies'>, values: Record<string, unknown>, resolveRef?: (ref: string) => string, key?: string, options?: { pipes?: boolean; }) => unknown
describePatternProblem: (problem: PatternProblem) => string
evaluateExpression: (expression: string, context: ComputedContext) => unknown
evaluateFieldConditions: (conditions: ConditionalRule[] | undefined, values: Record<string, unknown>, resolveRef?: RefResolver, initial?: { disabled?: boolean; }) => ConditionResult
getFieldKey: (field: Pick<FieldDefinition, 'id' | 'name'>) => string
hasExpressionEvaluator: () => boolean
isFieldList: (value: unknown) => value is FieldDefinition[]
isFormSchema: (value: unknown) => value is FormSchema
isSensitiveField: (field: FieldDefinition, types?: ValueTypeLookup) => boolean
migrateSchema: <T extends FormSchema>(schema: T, fromVersion?: number) => T
normalizeOptions: (options: unknown) => FieldOption[]
patternProblem: (source: string) => PatternProblem | null
resolveFieldState: (field: FieldDefinition, values: Record<string, unknown>, resolveRef?: RefResolver, descriptor?: DefaultsSource) => FieldState
safeImageSrc: (raw: string | undefined | null) => string | undefined
safeRel: (target?: string, rel?: string) => string | undefined
safeUrl: (raw: string | undefined | null, options?: SafeUrlOptions) => string | undefined
setExpressionEvaluator: (evaluator: ExpressionEvaluator | null) => void
setPatternEngine: (next: PatternEngine | null) => void
stripSensitiveValues: (schema: Pick<FormSchema, 'fields'>, values: Record<string, unknown>, options?: StripSensitiveOptions) => Record<string, unknown>
tableHeaderRows: (groups: unknown, columnCount: number) => { rows: { header: string; span: number; rowSpan: number; }[][]; paths: string[][]; covered: boolean[]; }
tableTotal: (rows: unknown[], column: TableColumn) => number | null
testPattern: (source: string, value: string, flags?: string) => boolean | undefined
validateSchema: (schema: unknown, options?: ValidateSchemaOptions) => SchemaValidation
valueTypeOf: (type: string, types?: ValueTypeLookup) => ValueTypeShape
walkFields: (fields: FieldDefinition[], visit: (field: FieldDefinition, path: number[]) => void, parentPath?: number[]) => void
walkValueFields: (fields: FieldDefinition[], registry: ValueFieldLookup, visit: (field: FieldDefinition, ancestors: readonly FieldDefinition[]) => void) => void
```

</details>

## `@kraftwizard/forms-core/server/validate`

11 exports.

| Export | Kind |
|---|---|
| `BuiltInTypeFacts` | interface |
| `FormSchema` | interface |
| `PatternEngine` | type |
| `ValidateValuesOptions` | interface |
| `ValueKind` | type |
| `ValuesValidation` | type |
| `builtInTypeFacts` | const |
| `fromFormData` | function |
| `setExpressionEvaluator` | function |
| `setPatternEngine` | function |
| `validateValues` | function |

<details><summary>Signatures</summary>

```ts
BuiltInTypeFacts: { aliases?: string[] | undefined; choices?: 'one' | 'many' | undefined; defaultValue?: unknown; impliedRules?: ((props: Record<string, unknown>) => ValidationRule[]) | undefined; isInput?: boolean | undefined; itemFields?: ((field: FieldDefinition) => FieldDefinition[] | undefined) | undefined; kind?: ValueKind | undefined }
FormSchema: { $schema?: string | undefined; description?: string | undefined; document?: FormDocument | undefined; fields: FieldDefinition<unknown, string>[]; formatVersion?: number | undefined; id: string; name?: string | undefined; settings?: FormSettings | undefined; title?: string | undefined; version: string }
PatternEngine: (source: string, flags: string) => { test(value: string): boolean; }
ValidateValuesOptions: { keepUnknownKeys?: boolean | undefined; locale?: string | undefined; registry?: FieldTypeRegistry | undefined; timeZone?: string | undefined }
ValueKind: 'string' | 'number' | 'boolean' | 'choice' | 'choices' | 'record' | 'records'
ValuesValidation: { valid: true; values: Record<string, unknown>; errors: Record<string, never>; } | { valid: false; values?: undefined; errors: Record<string, string>; issues?: SchemaIssue[]; }
builtInTypeFacts: Readonly<Record<string, BuiltInTypeFacts>>
fromFormData: (schema: Pick<FormSchema, 'fields'>, data: FormData) => Record<string, unknown>
setExpressionEvaluator: (evaluator: ExpressionEvaluator | null) => void
setPatternEngine: (next: PatternEngine | null) => void
validateValues: (schema: FormSchema, values: Record<string, unknown>, options?: ValidateValuesOptions) => Promise<ValuesValidation>
```

</details>

## `@kraftwizard/forms-core/locales`

3 exports.

| Export | Kind |
|---|---|
| `frenchLocale` | const |
| `registerShippedLocales` | function |
| `spanishLocale` | const |

<details><summary>Signatures</summary>

```ts
frenchLocale: LocaleConfig
registerShippedLocales: () => void
spanishLocale: LocaleConfig
```

</details>

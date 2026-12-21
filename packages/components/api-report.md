# @kraftwizard/forms-components — public API

Every export, by entry point, with its signature. Generated from the built
declarations by `npm run api:report -- --update`; CI fails when the exports
or their signatures differ from this file, so a change to the public API is
a reviewed change here. Each line is a semver commitment.

## `@kraftwizard/forms-components`

74 exports.

| Export | Kind |
|---|---|
| `AlertField` | const |
| `AutocompleteField` | const |
| `BreadcrumbField` | function |
| `ButtonField` | const |
| `CardField` | const |
| `CellField` | function |
| `CheckboxField` | const |
| `CheckboxGroupField` | function |
| `ColorField` | function |
| `ColumnField` | const |
| `ColumnGroupField` | const |
| `ContainerField` | const |
| `DatePickerField` | const |
| `DateRangeField` | function |
| `DateTimeField` | function |
| `DividerField` | const |
| `EmailField` | const |
| `EmbeddedFormField` | function |
| `FieldWrapper` | function |
| `FieldWrapperProps` | interface |
| `FileInfo` | interface |
| `FileUploadField` | const |
| `HTMLField` | function |
| `HeaderCellField` | function |
| `HeadingField` | const |
| `ImageField` | const |
| `LabelField` | const |
| `LinkField` | const |
| `MatrixField` | function |
| `MenuField` | function |
| `ModalField` | function |
| `MultiSelectField` | function |
| `NumberField` | const |
| `NumberFormatField` | const |
| `PanelField` | const |
| `PasswordField` | const |
| `PatternFormatField` | function |
| `PhoneField` | const |
| `PlaceholderField` | function |
| `ProgressCircleField` | function |
| `ProgressField` | const |
| `QRCodeField` | const |
| `RadioGroupField` | const |
| `RangeField` | function |
| `RatingField` | const |
| `RepeaterField` | function |
| `ResetField` | const |
| `RichTextField` | function |
| `SearchField` | const |
| `SelectField` | const |
| `SignatureField` | function |
| `SliderField` | const |
| `SlotField` | function |
| `SpacerField` | const |
| `StaticTextField` | const |
| `SwitchField` | const |
| `TabField` | const |
| `TableField` | function |
| `TabsField` | const |
| `TagsField` | const |
| `TextField` | const |
| `TextareaField` | const |
| `TimePickerField` | const |
| `TooltipField` | const |
| `UrlField` | const |
| `WizardField` | const |
| `WizardStepField` | const |
| `builtInDescriptors` | const |
| `builtInFieldTypes` | const |
| `cn` | function |
| `componentMap` | const |
| `parseByteSize` | function |
| `registerAllComponents` | function |
| `toFormData` | function |

<details><summary>Signatures</summary>

```ts
AlertField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, 'alert'> & react.RefAttributes<HTMLDivElement>>
AutocompleteField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<unknown, string> & react.RefAttributes<HTMLInputElement>>
BreadcrumbField: ({ field }: FieldComponentProps<void, 'breadcrumb'>) => react.JSX.Element
ButtonField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, string> & react.RefAttributes<HTMLButtonElement>>
CardField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, 'card'> & react.RefAttributes<HTMLDivElement>>
CellField: ({ field, children }: FieldComponentProps<void, 'cell'>) => react.JSX.Element
CheckboxField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<boolean, string> & react.RefAttributes<HTMLButtonElement>>
CheckboxGroupField: ({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<unknown[], 'checkboxGroup'>) => react.JSX.Element
ColorField: ({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<string, 'color'>) => react__default.JSX.Element
ColumnField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, string> & react.RefAttributes<HTMLDivElement>>
ColumnGroupField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, string> & react.RefAttributes<HTMLDivElement>>
ContainerField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, 'container'> & react.RefAttributes<HTMLDivElement>>
DatePickerField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string, string> & react.RefAttributes<HTMLButtonElement>>
DateRangeField: ({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<DateRangeValue, 'dateRange'>) => react.JSX.Element
DateTimeField: ({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<string, 'datetime'>) => react.JSX.Element
DividerField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, string> & react.RefAttributes<HTMLHRElement>>
EmailField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string, string> & react.RefAttributes<HTMLInputElement>>
EmbeddedFormField: ({ field }: FieldComponentProps<void, 'embeddedForm'>) => react.JSX.Element
FieldWrapper: ({ field, error, disabled, readOnly, className, asGroup, inlineLabel, children, }: FieldWrapperProps) => react.JSX.Element
FieldWrapperProps: { asGroup?: boolean | undefined; children: (a11y: FieldA11y & { labelId: string; }) => ReactNode; className?: string | undefined; disabled?: boolean | undefined; error?: string | undefined; field: _kraftwizard_forms_core.FieldDefinition<unknown, string>; inlineLabel?: boolean | undefined; readOnly?: boolean | undefined }
FileInfo: { file: File; name: string; size: number; type: string }
FileUploadField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<FileInfo[], string> & react.RefAttributes<HTMLInputElement>>
HTMLField: ({ field }: FieldComponentProps<void, 'html'>) => react.JSX.Element
HeaderCellField: ({ field }: FieldComponentProps<void, 'headerCell'>) => react.JSX.Element
HeadingField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, string> & react.RefAttributes<HTMLHeadingElement>>
ImageField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, 'image'> & react.RefAttributes<HTMLImageElement>>
LabelField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, 'label'> & react.RefAttributes<HTMLLabelElement>>
LinkField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, string> & react.RefAttributes<HTMLAnchorElement>>
MatrixField: ({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<MatrixValue, 'matrix'>) => react.JSX.Element
MenuField: ({ field, disabled }: FieldComponentProps<void, 'menu'>) => react.JSX.Element
ModalField: ({ field, children }: FieldComponentProps<void, 'modal'>) => react.JSX.Element
MultiSelectField: ({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<unknown[], 'multiselect'>) => react__default.JSX.Element
NumberField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<number | null, string> & react.RefAttributes<HTMLInputElement>>
NumberFormatField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<number | null, 'numberFormat'> & react.RefAttributes<HTMLInputElement>>
PanelField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, 'panel'> & react.RefAttributes<HTMLDivElement>>
PasswordField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string, string> & react.RefAttributes<HTMLInputElement>>
PatternFormatField: ({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<string, 'patternFormat'>) => react__default.JSX.Element
PhoneField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string, string> & react.RefAttributes<HTMLInputElement>>
PlaceholderField: ({ field }: FieldComponentProps<void, 'placeholder'>) => react.JSX.Element
ProgressCircleField: ({ field, value: runtimeValue, }: FieldComponentProps<number, 'progressCircle'>) => react.JSX.Element
ProgressField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<number, 'progress'> & react.RefAttributes<HTMLDivElement>>
QRCodeField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string, 'qrcode'> & react.RefAttributes<HTMLInputElement>>
RadioGroupField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<unknown, string> & react.RefAttributes<HTMLDivElement>>
RangeField: ({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<RangeValue, 'range'>) => react.JSX.Element
RatingField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<number | null, string> & react.RefAttributes<HTMLDivElement>>
RepeaterField: ({ field, value, onChange, onBlur, error, disabled, readOnly, children, }: FieldComponentProps<Item[], 'repeater'>) => react__default.JSX.Element
ResetField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, 'reset'> & react.RefAttributes<HTMLButtonElement>>
RichTextField: ({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<string, 'richtext'>) => react__default.JSX.Element
SearchField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string, string> & react.RefAttributes<HTMLInputElement>>
SelectField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<unknown, string> & react.RefAttributes<HTMLButtonElement>>
SignatureField: ({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<string, 'signature'>) => react__default.JSX.Element
SliderField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<number, 'slider'> & react.RefAttributes<HTMLSpanElement>>
SlotField: ({ field, children }: FieldComponentProps<void, 'slot'>) => react.JSX.Element
SpacerField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, string> & react.RefAttributes<HTMLDivElement>>
StaticTextField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, 'staticText'> & react.RefAttributes<HTMLDivElement>>
SwitchField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<boolean, string> & react.RefAttributes<HTMLButtonElement>>
TabField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, string> & react.RefAttributes<HTMLDivElement>>
TableField: ({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<Row[], 'table'>) => react.JSX.Element
TabsField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string, string> & react.RefAttributes<HTMLDivElement>>
TagsField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string[], string> & react.RefAttributes<HTMLInputElement>>
TextField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string, string> & react.RefAttributes<HTMLInputElement>>
TextareaField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string, 'textarea'> & react.RefAttributes<HTMLTextAreaElement>>
TimePickerField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string, string> & react.RefAttributes<HTMLButtonElement>>
TooltipField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, string> & react.RefAttributes<HTMLButtonElement>>
UrlField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<string, string> & react.RefAttributes<HTMLInputElement>>
WizardField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<number, 'wizard'> & react.RefAttributes<HTMLDivElement>>
WizardStepField: react.ForwardRefExoticComponent<_kraftwizard_forms_core.FieldComponentProps<void, 'wizardStep'> & react.RefAttributes<HTMLDivElement>>
builtInDescriptors: readonly Readonly<_kraftwizard_forms_core.FieldTypeDescriptor<unknown, string>>[]
builtInFieldTypes: string[]
cn: (...inputs: ClassValue[]) => string
componentMap: Readonly<{ [k: string]: react.ComponentType<_kraftwizard_forms_core.FieldComponentProps<unknown, string>>; }>
parseByteSize: (value: unknown, fallback: number) => number
registerAllComponents: (options?: { override?: boolean; }) => void
toFormData: (values: Record<string, unknown>, form?: FormData) => FormData
```

</details>

## `@kraftwizard/forms-components/google-map`

5 exports.

| Export | Kind |
|---|---|
| `GoogleMapField` | const |
| `MapCoordinates` | interface |
| `default` | function |
| `googleMapDescriptor` | const |
| `registerGoogleMap` | function |

<details><summary>Signatures</summary>

```ts
GoogleMapField: react.ForwardRefExoticComponent<FieldComponentProps<MapCoordinates | null, string> & react.RefAttributes<HTMLDivElement>>
MapCoordinates: { address?: string | undefined; lat: number; lng: number }
default: () => void
googleMapDescriptor: FieldTypeDescriptor<unknown, string>
registerGoogleMap: () => void
```

</details>

## `@kraftwizard/forms-components/catalogue`

7 exports.

| Export | Kind |
|---|---|
| `BuiltInTypeFacts` | interface |
| `FieldTypeData` | type |
| `PROPERTIES` | const |
| `ValueKind` | type |
| `builtInDescriptors` | const |
| `builtInTypeFacts` | const |
| `supportsFor` | function |

<details><summary>Signatures</summary>

```ts
BuiltInTypeFacts: { aliases?: string[] | undefined; choices?: 'one' | 'many' | undefined; defaultValue?: unknown; impliedRules?: ((props: Record<string, unknown>) => ValidationRule[]) | undefined; isInput?: boolean | undefined; itemFields?: ((field: FieldDefinition) => FieldDefinition[] | undefined) | undefined; kind?: ValueKind | undefined }
FieldTypeData: { isInput?: boolean | undefined; aliases?: string[] | undefined; impliedRules?: ((props: Record<string, unknown>) => ValidationRule[]) | undefined; itemFields?: ((field: FieldDefinition) => FieldDefinition[] | undefined) | undefined; type: string; label: string; category?: FieldCategory | undefined; palette?: boolean | undefined; icon?: string | undefined; defaultProps?: Record<string, unknown> | undefined; defaultValue?: unknown; isContainer?: boolean | undefined; ownsChildLayout?: boolean | undefined; ownsChildValues?: boolean | undefined; sectionFields?: ((field: FieldDefinition) => FieldDefinition[] | undefined) | undefined; labelPlacement?: 'above' | 'inline' | undefined; allowedChildTypes?: string[] | undefined; allowedParentTypes?: string[] | undefined; starterChildren?: ((props: Record<string, unknown>) => Array<{ type: string; props?: Record<string, unknown>; }>) | undefined; isEmpty?: ((value: unknown, field: FieldDefinition) => boolean) | undefined; submitsForm?: ((props: Record<string, unknown>) => boolean) | undefined; sensitive?: boolean | undefined; properties?: PropertySpec[] | undefined; supports?: SharedPropertySupport | undefined; formatValue?: ((value: unknown, field: FieldDefinition, locale?: string) => string) | undefined; a11yFixture?: Record<string, unknown> | undefined; }
PROPERTIES: Record<string, PropertySpec[]>
ValueKind: 'string' | 'number' | 'boolean' | 'choice' | 'choices' | 'record' | 'records'
builtInDescriptors: readonly Readonly<FieldTypeData>[]
builtInTypeFacts: Readonly<Record<string, BuiltInTypeFacts>>
supportsFor: (type: string, isInput: boolean) => SharedPropertySupport
```

</details>

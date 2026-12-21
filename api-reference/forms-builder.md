# @kraftwizard/forms-builder API reference

KraftWizard Builder - Drag-and-drop form designer for React

Every export of every entry point, with its declaration and documentation,
generated from the published types by `npm run api:docs -- --update`. Not
published: it lives beside the packages, and CI checks it is current.

- [`@kraftwizard/forms-builder`](#kraftwizardforms-builder)
- [`@kraftwizard/forms-builder/pdf-export`](#kraftwizardforms-builderpdf-export)
- [`@kraftwizard/forms-builder/server`](#kraftwizardforms-builderserver)
- [`@kraftwizard/forms-builder/locales/es`](#kraftwizardforms-builderlocaleses)

## `@kraftwizard/forms-builder`

### BuilderLicense

*function*

The licence for a designer composed from the exported building blocks —
`Palette`, `Canvas`, `PropertiesPanel` and the rest — instead of
`<FormBuilder>`. Verifies the key once and shows one evaluation watermark
when it does not cover the origin:

```tsx
<BuilderLicense licenseKey={key}>
  <Palette />
  <Canvas />
  <PropertiesPanel />
</BuilderLicense>
```

```ts
function BuilderLicense({ licenseKey, children }: BuilderLicenseProps): react.JSX.Element;
```

### BuilderLicenseProps

*interface*

```ts
interface BuilderLicenseProps {
    licenseKey?: string;
    children?: ReactNode;
}
```

### BuilderLocaleProvider

*function*

The designer's language for panels laid out by hand — `<Palette>`,
`<Canvas>`, `<PropertiesPanel>` and the rest inside a
`<BuilderStoreProvider>`. `<FormBuilder>` sets its own from its props.
Set `dir` on your layout too for a right-to-left language.

```ts
function BuilderLocaleProvider({ locale, messages, children }: BuilderLocaleProviderProps): react.JSX.Element;
```

### BuilderLocaleProviderProps

*interface*

```ts
interface BuilderLocaleProviderProps {
    locale?: string;
    messages?: Messages;
    children?: ReactNode;
}
```

### BuilderSlots

*interface*

Places in the designer where a host puts its own panels.

```ts
interface BuilderSlots {
    toolbar?: ReactNode;
    inspector?: (field: FieldDefinition | null) => ReactNode;
    panel?: ReactNode;
}
```

### BuilderState

*interface*

Builder state interface

```ts
interface BuilderState {
    schema: FormSchema;
    selectedFieldId: string | null;
    selectionSource: 'user' | 'insert' | null;
    isPreviewMode: boolean;
    showPreviewPanel: boolean;
    deviceView: DeviceView;
    canUndo: boolean;
    canRedo: boolean;
    revision: number;
    savedRevision: number;
    isDirty: boolean;
    markSaved: (revision: number, schema?: FormSchema) => void;
    lastChange: {
        kind: 'add' | 'delete' | 'paste' | 'duplicate' | 'undo' | 'redo';
        name: string;
        n: number;
    } | null;
    saveRequests: number;
    requestSave: () => void;
    loadSchema: (schema: FormSchema) => void;
    replaceSchema: (schema: FormSchema) => void;
    applyExternal: (schema: FormSchema) => void;
    updateSchema: (updates: Partial<FormSchema>, coalesceKey?: string) => void;
    createField: (type: string, props?: Record<string, unknown>) => FieldDefinition;
    insertField: (field: FieldDefinition, target: InsertTarget) => void;
    placeField: (fieldId: string, target: InsertTarget) => void;
    addField: (field: FieldDefinition, index?: number) => void;
    addFieldToContainer: (containerId: string, field: FieldDefinition, position?: number) => void;
    removeField: (fieldId: string) => void;
    updateField: (fieldId: string, updates: Partial<FieldDefinition>) => void;
    updateFieldProps: (fieldId: string, props: Record<string, unknown>) => void;
    renameField: (fieldId: string, name: string) => string | null;
    moveFieldTo: (fieldId: string, target: {
        parentId: string | null;
        index: number;
    }) => void;
    nudgeField: (fieldId: string, direction: 'up' | 'down') => void;
    duplicateField: (fieldId: string) => void;
    copyField: (fieldId: string) => void;
    pasteField: (target?: string | InsertTarget, field?: FieldDefinition) => void;
    setFieldLayout: (fieldId: string, layout: FieldLayout) => void;
    selectField: (fieldId: string | null) => void;
    togglePreviewMode: () => void;
    openPreviewPanel: () => void;
    closePreviewPanel: () => void;
    setDeviceView: (view: DeviceView) => void;
    undo: () => void;
    redo: () => void;
    addValidationRule: (fieldId: string, rule: ValidationRule) => void;
    removeValidationRule: (fieldId: string, ruleIndex: number) => void;
    updateValidationRule: (fieldId: string, ruleIndex: number, updates: Partial<ValidationRule>) => void;
    addConditionalRule: (fieldId: string, rule: ConditionalRule) => void;
    removeConditionalRule: (fieldId: string, ruleIndex: number) => void;
    updateConditionalRule: (fieldId: string, ruleIndex: number, updates: Partial<ConditionalRule>) => void;
    importSchema: (json: string) => void;
    exportSchema: () => string;
    clearCanvas: () => void;
    resetDraft: () => void;
    restoreDraft: () => boolean;
    draftOffer: {
        savedAt: number;
    } | null;
    offerDraft: () => boolean;
    acceptDraft: () => void;
    declineDraft: () => void;
    flushDraft: () => boolean;
    flushPendingDraft: () => void;
}
```

### BuilderStore

*type*

A designer's state. Each `<FormBuilder>` has its own.

```ts
type BuilderStore = StoreApi<BuilderState>;
```

### BuilderStoreOptions

*interface*

```ts
interface BuilderStoreOptions {
    storageKey?: string;
    autosave?: boolean;
}
```

### BuilderStoreProvider

*const*

Gives the designer parts inside it a store; `<FormBuilder>` provides its own.

```ts
const BuilderStoreProvider: react.Provider<BuilderStore | null>;
```

### Canvas

*const*

```ts
const Canvas: react.ComponentType<{
    className?: string;
    colorScheme?: "light" | "dark";
}>;
```

### clearBuilderDraft

*function*

Remove the autosaved draft at `storageKey` — when its user signs out, say.

```ts
function clearBuilderDraft(storageKey?: string): void;
```

### codeFilename

*function*

Filename a generated file should be saved under.

```ts
function codeFilename(schema: FormSchema, target: CodeTarget): string;
```

### CodeTarget

*type*

Turn a designed schema into code you can paste into a project.

"View Code" used to hand back the raw JSON, which the user already had via
"Copy form's JSON" — two buttons for one thing, and neither answered the
actual question, which is *how do I use this in my app*.

The generated component keeps the schema as data rather than expanding each
field into JSX. That is deliberate: the schema stays round-trippable, so the
output can be pasted back into the designer and edited visually. Expanding
to JSX would be a one-way door, which is the trap most form builders fall
into.

```ts
type CodeTarget = 'react-tsx' | 'react-jsx' | 'zod' | 'json';
```

### createBuilderStore

*function*

A designer store. `<FormBuilder>` makes its own; create one to drive a
designer from outside (pass it as `store`) or to give your own layout of
designer panels one (`<BuilderStoreProvider value={store}>`).

There used to be a single store, made at import: every designer on a page
shared one form and one undo history, and its draft was read before any
page code ran — under one key for every form, tenant and user.

```ts
function createBuilderStore(options?: BuilderStoreOptions): BuilderStore;
```

### DEFAULT_STORAGE_KEY

*const*

localStorage key for the autosaved draft, unless a designer is given another.

```ts
const DEFAULT_STORAGE_KEY = "kraftwizard.forms.builder.draft";
```

### DeviceView

*type*

Device view type for responsive preview

```ts
type DeviceView = 'desktop' | 'tablet' | 'mobile';
```

### FieldLayout

*interface*

```ts
interface FieldLayout {
    width?: number;
    widthUnit?: '%' | 'px' | 'rem';
    columnSpan?: number;
    rowStart?: number;
    row?: number;
    marginTop?: string;
    marginBottom?: string;
    marginLeft?: string;
    marginRight?: string;
}
```

### FormBuilder

*function*

FormBuilder Component
Complete drag-and-drop form builder

```ts
function FormBuilder(props: FormBuilderProps): react__default.JSX.Element;
```

### FormBuilderProps

*interface*

FormBuilder Props

```ts
interface FormBuilderProps {
    initialSchema?: FormSchema;
    value?: FormSchema;
    schemaKey?: string;
    onChange?: (schema: FormSchema) => void;
    onChangeDebounce?: number;
    onSave?: (schema: FormSchema) => void | Promise<unknown>;
    onDirtyChange?: (isDirty: boolean) => void;
    className?: string;
    colorScheme?: 'light' | 'dark';
    zIndex?: number;
    hideToolbar?: boolean;
    hidePalette?: boolean;
    paletteFilter?: (descriptor: FieldTypeDescriptor) => boolean;
    hideProperties?: boolean;
    templates?: TemplatesSource;
    builtInTemplates?: boolean;
    propertyEditors?: PropertyEditors;
    slots?: BuilderSlots;
    theme?: 'light' | 'dark';
    logo?: react__default.ReactNode;
    helpUrl?: string;
    licenseKey?: string;
    sanitize?: (html: string) => string;
    nonce?: string;
    storageKey?: string;
    autosave?: boolean;
    store?: BuilderStore;
    locale?: string;
    messages?: Messages;
}
```

### FormTemplate

*interface*

Starter schemas.

An empty canvas is the worst first impression a form builder can make: the
user has to discover the palette, the properties panel, validation and
conditions all at once before seeing anything work. Each template below is
chosen to demonstrate one capability beyond "here are some fields" — row
layout, conditional logic, validation rules, a multi-step wizard — so that
opening one and poking at it teaches the tool.

Every field carries a `name`, because a template is also an example of how
to write a schema, and one without names teaches the wrong thing.

```ts
interface FormTemplate {
    id: string;
    name: string;
    description: string;
    teaches: string;
    icon: string;
    schema: FormSchema;
}
```

### generateCode

*function*

Generate code for a target.

```ts
function generateCode(schema: FormSchema, target: CodeTarget, options?: GenerateCodeOptions): string;
```

### GenerateCodeOptions

*interface*

```ts
interface GenerateCodeOptions {
    branded?: boolean;
}
```

### getTemplate

*function*

Look up a template by id.

```ts
function getTemplate(id: string): FormTemplate | undefined;
```

### HostTemplate

*interface*

A form a host offers in the designer's template gallery: its own starting
points, for its own users.

```ts
interface HostTemplate {
    id: string;
    name: string;
    description?: string;
    schema: FormSchema;
}
```

### InsertTarget

*type*

Where a field is being put.

- `{ parentId, index }` — inside a container (or the top level when
  `parentId` is `null`), at an index; omit `index` to append.
- `{ anchorId, position }` — immediately before or after another field, at
  that field's depth. Moves resolve the anchor *after* removing the moving
  field, so the result never depends on shifted indices.

```ts
type InsertTarget = {
    parentId: string | null;
    index?: number;
} | {
    anchorId: string;
    position: 'before' | 'after';
};
```

### installCommand

*function*

The install command for what a target's code imports: the form packages
for the React targets, `zod` for the Zod schema (which it was not given).

```ts
function installCommand(schema: FormSchema, target?: CodeTarget): string;
```

### isExemptOrigin

*function*

True when this origin may run unlicensed without a watermark.

```ts
function isExemptOrigin(hostname: string): boolean;
```

### LicenseHost

*interface*

Where the page runs: its hostname and protocol, and whether in Electron. A bare hostname is an `https:` page.

```ts
interface LicenseHost {
    hostname: string;
    protocol?: string;
    electron?: boolean;
}
```

### LicensePayload

*interface*

A licence key's payload, format 2. `scripts/sign-license.mjs` writes its
keys in this order: `v`, `kid`, `customer`, `tier`, `product`, `domains`,
`subdomains`, `previews`, `allow`, `issued`, `updatesUntil`, leaving out an
optional key it has no value for. The signature covers the payload's bytes
as they are, so the order is the signer's convention, not something checked.

```ts
interface LicensePayload {
    v: 2;
    kid?: string;
    customer: string;
    tier: 'startup' | 'business' | 'enterprise' | 'internal' | 'saas' | 'oem';
    product?: LicenseProduct;
    domains: string[];
    subdomains?: boolean;
    previews?: string[];
    allow?: Array<'customDomains' | 'file' | 'electron'>;
    issued: string;
    updatesUntil: string;
}
```

### LicenseProduct

*type*

What a licence is for. Keys issued before products existed are for Forms.

```ts
type LicenseProduct = 'forms' | 'workflow' | 'suite';
```

### LicenseStatus

*type*

The result of a licence check: still `checking`, `licensed` with the key's
payload, or `unlicensed` with the reason.

```ts
type LicenseStatus = {
    state: 'checking';
} | {
    state: 'licensed';
    payload: LicensePayload;
    warning?: 'updates_lapsed';
} | {
    state: 'unlicensed';
    reason: string;
};
```

### MessageKey

*type*

A key of the designer's strings: one the designer ships, a plural form of
one, or a field type's own text, which comes from its descriptor in
English unless `messages` gives it — `type.<type>` for a type's name,
`category.<category>` for a palette group, `prop.<key>` (or
`prop.<type>.<key>`) for a setting's label and `hint.<key>` for its hint.

```ts
type MessageKey = EnglishKey | WorksheetKey | Plural<EnglishKey> | `type.${string}` | `category.${string}` | `prop.${string}` | `hint.${string}`;
```

### Messages

*type*

The designer's strings by key. Pass some as `messages` to replace them; a key that isn't one is a type error.

```ts
type Messages = {
    [K in MessageKey]?: string;
};
```

### Palette

*const*

```ts
const Palette: react.ComponentType<PaletteProps>;
```

### PaletteProps

*interface*

```ts
interface PaletteProps {
    className?: string;
    filter?: (descriptor: FieldTypeDescriptor) => boolean;
}
```

### PreviewPanel

*const*

```ts
const PreviewPanel: react.ComponentType<PreviewPanelProps>;
```

### PreviewPanelProps

*interface*

```ts
interface PreviewPanelProps {
    schema: FormSchema;
    onClose: () => void;
    colorScheme?: 'light' | 'dark';
}
```

### PropertiesPanel

*const*

```ts
const PropertiesPanel: react.ComponentType<{
    className?: string;
}>;
```

### PropertyEditorProps

*interface*

What a host's property editor gets, for one setting of the selected field.

```ts
interface PropertyEditorProps {
    field: FieldDefinition;
    name: string;
    value: unknown;
    onChange: (value: unknown) => void;
    id: string;
    label: string;
}
```

### PropertyEditors

*type*

Host editors for field settings, by the setting's key (`placeholder`) or by
a type and key (`rating.max`), the second winning. One for a key a type
declares replaces the inspector's own control for it; one by type and key
for a key the type doesn't declare adds the setting, under More settings.

```ts
type PropertyEditors = Record<string, ComponentType<PropertyEditorProps>>;
```

### templates

*const*

```ts
const templates: FormTemplate[];
```

### TemplatesSource

*type*

The host's templates, as a list or as a function that fetches them, which
the gallery calls the first time it opens.

```ts
type TemplatesSource = HostTemplate[] | (() => Promise<HostTemplate[]>);
```

### Toolbar

*const*

```ts
const Toolbar: react.ComponentType<ToolbarProps>;
```

### ToolbarLayout

*type*

The builder's action bar.

### Responsive behaviour

The bar is laid out against the *builder's* width (supplied by FormBuilder,
which measures its own root), not the viewport, because the builder is
embedded in other people's pages. At 768px the old bar needed 883px: its
labelled buttons wrapped onto three lines inside a 40px bar and the code
view and language picker were pushed off-screen, unreachable.

- `wide`    — everything, with labels.
- `compact` — secondary actions become icon-only (still named for screen
              readers and on hover).
- `narrow`  — secondary actions move into a "More" menu.

Colour accents come from `.kwf-toolbar-*` classes in builder.css rather than
Tailwind literals, so they follow the theme.

```ts
type ToolbarLayout = 'wide' | 'compact' | 'narrow';
```

### ToolbarProps

*interface*

```ts
interface ToolbarProps {
    className?: string;
    onSave?: (schema: FormSchema) => void | Promise<unknown>;
    onViewCode?: () => void;
    onEditJson?: () => void;
    onToggleLeftDrawer?: () => void;
    onToggleRightDrawer?: () => void;
    layout?: ToolbarLayout;
    leftDrawerOpen?: boolean;
    rightDrawerOpen?: boolean;
}
```

### TreeView

*const*

```ts
const TreeView: react.ComponentType<{
    className?: string;
}>;
```

### useBuilderStore

*const*

State from the designer this component is part of, like any zustand hook.

It also carried the store methods (`getState`, `setState`, `subscribe`)
of a store no `<FormBuilder>` uses — each makes its own — so
`useBuilderStore.getState()` read and changed nothing on screen. To reach
a designer from outside, make its store with `createBuilderStore()` and
pass it as `store`.

```ts
const useBuilderStore: UseBuilderStore;
```

### UseBuilderStore

*type*

`useBuilderStore`: a hook, with a selector or without.

```ts
type UseBuilderStore = {
    (): BuilderState;
    <T>(selector: (state: BuilderState) => T, equalityFn?: (a: T, b: T) => boolean): T;
};
```

### useBuilderStoreApi

*function*

The store of the designer this component is part of.

```ts
function useBuilderStoreApi(): BuilderStore;
```

### verifyLicense

*function*

Verify a licence key against the current origin.

Never throws — a malformed key is "unlicensed", not a crash. The builder must
keep working either way; a licence check that breaks the product generates
support tickets, not sales.

```ts
function verifyLicense(key: string | undefined, host: string | LicenseHost, product: 'forms' | 'workflow', trust?: string | VerifyLicenseOptions): Promise<LicenseStatus>;
```

### VerifyLicenseOptions

*interface*

```ts
interface VerifyLicenseOptions {
    publicKeys?: Record<string, string>;
    revoked?: readonly string[];
    releaseDate?: string;
    product?: 'forms' | 'workflow';
}
```

## `@kraftwizard/forms-builder/pdf-export`

### downloadFormAsPDF

*function*

Export and trigger a browser download.

```ts
function downloadFormAsPDF(schema: FormSchema, config?: PDFExportConfig): void;
```

### exportFormToPDF

*function*

```ts
function exportFormToPDF(schema: FormSchema, config?: PDFExportConfig): jsPDF;
```

### PDFExportConfig

*interface*

```ts
interface PDFExportConfig {
    title?: string;
    includeDescription?: boolean;
    orientation?: 'portrait' | 'landscape';
    format?: 'a4' | 'letter' | [
        number,
        number
    ];
    labelFontSize?: number;
    valueFontSize?: number;
    margin?: number;
    pageNumbers?: boolean;
    font?: PDFFont;
    values?: Record<string, unknown>;
    direction?: 'ltr' | 'rtl';
    approvals?: Record<string, string>;
}
```

### PDFFont

*interface*

A TrueType font to draw the PDF's text with.

```ts
interface PDFFont {
    family: string;
    normal: string;
    bold?: string;
}
```

## `@kraftwizard/forms-builder/server`

### isExemptOrigin

*function*

True when this origin may run unlicensed without a watermark.

```ts
function isExemptOrigin(hostname: string): boolean;
```

### LicenseHost

*interface*

Where the page runs: its hostname and protocol, and whether in Electron. A bare hostname is an `https:` page.

```ts
interface LicenseHost {
    hostname: string;
    protocol?: string;
    electron?: boolean;
}
```

### LicensePayload

*interface*

A licence key's payload, format 2. `scripts/sign-license.mjs` writes its
keys in this order: `v`, `kid`, `customer`, `tier`, `product`, `domains`,
`subdomains`, `previews`, `allow`, `issued`, `updatesUntil`, leaving out an
optional key it has no value for. The signature covers the payload's bytes
as they are, so the order is the signer's convention, not something checked.

```ts
interface LicensePayload {
    v: 2;
    kid?: string;
    customer: string;
    tier: 'startup' | 'business' | 'enterprise' | 'internal' | 'saas' | 'oem';
    product?: LicenseProduct;
    domains: string[];
    subdomains?: boolean;
    previews?: string[];
    allow?: Array<'customDomains' | 'file' | 'electron'>;
    issued: string;
    updatesUntil: string;
}
```

### LicenseProduct

*type*

What a licence is for. Keys issued before products existed are for Forms.

```ts
type LicenseProduct = 'forms' | 'workflow' | 'suite';
```

### LicenseStatus

*type*

The result of a licence check: still `checking`, `licensed` with the key's
payload, or `unlicensed` with the reason.

```ts
type LicenseStatus = {
    state: 'checking';
} | {
    state: 'licensed';
    payload: LicensePayload;
    warning?: 'updates_lapsed';
} | {
    state: 'unlicensed';
    reason: string;
};
```

### verifyLicense

*function*

Verify a licence key against the current origin.

Never throws — a malformed key is "unlicensed", not a crash. The builder must
keep working either way; a licence check that breaks the product generates
support tickets, not sales.

```ts
function verifyLicense(key: string | undefined, host: string | LicenseHost, product: 'forms' | 'workflow', trust?: string | VerifyLicenseOptions): Promise<LicenseStatus>;
```

### VerifyLicenseOptions

*interface*

```ts
interface VerifyLicenseOptions {
    publicKeys?: Record<string, string>;
    revoked?: readonly string[];
    releaseDate?: string;
    product?: 'forms' | 'workflow';
}
```

## `@kraftwizard/forms-builder/locales/es`

### default

*const*

Spanish strings for the designer, with the built-in field types' names.
Pass as `messages` with `locale="es"`, or just set `locale="es"`: the
designer loads this pack itself the first time it runs in Spanish.

Draft: written by the KraftWizard team and not yet reviewed by a native
speaker. Field settings from the types' descriptors stay in English.

```ts
const default: Messages;
```

### es

*const*

Spanish strings for the designer, with the built-in field types' names.
Pass as `messages` with `locale="es"`, or just set `locale="es"`: the
designer loads this pack itself the first time it runs in Spanish.

Draft: written by the KraftWizard team and not yet reviewed by a native
speaker. Field settings from the types' descriptors stay in English.

```ts
const es: Messages;
```

# @kraftwizard/forms-components API reference

KraftWizard Components — accessible React form components

Every export of every entry point, with its declaration and documentation,
generated from the published types by `npm run api:docs -- --update`. Not
published: it lives beside the packages, and CI checks it is current.

- [`@kraftwizard/forms-components`](#kraftwizardforms-components)
- [`@kraftwizard/forms-components/google-map`](#kraftwizardforms-componentsgoogle-map)
- [`@kraftwizard/forms-components/catalogue`](#kraftwizardforms-componentscatalogue)

## `@kraftwizard/forms-components`

### AlertField

*const*

AlertField Component
Display alerts/notifications in forms

```ts
const AlertField: react.ForwardRefExoticComponent<FieldComponentProps<void, "alert"> & react.RefAttributes<HTMLDivElement>>;
```

### AutocompleteField

*const*

AutocompleteField — a text input that suggests options as you type
(ARIA combobox with a listbox popup).

- The value is the chosen option's own value, typed as declared.
- `allowCustomValue` (default `true`) decides whether text that matches no
  option is kept as the value. With it off, leaving the field restores the
  last chosen option — a backend can then rely on the value being one of
  the options; before, it could never tell a choice from free text.

```ts
const AutocompleteField: react__default.ForwardRefExoticComponent<FieldComponentProps<unknown, string> & react__default.RefAttributes<HTMLInputElement>>;
```

### BreadcrumbField

*function*

BreadcrumbField - Navigation breadcrumb trail.

Items come from `field.props.items`. Navigation is expressed with `href`;
per-item `onClick` callbacks were previously expected but a JSON schema
cannot supply a function.

```ts
function BreadcrumbField({ field }: FieldComponentProps<void, 'breadcrumb'>): react.JSX.Element;
```

### builtInDescriptors

*const*

Every built-in descriptor, for tooling that needs the table without
registering. Read-only: it was the very array that gets registered, so a
tool that edited an entry (a default, a label) changed every form on the
page.

```ts
const builtInDescriptors: readonly Readonly<FieldTypeDescriptor>[];
```

### builtInFieldTypes

*const*

Every registered type string, aliases included.

```ts
const builtInFieldTypes: string[];
```

### ButtonField

*const*

ButtonField Component
Button component for form actions

```ts
const ButtonField: react.ForwardRefExoticComponent<FieldComponentProps<void, string> & react.RefAttributes<HTMLButtonElement>>;
```

### CardField

*const*

CardField Component
Card container for grouping fields

```ts
const CardField: react.ForwardRefExoticComponent<FieldComponentProps<void, "card"> & react.RefAttributes<HTMLDivElement>>;
```

### CellField

*function*

CellField - Table/grid cell container.

Child fields arrive as already-rendered React nodes via `children`; the
renderer walks `field.children` and renders each one. An earlier version
expected a `FieldDefinition[]` plus a `renderContent` callback, which JSON
schemas cannot supply — so nested content never rendered.

```ts
function CellField({ field, children }: FieldComponentProps<void, 'cell'>): react.JSX.Element;
```

### CheckboxField

*const*

CheckboxField — a single on/off choice (Radix Checkbox).

Only a real `true` is on: a schema carrying the *string* "false" (the
designer used to save defaults as text) is truthy and rendered ticked.
Read-only is enforced here — browsers ignore `readonly` on checkboxes, so
a read-only consent box could be unticked.

```ts
const CheckboxField: react.ForwardRefExoticComponent<FieldComponentProps<boolean, string> & react.RefAttributes<HTMLButtonElement>>;
```

### CheckboxGroupField

*function*

CheckboxGroupField — several choices from visible options.

The value is an array of the chosen options' own values, typed as the
options declare them (they were stringified). Read-only is enforced here:
browsers ignore `readonly` on checkboxes.

```ts
function CheckboxGroupField({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<unknown[], 'checkboxGroup'>): react.JSX.Element;
```

### cn

*function*

Merge class names with Tailwind CSS classes
Handles conditional classes and merges conflicting Tailwind classes

```ts
function cn(...inputs: ClassValue[]): string;
```

### ColorField

*function*

ColorField - Color picker with presets and custom input.

Options come from `field.props` (see `ColorProps` in

```ts
function ColorField({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<string, 'color'>): react__default.JSX.Element;
```

### ColumnField

*const*

ColumnField — one column of a ColumnGroupField. Its `span` is its width
relative to the other columns; the group lays out the tracks, so any span
from 1 to 12 counts (only 1 to 6 used to map to anything).

```ts
const ColumnField: react.ForwardRefExoticComponent<FieldComponentProps<void, string> & react.RefAttributes<HTMLDivElement>>;
```

### ColumnGroupField

*const*

ColumnGroupField — fields side by side.

With column children the grid has one track per column on screen, each as
wide as the column's `span` (1–12) against the others'. It used
`props.columns` (default 2) while the designer adds and removes columns
without changing it, so a third column wrapped onto a row of its own; only
spans 1 to 6 meant anything; and a hidden column left a gap. Columns now
stack when the group is narrower than a phone, as they never did. A group
of cells keeps `columns` cells to a row — any number of them.

```ts
const ColumnGroupField: react.ForwardRefExoticComponent<FieldComponentProps<void, string> & react.RefAttributes<HTMLDivElement>>;
```

### componentMap

*const*

Type string to component, aliases included.

Derived from the descriptor table rather than hand-maintained, so it can no
longer drift from what is actually registered.

```ts
const componentMap: Readonly<{
    [k: string]: react.ComponentType<_kraftwizard_forms_core.FieldComponentProps<unknown, string>>;
}>;
```

### ContainerField

*const*

ContainerField Component
Generic container for grouping fields
Supports layout: 'row' for horizontal alignment and layout: 'column' for vertical (default)

In a row, each child takes its `columnSpan` share of the width (12 is the
whole row), or shares the row equally, wrapping onto a new line below
12rem. A child a condition hides takes no room. Every child used to get an
equal cell that never wrapped, its span ignored — and a hidden child's
empty cell left a hole.

```ts
const ContainerField: react__default.ForwardRefExoticComponent<FieldComponentProps<void, "container"> & react__default.RefAttributes<HTMLDivElement>>;
```

### DatePickerField

*const*

DatePickerField — a calendar date, stored as `YYYY-MM-DD`.

- Dates are local calendar dates end to end. Picking the 15th used to save
  the 14th anywhere east of UTC (India included), and a stored date showed
  a day early anywhere west of it.
- `minDate` / `maxDate` (a date or `'today'`), `disablePast` and
  `disableFuture` grey out days in the calendar *and* are validated (the
  descriptor's implied rules) — the designer offered all four and nothing
  read them.
- `dateFormat` sets the display pattern (`DD/MM/YYYY`, `DD-MMM-YYYY`, …);
  the stored value is always `YYYY-MM-DD`.
- A chosen date can be cleared, as the date-time and range pickers' can:
  an optional date, once set, could not be emptied again.

```ts
const DatePickerField: react.ForwardRefExoticComponent<FieldComponentProps<string, string> & react.RefAttributes<HTMLButtonElement>>;
```

### DateRangeField

*function*

DateRangeField — a start and end date, `{ start, end }` as `YYYY-MM-DD`.

Pick the start then the end on the calendar, or a preset. Presets used to
be computed with `toISOString()`, so "Today" could be yesterday east of
UTC; they now use local dates. Bounds follow the date picker (`minDate`,
`maxDate`, `disablePast`, `disableFuture`), and schema presets are
declarative: `{ label, days }`.

```ts
function DateRangeField({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<DateRangeValue, 'dateRange'>): react.JSX.Element;
```

### DateTimeField

*function*

DateTimeField — a date and a time, stored as local wall-clock
`YYYY-MM-DDTHH:mm` (the shape `<input type="datetime-local">` uses).

It used to store a UTC instant while reading the date part in UTC and the
time part in local time, so in India editing only the time of 15 Jan 02:00
saved 14 Jan 03:00. Both parts are now local. Zoned values written by
earlier versions (`…Z`) are still read, converted to local time.

Date bounds follow the date picker (`minDate`, `maxDate`, `disablePast`,
`disableFuture`); `minTime`/`maxTime` bound the time; `timeFormat` is
`'12h'` or `'24h'`.

```ts
function DateTimeField({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<string, 'datetime'>): react.JSX.Element;
```

### DividerField

*const*

DividerField Component
Visual separator line between form sections

The designer's Divider settings offer line style, thickness and colour. Those
were persisted to the schema and read by nothing — the divider always drew a
1px solid border token. They are honoured here.

```ts
const DividerField: react__default.ForwardRefExoticComponent<FieldComponentProps<void, string> & react__default.RefAttributes<HTMLHRElement>>;
```

### EmailField

*const*

EmailField — an email address input. Its format is checked by validation
(an implied `email` rule), not left to the browser.

```ts
const EmailField: react.ForwardRefExoticComponent<FieldComponentProps<string, string> & react.RefAttributes<HTMLInputElement>>;
```

### EmbeddedFormField

*function*

EmbeddedFormField - Embed another form's fields as a section of this one.

The child schema is supplied inline via `props.formSchema` or fetched from
`props.formUrl`. Its values form a record under this field's own key —
`{ billing: { street } }` — so the same section can be embedded twice, and
its fields are seeded, validated and submitted with the rest of the form:
a required field inside blocks submit like any other, reported as
`billing.street`.

Previously the fields rendered straight into the host form's top-level
keys, which the store had never compiled: they had no rules and no
defaults, and two copies of a section shared values and DOM ids.

Loading is bounded. A form that embeds itself, directly or through other
URLs, is shown once; nesting stops at `MAX_EMBED_DEPTH`; and a response
that is not a form schema (an API envelope, an error body) is reported
rather than rendered. Such a response used to make the renderer draw the
host form's own fields — the embed included — recursing until the tab froze.

```ts
function EmbeddedFormField({ field }: FieldComponentProps<void, 'embeddedForm'>): react.JSX.Element;
```

### FieldWrapper

*function*

```ts
function FieldWrapper({ field, error, disabled, readOnly, className, asGroup, inlineLabel, children, }: FieldWrapperProps): react.JSX.Element;
```

### FieldWrapperProps

*interface*

The shell every input field shares: wrapper, label, tooltip, error, helper
text, size — and the accessibility wiring, handed to the control through a
render prop.

Only 6 of 62 components used this; the rest hand-rolled the same markup,
and it drifted: nine linked no error to their control, six set no
`aria-invalid`, eight ignored the designer's CSS class (reading
`props.className` while the designer writes `field.className`), and the
designer's Tooltip and Size settings were read by nothing at all. Every
input renders through here now, so those behave the same everywhere.

Read component options from `field.props`; never expect them as top-level
props.

```ts
interface FieldWrapperProps {
    field: FieldDefinition;
    error?: string;
    disabled?: boolean;
    readOnly?: boolean;
    className?: string;
    asGroup?: boolean;
    inlineLabel?: boolean;
    children: (a11y: FieldA11y & {
        labelId: string;
    }) => ReactNode;
}
```

### FileInfo

*interface*

One chosen file. `file` is the browser's File, for uploading: `JSON.stringify`
writes it as `{}`, so post files with `toFormData(values)` (or upload them
yourself) rather than as JSON.

```ts
interface FileInfo {
    name: string;
    size: number;
    type: string;
    file: File;
}
```

### FileUploadField

*const*

FileUploadField — pick or drop files; the value is `FileInfo[]`.

`accept` and `maxSize` are checked in the browser only; check uploads on
the server too.

- Keyboard-operable: the file input stays in the tab order (visually
  hidden) inside a `<label>` drop zone. It was `display: none` under a
  click-only `div`, so there was no way to upload without a mouse.
- Rejected files (too large, wrong type, over `maxFiles`) are listed with
  the reason. They were dropped with only a console warning.
- `showPreview` shows image thumbnails.

```ts
const FileUploadField: react.ForwardRefExoticComponent<FieldComponentProps<FileInfo[], string> & react.RefAttributes<HTMLInputElement>>;
```

### HeaderCellField

*function*

HeaderCellField - Table/grid header cell.

Sorting is expressed declaratively via `props.sortable` / `props.sortDirection`;
an `onSort` callback was previously expected as a top-level prop, which a
JSON schema has no way to supply.

```ts
function HeaderCellField({ field }: FieldComponentProps<void, 'headerCell'>): react.JSX.Element;
```

### HeadingField

*const*

HeadingField Component
Section heading for forms

```ts
const HeadingField: react__default.ForwardRefExoticComponent<FieldComponentProps<void, string> & react__default.RefAttributes<HTMLHeadingElement>>;
```

### HTMLField

*function*

HTMLField - renders raw HTML content.

Secure by default: with no sanitizer configured this renders the content as
**escaped text**, not markup. To render real HTML, supply a sanitizer to
`KraftFormProvider`:

```tsx
import { sanitize } from '@kraftwizard/sanitize-dompurify';
<KraftForm schema={schema} sanitize={sanitize} />
```

This replaces an earlier regex "sanitizer" that stripped `<script>` tags and
quoted `on*=` handlers — trivially defeated by unquoted handlers, `<svg
onload>`, `javascript:` URLs and `<iframe srcdoc>`.

The server and the hydrating client render the content as text, and the
sanitized HTML replaces it once the page is live. DOMPurify needs a DOM, so
on the server it sanitized to nothing, and React kept that empty markup
through hydration: in Next.js or Remix the field stayed blank for good.

```ts
function HTMLField({ field }: FieldComponentProps<void, 'html'>): react.JSX.Element;
```

### ImageField

*const*

ImageField Component
Display static images in forms

```ts
const ImageField: react__default.ForwardRefExoticComponent<FieldComponentProps<void, "image"> & react__default.RefAttributes<HTMLImageElement>>;
```

### LabelField

*const*

LabelField Component
Static text label for display

```ts
const LabelField: react.ForwardRefExoticComponent<FieldComponentProps<void, "label"> & react.RefAttributes<HTMLLabelElement>>;
```

### LinkField

*const*

LinkField — a link in a form.

The URL passes through `safeUrl`: it was rendered as written, so a schema
link to `javascript:alert(document.cookie)` ran script when clicked (React
18 only warns). An unsafe URL renders the text without a link.

```ts
const LinkField: react.ForwardRefExoticComponent<FieldComponentProps<void, string> & react.RefAttributes<HTMLAnchorElement>>;
```

### MatrixField

*function*

MatrixField - Grid-based input for surveys and multi-dimensional data.

Options come from `field.props` (see `MatrixProps` in

```ts
function MatrixField({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<MatrixValue, 'matrix'>): react.JSX.Element;
```

### MenuField

*function*

```ts
function MenuField({ field, disabled }: FieldComponentProps<void, 'menu'>): react.JSX.Element;
```

### ModalField

*function*

ModalField — fields inside a dialog, opened by a trigger button
(`triggerLabel`) or open on load (`defaultOpen`).

Built on Radix Dialog (portal, focus trap, focus restore, scroll lock).

- After a failed submit it opens itself when a field inside has an error,
  and its trigger shows an error mark. Content of a closed dialog is not
  mounted, so such an error used to be invisible.
- In the designer the content is shown inline, so its fields can be
  selected and edited; a closed dialog left them unreachable.

```ts
function ModalField({ field, children }: FieldComponentProps<void, 'modal'>): react.JSX.Element;
```

### MultiSelectField

*function*

MultiSelectField — choose several options from a dropdown, shown as chips.

An ARIA combobox controlling a multi-select listbox: arrow keys move
through the options, Enter or Space toggles one, Escape closes, Backspace
removes the last chip. It used to be a stack of clickable `div`s with the
selection drawn as "☑"/"☐" characters — invisible to a screen reader and
unusable from a keyboard.

Values keep their type (numbers stay numbers), and read-only is enforced.

```ts
function MultiSelectField({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<unknown[], 'multiselect'>): react__default.JSX.Element;
```

### NumberField

*const*

NumberField — a numeric input. `min`/`max` are enforced by validation
(implied rules); clearing stores `null`, never 0, so "empty" and "zero"
stay distinct.

```ts
const NumberField: react__default.ForwardRefExoticComponent<FieldComponentProps<number | null, string> & react__default.RefAttributes<HTMLInputElement>>;
```

### NumberFormatField

*const*

NumberFormatField — a number shown formatted (currency, percentage,
grouped decimal) and edited as plain digits.

Percentages are stored as fractions (12.5% → 0.125) and always edited as a
whole percent. Editing used to show "12.5" and then read "15" back as 15 —
1500% — unless the user happened to type the % sign.

```ts
const NumberFormatField: react__default.ForwardRefExoticComponent<FieldComponentProps<number | null, "numberFormat"> & react__default.RefAttributes<HTMLInputElement>>;
```

### PanelField

*const*

PanelField — a titled group of fields, optionally collapsible.

- `defaultOpen` is honoured. The open state was initialised to `true` and
  passed as Radix's controlled `open`, so every panel started open.
- Collapsed content stays mounted (hidden), and the panel opens itself
  after a failed submit when a field inside it has an error. A collapsed
  panel used to unmount its fields, so a required field inside it blocked
  the submit with no error visible anywhere.
- The title is a heading *containing* the toggle button (the accordion
  pattern); it was a heading inside a button, which is invalid.
- In the designer it is always open, with a plain heading: a panel set to
  start closed hid its fields from the canvas, where they could not be
  selected, and its toggle was a tab stop the canvas had no use for.

```ts
const PanelField: react.ForwardRefExoticComponent<FieldComponentProps<void, "panel"> & react.RefAttributes<HTMLDivElement>>;
```

### parseByteSize

*function*

A size limit in bytes: a number of bytes, or text with a unit ("5MB",
"500 KB"). `maxSize: "5MB"` used to be read as `Number("5MB")`, NaN, which
no file is larger than — so the limit never applied.

```ts
function parseByteSize(value: unknown, fallback: number): number;
```

### PasswordField

*const*

PasswordField — a password input with a show/hide toggle.

```ts
const PasswordField: react.ForwardRefExoticComponent<FieldComponentProps<string, string> & react.RefAttributes<HTMLInputElement>>;
```

### PatternFormatField

*function*

PatternFormatField - Input with pattern-based formatting.

Examples: phone numbers, SSNs, credit cards, dates. The *raw* value — only
the characters typed into the pattern's slots — is what reaches the form
store; the mask is presentation only.

- Edits are read against the text the field showed (see `applyEdit`), so a
  mask's literal digits are never mistaken for input: `+1 (###) ###-####`
  with 5551234567 typed stores 5551234567. It used to store 1111111115.
- Slots take digits, with the numeric keyboard on phones, unless
  `accept: 'alphanumeric'`. They used to take letters in a phone mask.
- A partly filled value is invalid (the type's implied rule), so a
  half-typed number no longer passes `required`.
- The caret stays where the user was typing instead of jumping to the end.
- The text is derived from the value during render, so a server-rendered
  edit form shows it rather than a blank input.

Options come from `field.props` (see `PatternFormatProps` in

```ts
function PatternFormatField({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<string, 'patternFormat'>): react__default.JSX.Element;
```

### PhoneField

*const*

PhoneField — a phone number with its country calling code.

The value is E.164, `+919876543210`: one unambiguous string a backend or an
SMS provider accepts as-is. It used to store the US display format
"(555) 123-4567" with no calling code at all (the "+1" shown in front was
decoration), cut every number to ten digits, and applied US grouping to
every country.

```ts
const PhoneField: react__default.ForwardRefExoticComponent<FieldComponentProps<string, string> & react__default.RefAttributes<HTMLInputElement>>;
```

### PlaceholderField

*function*

```ts
function PlaceholderField({ field }: FieldComponentProps<void, 'placeholder'>): react.JSX.Element;
```

### ProgressCircleField

*function*

ProgressCircleField - Circular progress indicator.

Options come from `field.props` (see `ProgressCircleProps` in

```ts
function ProgressCircleField({ field, value: runtimeValue, }: FieldComponentProps<number, 'progressCircle'>): react.JSX.Element;
```

### ProgressField

*const*

ProgressField Component
Display progress bar or circle

```ts
const ProgressField: react.ForwardRefExoticComponent<FieldComponentProps<number, "progress"> & react.RefAttributes<HTMLDivElement>>;
```

### QRCodeField

*const*

QRCodeField — type text or a URL and see its QR code, with a PNG download.

Options: `size` (pixels), `level` (error correction L/M/Q/H), `fgColor`,
`bgColor`, `includeMargin`. The empty-state placeholder follows the theme
(it was hard-coded light grey, glaring in a dark theme).

A value longer than the code can hold is explained in place of the code.
The encoder throws on it during render, so pasting a long vCard or URL
took the whole form down — and, behind an error boundary, still replaced
this field, input and all, with nowhere to shorten the value.

```ts
const QRCodeField: react.ForwardRefExoticComponent<FieldComponentProps<string, "qrcode"> & react.RefAttributes<HTMLInputElement>>;
```

### RadioGroupField

*const*

RadioGroupField — a single choice from visible options (Radix RadioGroup).

Option values keep their type (items are keyed by position; see
`SelectField`). Read-only is enforced here: browsers ignore `readonly` on
radios, so a "read only" choice could be changed with a click.

```ts
const RadioGroupField: react.ForwardRefExoticComponent<FieldComponentProps<unknown, string> & react.RefAttributes<HTMLDivElement>>;
```

### RangeField

*function*

RangeField — a `{ min, max }` pair chosen with two handles.

Built on Radix Slider with two thumbs. The previous handles were `div`s
that claimed `role="slider"` but only responded to a mouse: no keyboard,
no touch, still focusable when disabled, and read-only ignored.
`showLabels` prints the bounds under the track; `showInputs` adds number
inputs for exact values, applied when the input is left or Enter is
pressed: applied on each keystroke, typing 75 into Max with Min at 20 went
through 7, which swapped the ends.

```ts
function RangeField({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<RangeValue, 'range'>): react.JSX.Element;
```

### RatingField

*const*

RatingField — 1 to `max` stars (or hearts, via `icon`), as a radio group.

Unrated is `null`, not 0, so a required rating can fail: the default of 0
counted as a value and an untouched required rating submitted. The fill
colour is the `--kwf-rating` theme token (it was a hard-coded Tailwind
yellow).

With `allowHalf`, a click on a star's left half and each arrow key step by
halves. The star holding the value — 4 for 3.5 — is the group's one tab
stop, and the arrow keys move focus with the value: they changed the value
and left focus behind, and a value of 3.5 left no star reachable at all.

```ts
const RatingField: react__default.ForwardRefExoticComponent<FieldComponentProps<number | null, string> & react__default.RefAttributes<HTMLDivElement>>;
```

### registerAllComponents

*function*

Register all built-in components.

Idempotent. A type (or alias) registered by someone else — an app's own
`text` or `dropdown` — is kept unless `override` is set: the designer
registers the set when it loads, and that used to undo an app's types
across the whole page.

```ts
function registerAllComponents(options?: {
    override?: boolean;
}): void;
```

### RepeaterField

*function*

RepeaterField — a repeatable group of fields.

### The item template

The fields dropped into the repeater in the designer (`field.children`) are
the template every item repeats. The repeater previously read its template
only from `props.fields`, which no editor could set, and ignored its
children — so a repeater built in the designer could never hold anything.
`props.fields` is still honoured for schemas written by hand against the
old contract.

The descriptor declares `ownsChildValues`, so the form store does not treat
template fields as form fields: their values live inside this field's array,
keyed by each template field's `name` (falling back to `id`), like every
other value in the library.

### Rendering

Each item renders its fields through the registry, so a date is a date
picker and a select is a select — items were previously a column of plain
text inputs whatever type was declared. Template fields honour `columnSpan`
through the shared layout helpers.

In the designer the template itself is shown (the `children` the canvas
decorated), so its fields can be selected, edited and dropped into. Layout
containers inside the template (a Panel grouping an item's fields) render
per item too.

### Validation and conditions

Template fields keep their own rules: a required SKU is required in every
line. The form store validates each one per item under its item path
(`lines.0.sku`), so each error shows under its own control, blocks submit,
and reaches `onError` naming the exact item. Errors move with their item
when items are reordered or removed.

A template field's conditions read the item's own fields first, so "show
Serial number when Type is Hardware" follows each item's own Type.

```ts
function RepeaterField({ field, value, onChange, onBlur, error, disabled, readOnly, children, }: FieldComponentProps<Item[], 'repeater'>): react__default.JSX.Element;
```

### ResetField

*const*

ResetField - Form reset button

```ts
const ResetField: react__default.ForwardRefExoticComponent<FieldComponentProps<void, "reset"> & react__default.RefAttributes<HTMLButtonElement>>;
```

### RichTextField

*function*

RichTextField - Simple rich text editor using contentEditable
Note: For production, consider integrating Tiptap, Slate, or Quill

Options come from `field.props` (see `RichTextProps` in

```ts
function RichTextField({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<string, 'richtext'>): react__default.JSX.Element;
```

### SearchField

*const*

SearchField — a text input with a search icon and a clear button.

The clear button used to work on a disabled or read-only field, wiping a
value the user was not allowed to change.

```ts
const SearchField: react.ForwardRefExoticComponent<FieldComponentProps<string, string> & react.RefAttributes<HTMLInputElement>>;
```

### SelectField

*const*

SelectField — a single-choice dropdown (Radix Select).

Option values keep their type: Radix needs string item values, so items
are keyed by position and the option's own value is emitted. Stringifying
them turned `{ value: 1 }` into `"1"` on submit and broke conditions
comparing against the number.

```ts
const SelectField: react.ForwardRefExoticComponent<FieldComponentProps<unknown, string> & react.RefAttributes<HTMLButtonElement>>;
```

### SignatureField

*function*

```ts
function SignatureField({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<string, 'signature'>): react__default.JSX.Element;
```

### SliderField

*const*

SliderField — a number chosen on a track (Radix Slider).

`showMarks` draws tick marks at each step (at most 21, else evenly spaced),
which the designer offered and nothing drew. The value, `min`/`max` and
read-only are enforced; the thumb carries the label and error wiring,
since it is the focusable part.

```ts
const SliderField: react.ForwardRefExoticComponent<FieldComponentProps<number, "slider"> & react.RefAttributes<HTMLSpanElement>>;
```

### SlotField

*function*

SlotField - Named slot for template composition.

Child fields arrive as already-rendered React nodes via `children`. An
earlier version expected a `FieldDefinition[]` plus a `renderContent`
callback, which JSON schemas cannot supply.

```ts
function SlotField({ field, children }: FieldComponentProps<void, 'slot'>): react.JSX.Element;
```

### SpacerField

*const*

SpacerField Component
Empty space for layout purposes

```ts
const SpacerField: react.ForwardRefExoticComponent<FieldComponentProps<void, string> & react.RefAttributes<HTMLDivElement>>;
```

### StaticTextField

*const*

StaticTextField Component
Display static text/HTML content in forms

Secure by default, on the same terms as `HTMLField`: with `html: true`
but no sanitizer configured on `KraftFormProvider`, the content renders as
escaped text rather than markup. Opt in with `@kraftwizard/sanitize-dompurify`.
As there, the server renders the text and the HTML follows hydration.

```ts
const StaticTextField: react.ForwardRefExoticComponent<FieldComponentProps<void, "staticText"> & react.RefAttributes<HTMLDivElement>>;
```

### SwitchField

*const*

SwitchField — an on/off toggle (Radix Switch). Only a real `true` is on;
read-only is enforced here, as for `CheckboxField`.

```ts
const SwitchField: react.ForwardRefExoticComponent<FieldComponentProps<boolean, string> & react.RefAttributes<HTMLButtonElement>>;
```

### TabField

*const*

TabField Component
Individual tab within TabsField

```ts
const TabField: react__default.ForwardRefExoticComponent<FieldComponentProps<void, string> & react__default.RefAttributes<HTMLDivElement>>;
```

### TableField

*function*

TableField — rows of cells under typed columns; the value is an array of
row records keyed by column id.

- Opens with `minRows` rows (it opened empty, showing only "Add row").
- Every cell control is named by its column and row; they had no label.
- Number columns store numbers (they stored strings), empty is `null`.
- Read-only is enforced for editing, adding, removing and reordering.

A worksheet is a table too. `fixedRows` sets its rows, whose number can't
change; a column is filled by the person, preset (`kind: 'readOnly'`), or
worked out per row (`kind: 'computed'`, by the form, on a server as well);
`total` adds a footer and `columnGroups` headers above the columns. Such a
table turns into a card per row on a narrow form.

```ts
function TableField({ field, value, onChange, onBlur, error, disabled, readOnly, }: FieldComponentProps<Row[], 'table'>): react.JSX.Element;
```

### TabsField

*const*

TabsField Component
Tabbed container for form sections

```ts
const TabsField: react__default.ForwardRefExoticComponent<FieldComponentProps<string, string> & react__default.RefAttributes<HTMLDivElement>>;
```

### TagsField

*const*

TagsField — free-form tags: type and press Enter or comma, with optional
`suggestions` offered as a listbox (arrow keys to choose). Duplicates are
ignored and `maxTags` caps the list.

The suggestion list used to position itself against whatever ancestor
happened to be positioned, and had no listbox semantics or keyboard
support.

```ts
const TagsField: react__default.ForwardRefExoticComponent<FieldComponentProps<string[], string> & react__default.RefAttributes<HTMLInputElement>>;
```

### TextareaField

*const*

TextareaField — multi-line text input, with an optional character counter
(`showCounter`), which the designer offered and nothing drew.

```ts
const TextareaField: react.ForwardRefExoticComponent<FieldComponentProps<string, "textarea"> & react.RefAttributes<HTMLTextAreaElement>>;
```

### TextField

*const*

TextField — a single-line text input.

`minLength`, `maxLength` and `pattern` are also enforced by validation
(the descriptor's `impliedRules`); the form renders with `noValidate`, so
as bare HTML attributes they never ran. The browser still tests `pattern`
as the value changes, so a pattern that could backtrack exponentially is
left off the input, as validation leaves it out.

```ts
const TextField: react.ForwardRefExoticComponent<FieldComponentProps<string, string> & react.RefAttributes<HTMLInputElement>>;
```

### TimePickerField

*const*

TimePickerField — a time of day, stored as 24-hour `HH:mm`.

Chosen with labelled hour / minute / AM-PM selects in a popover:
keyboard-, screen-reader- and touch-friendly, which the previous pair of
unlabelled scrolling button columns was not. `minuteStep` sets the minute
interval and `use24Hour` the clock; the designer used to write
`timeFormat` and `minuteStep`, and the component read neither.

```ts
const TimePickerField: react.ForwardRefExoticComponent<FieldComponentProps<string, string> & react.RefAttributes<HTMLButtonElement>>;
```

### toFormData

*function*

A form's submitted values as `FormData`, with the files themselves in it.

A file field's value holds the browser's File objects, which
`JSON.stringify` writes as `{}`: posting the values as JSON drops every
file. Here a file field's files go under its name; a value that is text,
a number or true/false goes as text; anything else — a range, a list, a
repeater's items, with their files' details — as JSON, and a file inside a
repeater item under its item path (`lines.0.doc`). Empty values are left
out.

```ts
onSubmit: (values) => fetch('/api/apply', { method: 'POST', body: toFormData(values) })
```

```ts
function toFormData(values: Record<string, unknown>, form?: FormData): FormData;
```

### TooltipField

*const*

TooltipField — an information icon whose content shows on hover, on
keyboard focus, and on a tap.

The trigger was a `<span>` holding only an `aria-hidden` icon: not
focusable, with no name, and Radix's tooltip ignores touch — so keyboard,
screen-reader and phone users could not reach the content at all. It is
now a button named by the field's label; focus or a tap opens it, a second
tap or Escape closes it, and while open the content describes the button.

```ts
const TooltipField: react.ForwardRefExoticComponent<FieldComponentProps<void, string> & react.RefAttributes<HTMLButtonElement>>;
```

### UrlField

*const*

UrlField — a web address.

The stored value is always a full URL. The `https://` shown in front used
to be decoration only: typing "www.example.com" stored exactly that, with
no scheme, and pasting a full URL displayed "https:// https://…". Now the
prefix shows only while the value has no scheme, and is added to the value
when the field is left.

```ts
const UrlField: react.ForwardRefExoticComponent<FieldComponentProps<string, string> & react.RefAttributes<HTMLInputElement>>;
```

### WizardField

*const*

WizardField Component
Multi-step form wizard.

The step indicator is a real tablist: each step is a `tab` with
`aria-selected` and `aria-controls`, and the content region is a
`tabpanel` labelled by the active step. Previously it was a row of plain
buttons with no relationship to the content they switched.

```ts
const WizardField: react__default.ForwardRefExoticComponent<FieldComponentProps<number, "wizard"> & react__default.RefAttributes<HTMLDivElement>>;
```

### WizardStepField

*const*

WizardStepField Component
Individual step within WizardField

```ts
const WizardStepField: react__default.ForwardRefExoticComponent<FieldComponentProps<void, "wizardStep"> & react__default.RefAttributes<HTMLDivElement>>;
```

## `@kraftwizard/forms-components/google-map`

### default

*function*

Register the `googleMap` field type. Call after `registerAllComponents()`.

```ts
function default(): void;
```

### googleMapDescriptor

*const*

Google Maps field, behind its own entry point.

`@react-google-maps/api` is an **optional** peer dependency. If it were
imported from the package's main entry, every consumer who has not installed
it would fail to build — bundlers resolve the whole import graph statically,
so a missing specifier is a hard error even for a component that is never
rendered. `React.lazy` does not help: it defers *execution*, not
*resolution*. A subpath removes it from the graph.

```bash
npm install

```ts
const googleMapDescriptor: FieldTypeDescriptor;
```

### GoogleMapField

*const*

GoogleMapField - Google Maps location picker with geocoding.

Needs a Google Maps API key, from the `apiKey` prop or a build-time
`REACT_APP_GOOGLE_MAPS_API_KEY`. Without one it says so, keeps the
coordinate inputs, and requests no script — it used to request one with an
empty key.

```ts
const GoogleMapField: react.ForwardRefExoticComponent<FieldComponentProps<MapCoordinates | null, string> & react.RefAttributes<HTMLDivElement>>;
```

### MapCoordinates

*interface*

```ts
interface MapCoordinates {
    lat: number;
    lng: number;
    address?: string;
}
```

### registerGoogleMap

*function*

Register the `googleMap` field type. Call after `registerAllComponents()`.

```ts
function registerGoogleMap(): void;
```

## `@kraftwizard/forms-components/catalogue`

### builtInDescriptors

*const*

Every built-in type, with its settings and which shared ones apply: the
main entry's `builtInDescriptors`, without `component` and the behaviour
that needs one.

```ts
const builtInDescriptors: readonly Readonly<FieldTypeData>[];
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

### FieldTypeData

*type*

A built-in type's descriptor, without what needs React: its component, and the behaviour beside it in `./register`.

```ts
type FieldTypeData = Omit<FieldTypeDescriptor, 'component'>;
```

### PROPERTIES

*const*

```ts
const PROPERTIES: Record<string, PropertySpec[]>;
```

### supportsFor

*function*

Shared settings per type, derived from what the type is.

```ts
function supportsFor(type: string, isInput: boolean): SharedPropertySupport;
```

### ValueKind

*type*

The shape of value a type takes, as a submission carries it.

```ts
type ValueKind = 'string' | 'number' | 'boolean' | 'choice' | 'choices' | 'record' | 'records';
```

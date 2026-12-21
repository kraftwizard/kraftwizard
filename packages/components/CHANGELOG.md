# @kraftwizard/forms-components

## 0.2.0

`@kraftwizard/forms-components` is the set of 64 built-in field types that `@kraftwizard/forms-core` renders: inputs, choices, dates, files, layout containers and display blocks. Call `registerAllComponents()` to register them.

**Highlights**

- One contract for every input: each shares `FieldWrapper` for its label, tooltip, size, help text and linked error, and read-only is enforced.
- Date, time, date-time and range pickers share an accessible calendar with keyboard navigation, month and year lists, a clear button and the locale's first day of the week. Its days keep AA contrast with or without the host's CSS reset: today's date no longer sits on the browser's button grey.
- `table` draws technical worksheets: preset cells as text with real row headers, computed cells as results, a footer of totals, headers above the columns, and a card per row on a narrow form. `number` and `text` take `displayOnly`, a computed result shown as a labelled value; `number` takes `unit` and `decimals`.
- Values are stored in portable shapes: Date & Time as local `YYYY-MM-DDTHH:mm`, phone numbers as valid E.164, option values with their own type, and formatted numbers at the precision shown.
- File fields post with `toFormData(values)`, and `maxSize` accepts a unit, such as `"5MB"` (`parseByteSize`).
- Keyboard and screen reader support: Multi-select, Autocomplete and Tags are ARIA comboboxes, and the rich-text toolbar, wizard step list, rating and tooltip work by keyboard.
- Server rendering: HTML fields, formatted numbers and pattern inputs show their content on the server and hydrate without a mismatch.
- `styles.css` is scoped to the form root, so it no longer restyles the host app, and it honours `prefers-reduced-motion` and print.
- Tree-shaking works: with Rollup or esbuild, `import { TextField }` keeps about 4 KB of the package.
- Installs and type-checks cleanly on React 19.
- A schema prop of the wrong type is ignored rather than failing the field, and a QR code value past its capacity explains itself instead of breaking the form.

**Installing:** `@kraftwizard/forms-core` is a peer dependency, so install both (`npm install @kraftwizard/forms-core @kraftwizard/forms-components`): your app and the components share one copy of the form engine, with your own field types registered in it.

**Upgrading:** this is the first published release, so there is nothing to migrate. If you tried a preview build, the details below include a migration note for each change that affects it.

The full list of changes follows.

### Details

#### Minor Changes

- Make the designer place fields where the user means.

  **Structural rules on descriptors.** Four new optional `FieldTypeDescriptor`
  flags let a type state its structure, and the designer enforces them:

  - `allowedChildTypes`: Tabs accepts only Tabs, a Wizard only Wizard Steps. A
    field dropped straight onto either goes into its last tab or step, and one
    is created if there are none. These fields used to be saved and never shown.
  - `allowedParentTypes`: a Tab, Wizard Step, Column, Cell or Header Cell placed
    anywhere else joins the nearest valid ancestor, or a new one wraps it. It
    used to become an orphan that rendered as nothing.
  - `starterChildren`: Tabs arrives with its first tab, a Wizard with its first
    step, and Columns with its columns (each column is its own drop target).
  - `ownsChildValues`: a container whose children are a template, not form
    fields. The Repeater sets it.

  Custom container types can declare the same flags.

  **Drops land before _or_ after.** Releasing on a field's lower half inserts
  after it, and the drop line shows which side. Every drop used to insert before
  its target.

  **Click-to-add no longer nests.** A palette click goes inside a container only
  when the user selected that container. Adding a container used to select it,
  so each following click went one level deeper.

  **Responsive designer.** The builder measures its own width rather than the
  viewport, so it adapts inside any host layout:

  - _Wide_ (≥ 1180px): both panels are docked.
  - _Compact_ (900–1179px): the palette becomes a drawer, and the inspector
    narrows to 300px.
  - _Narrow_ (< 900px): both panels are drawers, and secondary toolbar actions
    move into a "More" menu.

  Adding a field closes the palette drawer. Tapping a field opens the inspector.

  **Also in the builder:**

  - A `sanitize` prop on `FormBuilder`: with it, HTML fields render as HTML on
    the canvas and in Preview.
  - Accessible dialogs replace `window.confirm` for Clear and for loading a
    template (focus trap, Escape, focus restored).
  - Drawer toggles report `aria-expanded`, and the device switcher reports
    `aria-pressed`.
  - The language picker now sets `settings.locale`.
  - Default values get an editor matched to the field type: a checkbox for
    booleans, a number input for numbers, option pickers for choices. Stored
    string defaults are repaired on load.
  - Select and its aliases have a Placeholder editor, and options can be
    reordered.
  - The inert CSS "Width" number/unit control is removed. Column span is how
    width works.
  - Hover actions show only on the innermost field under the pointer.
  - The form title lines up with field labels, the canvas no longer shifts when
    it starts scrolling, and chromeless containers get a dashed outline.
  - Every card shows its type, and the tree view names unnamed containers by
    type rather than generated id.

- The colour field reads and saves every notation it offers: `hsl(…)` values show their colour (the swatch stayed black), typed `rgb(…)` and `hsl(…)` text is saved in the field's `format`, and comma or space syntax both work. An untouched colour field is now empty rather than `#000000`, so a required one can fail; without the text input, the swatch is the labelled control.
- `@kraftwizard/forms-components/catalogue` gives the built-in types as data, with no React and no "use client": `builtInDescriptors` without `component`, `PROPERTIES`, `supportsFor` and `builtInTypeFacts`, for tools that read them on a server.
- `@kraftwizard/forms-components/styles.layer.css`: the same rules as `styles.css`, inside a `kwf` cascade layer placed after `base` and before `components` and `utilities`. In an app on Tailwind v4, whose Preflight is in `base` and utilities in `utilities`, the form's unlayered rules beat the app's utilities, so a `bg-*` on a field did nothing; with the layered file they win, and the Preflight still doesn't restyle the form. Import it before your own CSS. `styles.css` is unchanged and stays the default: its rules beat an app's global `button {}` or `input {}`, which a layered stylesheet would lose to.
- `table` draws worksheets: preset cells as text with real row headers, computed cells as results, entered cells with their own errors, a footer of totals, headers above the columns, and a card per row on a narrow form. `number` and `text` take `displayOnly`, a computed value shown as a labelled result rather than an input; `number` takes `unit` and `decimals`. `headerCell` takes `rowSpan`. A read-only repeater's items can't be typed in. A worksheet's text for an inbox or a CSV reads by its columns, with its totals. A plain table is drawn as it was.
- `<KraftForm>` draws a Submit button after the fields when the schema has inputs and nothing that submits it — no submit button, no wizard. It is labelled in the form's locale; `submitLabel="Send"` relabels it and `submitLabel={false}` turns it off (hosts that add their own button should pass `false`). `<FormRenderer submitLabel>` does the same, off by default. A field type declares that it submits the form with `submitsForm(props)` in its descriptor; the `button` (as a submit button) and `wizard` types do.
- Post files with `toFormData`, and read size limits written with their unit.

  A file field's value holds the browser's `File` objects, which
  `JSON.stringify` writes as `{}`: the obvious
  `fetch(url, { body: JSON.stringify(values) })` silently dropped every file, and
  nothing shipped to send them. `toFormData(values)` builds `FormData` with the
  files themselves under their field's name (a file inside a repeater item under
  its item path, `lines.0.doc`) and the other values as text or JSON.

  `maxSize: "5MB"` was read as `Number("5MB")`, NaN, so no file was ever too
  large; a size with its unit ("5MB", "500 KB") is now read as such
  (`parseByteSize` is exported). The value shape is documented, and that `accept`
  and `maxSize` are checked in the browser only.

- `@kraftwizard/forms-core` is now a peer dependency of the components and the designer, not a dependency of each. An app that renders forms and embeds the designer gets one copy of the form engine, so the field types it registers, its expression evaluator and its schemas are the ones the components and the designer use, and the engine downloads once. Install it beside them: `npm install @kraftwizard/forms-core @kraftwizard/forms-components @kraftwizard/forms-builder`. npm 7 and later and pnpm 8 and later install a missing peer for you; Yarn asks you to add it. The forms packages now release as one fixed version, so their peer ranges always match.
- A repeater's `minItems` and a table's `minRows` items now come with the form's starting values, so a fresh form is not made dirty or reported as changed by them, and they come back after a reset. A record loaded with fewer items than the minimum no longer passes submit. Items and rows keep their elements — and the focus in them — when moved or removed. A type's `defaultValue` function now also receives the field.
- Matrix answers are keyed so they stay put: rows and columns may be `{ value, label }`, so rewording a label keeps its answers; text, number and select cells are stored under their row (`{ row: { column: value } }`) instead of a flat `row-column` key, where "A-B" + "C" and "A" + "B-C" collided (flat keys saved earlier are still read); and a required matrix needs every row answered. Field types can say what counts as unanswered with the new `FieldTypeDescriptor.isEmpty`. The PDF export prints the labels of keyed rows and columns.
- `registerAllComponents()` keeps field types and aliases registered by someone else — an app's own `text` or `dropdown` — unless called with `{ override: true }`. The designer registers the set when it loads, and that used to undo an app's types across the page. Removing a type no longer deletes an alias another type has taken, and in development replacing a registered type is reported.
- Validate the fields inside each repeater item.

  Fields in a repeater's template now keep their own rules in every item. A
  required SKU is required on every invoice line. Before this, those rules were
  ignored at submit.

  - **Errors per item.** Each item field is validated under its own path
    (`lines.0.sku`), and its error shows under its own control. A failed submit
    is blocked and `onError` reports each item by path, e.g.
    `{ 'lines.1.sku': 'This field is required' }`. `itemFieldPath()` builds the
    same key.
  - **Errors move with their item.** Reordering or removing an item keeps each
    error attached to the item it describes. The new store action
    `remapItems(containerKey, order)` does this.
  - **Conditions per item.** An item field's conditions read that item's own
    fields first. "Show Serial when Type is Hardware" follows each line's Type.
  - **Layout containers inside the template now render.** A Panel grouping an
    item's fields renders per item, and its fields hold values and validate.
  - Item fields get the registry's `defaultProps` and style overrides, like any
    other field. Each has a unique `name`, so native radios in different items
    no longer act as one group.

  New hook: `useFormState(selector)` subscribes a custom component to a slice
  of form state. Import it instead of importing `zustand` directly.
  `@kraftwizard/forms-components` did the latter without declaring the dependency, which
  breaks under strict package managers such as pnpm.

- A form tells its host how a respondent moves through it, for funnels and drop-off (all optional, none firing for what code does):

  - `handlers.onStepChange(from, to)` when they move between a wizard's steps — Next, Previous, a step's tab, or back to the step holding an error after a failed submit. Steps are `{ wizard, index, id, label }` (`FormStepInfo`).
  - `handlers.onFieldFocus(key)` and `handlers.onFieldBlur(key)` when focus enters and leaves a field, by its value key (`lines.0.sku` in a repeater row). Moving within a field or into its popup isn't reported again. Built-in fields mark their root with `data-kwf-field`; a custom type can do the same.
  - `handlers.onPartial({ values, currentStep, furthestStep })` for unfinished responses, on a form with `settings.partialSubmissions: true`: debounced (`partialDebounceMs`, 2 s by default), flushed when the page is hidden or the form goes away, and stopped once the form is submitted. The values are what a submit would send, without any field marked `sensitive: true` (new on fields) or of a sensitive type (password and signature; `sensitive` on a type descriptor). The store's `getPartialValues()` gives the same values.

- Component fixes, and every input on one contract.

  **Behaviour changes (check stored data):**

  - **Date & Time stores local wall-clock time,** `YYYY-MM-DDTHH:mm`, not a
    UTC instant. Values written by earlier versions are still read.
  - **Phone stores E.164,** `+919876543210`, including the calling code.
    Formatting is per country and numbers are no longer cut to 10 digits.
    Legacy values are read.
  - **URL stores the full address.** A missing scheme is added when the field
    is left.
  - **Option values keep their type** in Select, Radio, Checkbox Group,
    Multi-select and Autocomplete. `{ value: 1 }` submits `1`, not `"1"`.
  - **Rating defaults to `null`,** so a required rating fails until rated.
  - **Number Format clears to `null`.**
  - **Progress and Progress Circle are no longer inputs.** They show
    `props.value` and no longer add `0` to submitted data.

  **Critical fixes:**

  - **Picked dates are the dates clicked in every time zone.** In India the
    date picker used to save the day before, and in the Americas it showed
    the day before.
  - **Date & Time keeps its date when only the time changes.**
  - **Link, Breadcrumb, Image, Button (link mode) and Embedded Form check
    their URLs**, so `javascript:` never renders.
  - **Rich Text sanitises stored and pasted HTML** with the app's sanitizer,
    or a built-in allow-list when none is configured.
  - **Rich Text no longer traps the Tab key.**
  - **Number Format parses in the field's locale** (`1.234,56` in German).
  - **Percentages edit and store correctly.** Editing a percentage no longer
    multiplies it by 100.
  - **Read-only is enforced** for Checkbox, Switch, Radio, Checkbox Group,
    Select, Multi-select, Slider, Range, Matrix, Table, Repeater, Signature
    and the clear buttons.

  **Consistency:**

  - **Every input shares `FieldWrapper`:** label, tooltip, size, error linked
    to the control, help text, and both CSS class sources.
  - **The date, time, date-time and date-range pickers share an accessible
    calendar:** a grid with keyboard navigation, days named by full date, and
    min/max limits.
  - **Multi-select, Autocomplete and Tags are ARIA comboboxes with listboxes.**
  - **Range is a two-thumb slider,** usable by keyboard and touch.
  - **File upload is keyboard-operable** and explains rejected files.
  - **Table labels every cell,** opens with `minRows` rows, and keeps numbers
    numeric.

  **Settings that now work:**

  - Date `minDate`, `maxDate`, `disablePast`, `disableFuture` and
    `dateFormat`.
  - Textarea `showCounter`, Slider `showMarks`, Rating `icon` and File
    `showPreview`.
  - Panel `defaultOpen`, the Button link action, and Autocomplete
    `allowCustomValue`.

  **Hidden errors are revealed:**

  - A panel opens after a failed submit when a field inside it has an error.
  - Tabs switch to the tab holding the error and mark it.
  - The wizard goes to the step holding the error.
  - A modal opens.

  **Every type declares its designer `properties`.** A test checks each has a
  visible effect, and that every option a component reads is editable.

- A `nonce` prop on `<KraftForm>`, `<KraftFormProvider>` and `<FormBuilder>`, and `StyleNonceProvider` / `useStyleNonce` for hosts composing their own tree. The components hand it to Radix: a select list's `<style>` element and the scroll lock that selects, menus and dialogs add both carry it, so a strict Content-Security-Policy no longer needs a hash or `'unsafe-inline'` in `style-src-elem` for them.
- Readable filled controls, consistent icons, and aligned rows.

  - The Wizard's Finish button uses the primary colour, not green.
  - The Wizard's step captions sit under their circles.
  - The designer's muted text and light-theme error colour now meet 4.5:1.

  **Alignment and layout.**

  - A checkbox or switch in a row beside a stacked-label input now lines up with
    that input, not its label. This comes from the new `labelPlacement:
'inline'` descriptor flag.
  - Colour, Rating, Date and Date Range controls fit quarter-width columns.
  - The signature pad follows the theme and the column width.
  - Submit and Reset buttons are the same height.

  **Icons.** The 📅 emoji, ▼, ↑↓ and × characters are replaced with the library's
  line icons, and the icon-only buttons have accessible names.

- New theme tokens for filled controls. `--kwf-primary-solid`, `--kwf-primary-solid-hover` and
  `--kwf-on-primary` style filled surfaces (buttons, selected steps, checked
  boxes) and the text on them. They are separate from `--kwf-primary`: in a dark
  theme, an accent light enough to read on the page is too light to carry white
  text (3.1:1). Each falls back to the accent, so an existing theme that sets
  only `--kwf-primary` looks the same. `--kwf-text-disabled` is for disabled text.
  Using the `--kwf-disabled` surface colour for text made the Wizard's Previous
  button 1.07:1.
- Fix containers and values that behaved differently in the published form.

  **Behaviour changes:**

  - **`required` now rejects `false`.** A required checkbox or switch must be
    ticked, as with HTML's `required`. Before this, an unticked required consent
    box submitted.
  - **`required` rejects blank collections.** A list whose items are all empty
    (`[{}]`, `[{ sku: '' }]`) and an object whose values are all empty
    (`{ start: '', end: '' }`) count as empty. A Repeater seeds its `minItems`
    and a Table its `minRows`, so a required one was never `[]` and passed with
    nothing filled in.
  - **`Date`, `File` and other non-plain objects are values.** They have no own
    keys, so `required` used to read them as empty.
  - **Number fields start as `null`** and store `null` when cleared, instead of
    `''` and `0`. Zero is a real answer, and a cleared field no longer submits
    it.
  - **A descriptor's `defaultValue: null` is kept.** `resolveDefaultValue` now
    falls back to `''` only when no default is declared.

  **Fixes:**

  - **Tabs render their fields.** Content was read from a prop no tab has, so
    every panel was empty. Inactive tabs stay mounted, so their values submit.
  - **Repeater takes its item fields from its children,** the fields placed
    inside it in the designer. Each item renders through the registry (a date
    field is a date picker, not a text box), with its own control ids. Values
    are keyed by field name, and `minItems` items are present on load. The old
    `props.fields` still works for hand-written schemas.
  - **Alert shows its label as a title above its content.** It used to show one
    or the other.
  - **Wizard steps can be opened in the designer,** and Next moves on without
    validating there.
  - **`settings.locale` is honoured.** A `locale` prop still overrides it.
  - **A nested `KraftForm` inherits an enclosing provider's sanitizer** instead
    of discarding it.
  - **HTML and Static Text without a sanitizer show plain text** rather than raw
    tags. Markup is still never rendered unsanitized.

  `walkValueFields` is exported for walking only the fields that hold form
  values.

#### Patch Changes

- Alerts are quieter and say what they are: info and success alerts are `role="status"` (only warnings and errors interrupt as `role="alert"`), each states its type to screen readers instead of relying on colour and an unlabelled icon, the Dismiss button is translated (new `ui.dismiss` and `ui.alert*` catalogue keys in en/es/fr), and dismissing moves focus to the next control instead of dropping it on the page.
- Put required and read-only states only where ARIA allows them.

  Required or read-only, the Date, Time, Date & Time and Date Range triggers put
  `aria-required` / `aria-readonly` on a `<button>`, and the Checkbox Group,
  Signature, Matrix, Table and colour swatch put `aria-readonly` on a group, a
  table or a button — none of which supports them (axe `aria-allowed-attr`,
  critical). The accessibility suite only ever rendered each type in its default
  state, so it never saw this; it now checks every input type required and
  read-only too.

  - The picker triggers are comboboxes (with their dialog popup), which carry
    both states.
  - A read-only checkbox group marks each checkbox read-only; the colour swatch
    says it is unavailable; groups and tables carry neither attribute.

- Author-facing text stays in the designer: an empty slot no longer shows "Drop content here" in a published form (it shows its `fallbackText`, or nothing), and an embedded form with nothing to embed no longer tells the person filling it in to "Set a form URL". Settings that did nothing are fixed or withdrawn: a cell's vertical alignment now works (cells are grid items, where `vertical-align` had no effect); the designer no longer offers a header cell's "Sortable" or an embedded form's "Use this form's theme" (`inheritTheme` is deprecated and has no effect). A breadcrumb's `maxItems` now keeps that many crumbs — it showed one or more fewer.
- The autocomplete no longer chooses a disabled option when its label is typed out in full, and ArrowUp from no highlight starts at the last option rather than the second-to-last.
- Readable text on secondary and danger buttons, and on primary-coloured text.

  White text sat on the raw secondary and error colours — 3.3:1 and 3.7:1 in
  the material theme, 2.4:1 and 3.7:1 in dark — and material's primary blue was
  3.1:1 as text on outline buttons and the active tab.

  - New tokens `--kwf-secondary-solid` and `--kwf-error-solid`, fills chosen for
    white text like `--kwf-primary-solid`; both fall back to their colour.
    Material and dark set them; the secondary and danger buttons use them and
    darken on hover instead of fading.
  - Material's `--kwf-primary` is blue 700 (#1976d2).

- The date picker's days and month arrows set their own transparent background. Without Preflight they kept the browser's button face, a grey that put today's date below AA contrast (1.7:1 in dark mode, 3.1:1 in light on Safari) on the dates where it sat on it.
- The date calendars: a stored date outside `minDate` / `maxDate` no longer leaves the grid with no reachable day; weekday headings stay distinct in every language (each Arabic one read "ال", each Hebrew one "יו"); and the week starts where the locale's does — Saturday in Arabic, Sunday in Hebrew and Brazilian Portuguese — from the browser's own week data.
- Honour `columnSpan` inside containers.

  Row grouping was applied only to top-level fields. A container's children were
  mapped straight to the renderer with no grouping, so a 7/5 pair inside a Panel,
  Card or Wizard step stacked full-width — the property was editable in the
  designer and silently ignored at render time.

  Containers now share the top level's row layout. Containers that read their
  children positionally (`wizard` picks the active `wizardStep`, `tabs` the active
  tab) or impose their own flow (`container`, `columnGroup`, `repeater`, `slot`)
  opt out through the new `ownsChildLayout` descriptor flag and still receive
  their children as direct element children.

  Custom container types that lay out their own children should set
  `ownsChildLayout: true` when registering.

- A field dropped onto a Columns block, in the gap around its columns, goes into its last column. Columns now declares the children it lays out (`allowedChildTypes`: Column, Cell and Header Cell), as Tabs and Wizard do, so the designer routes anything else into a column; it sat beside the columns instead, and the block turned into a grid of cells. A field is never routed into a Header Cell, which holds none. The toolbar's Canvas width sets the canvas's width: Tablet is 768px and Mobile 375px, with a phone's margins, so a half-width row stacks there as it will on a phone; it only set the preview's size, so the canvas stayed as wide whichever was chosen. The designer's own buttons no longer show the browser's grey, raised button on a page with no CSS reset: a column's remove button, Add Column and the preview's device and close buttons were. A zero-specificity reset gives them a transparent background, no border of the browser's and the designer's font; the form on the canvas, and a host's button in it, are left alone.
- Lay out a column group by the columns it has.

  The grid used `props.columns` (default 2) while the designer adds and removes
  column children without changing it, so a third column wrapped onto a row of
  its own; a column's width (`span`) was offered from 1 to 12 but only 1 to 6
  meant anything; a column hidden by a rule left a gap; and nothing stacked on a
  phone (the responsive classes in the stylesheet were never applied).

  The group now has one track per visible column (every column in the designer),
  each as wide as its `span` against the others', and the columns stack when the
  group is narrower than 480px — measured on the group itself, so a narrow
  sidebar stacks too. A group of cells keeps `columns` cells to a row, any number
  of them. The unused responsive classes are gone.

- The complex fields speak the form's language: the range, repeater, rich-text toolbar, file upload, matrix, tags, colour, signature, QR code and map fields' labels and placeholders now come from the catalogue (English, Spanish and French), the range thumbs and the autocomplete toggle read as intended rather than "Start" / "Collapse", and the text, select, search, tags, autocomplete and multi-select types no longer fill in an English placeholder of their own.
- The package description no longer quotes a component count (it said 65; 64 types are registered).
- The phone field and the floating panels (a select's or a date picker's list) render on a server without React 18's "useLayoutEffect does nothing on the server" warning, which a Next.js app logged for each such field on every page. Their layout effects run as an ordinary effect on the server, like the pattern, signature and embedded-form fields' already did, now through one shared hook.
- Importing one export no longer brings the whole package.

  The package is one module whose top level held calls a bundler cannot prove
  pure — `forwardRef(...)` for every component, the descriptor table built with
  `.map`, `Object.freeze(...)`, a property table full of spreads — each
  referencing the components. A bundler keeps such a call and everything it
  references, so `sideEffects` could not help: importing the three-line `cn`
  helper, or a single `TextField`, kept all 64 components (about 114 KB gzipped
  with esbuild).

  Every top-level call is now marked `/* @__PURE__ */`. With Rollup (Vite) or
  esbuild, `import { cn }` keeps about 100–200 bytes of this package and
  `import { TextField }` about 4 KB; `registerAllComponents()` still registers
  every component.

- Make computed fields actually compute.

  `FieldDefinition.computed` was declared in the schema type, surfaced by the code
  generator and editable in the designer, but the renderer never evaluated it — a
  field with an expression simply stayed empty. It is now applied on render and
  recomputed when its inputs change, including chains where one computed field
  feeds another (an invoice total that depends on a computed tax).

  Evaluation still goes through the injected evaluator, so a form with no computed
  fields never pulls in the parser:

  ```ts
  import { evaluateExpression } from '@kraftwizard/expressions';
  import { setExpressionEvaluator } from '@kraftwizard/forms-core';
  setExpressionEvaluator(evaluateExpression);
  ```

  With no evaluator installed the field keeps whatever value it had and warns,
  rather than being blanked.

  Fix a collapsible panel turning white on hover. `PanelField` carried a
  hardcoded `hover:bg-gray-100`, a fixed near-white from Tailwind's palette, so
  hovering a section header in a dark theme flashed it almost pure white and made
  its own label unreadable. The hover now mixes the text colour into the surface,
  which moves the right direction in either theme.

- A container laid out as a row gives each child its `columnSpan` share of the width, lets equal children wrap onto a new line when narrow (cells were `flex: 1` and never wrapped), leaves no hole for a child a condition hides, and no longer pushes a field out of line with its own bottom margin.
- Meet WCAG AA contrast in every theme, light and dark.

  Measured from the tokens, alert text on its tint was 1.6–4.5:1, placeholders
  about 2.3:1, input borders 1.3:1, focus rings at 20–50 % opacity under 2:1 —
  and the default theme's focused button showed a 1.1:1 glow. Material's filled
  buttons put white text on a 3.1:1 blue.

  New tokens, defined by every shipped theme and by dark mode:

  - `--kwf-control-border` — the edge of inputs, selects, checkboxes, radios,
    switch and slider tracks: 3:1 against the background. `--kwf-border` stays
    for dividers and cards.
  - `--kwf-success-text`, `--kwf-warning-text`, `--kwf-error-text`,
    `--kwf-info-text` — alert text, error messages and the required marker:
    4.5:1 on the background and on the status colour's tint. Without them a
    theme draws text in the status colour, as before.
  - `--kwf-text-placeholder` (now used by the components) — placeholders at
    4.5:1, no longer secondary text at 60 % opacity.

  Changed values: secondary text and placeholders are slightly darker in the
  light themes (4.5:1 on surfaces too); Bootstrap's focused-input border is the
  solid primary; Material gains `--kwf-primary-solid`. Focus rings are drawn in
  the solid primary (inputs: a 2px primary edge), buttons in the themes get a
  solid offset ring instead of the pale glow, and alerts drop the 70–90 %
  opacity on their text and dismiss button.

- Fields have one solid border on every side on a page with no CSS reset. The stylesheet leaves Tailwind's preflight out, so `border` set a width and no style: a text input kept the browser's `inset` border, darker on its top and left than on its bottom and right, and a radio its button's `outset`. A zero-specificity reset now gives KraftWizard's own elements a solid border style, and its own buttons a transparent background and the form's font, so a table's Add row is no longer on the browser's grey. A host's own elements inside a form, in a custom field or an HTML block, are untouched.
- `validateValues` fails closed. It used to accept what the form would never have sent; now:

  - It always checks: `settings.validateOnSubmit: false` lets the browser submit unchecked, not the server accept anything.
  - Computed fields are computed again, not taken from the request. A form with any needs `setExpressionEvaluator` first (now also exported from `/server/validate`), or `validateValues` throws.
  - Keys no field holds are dropped from `values`, in repeater rows and embedded forms too; `keepUnknownKeys: true` keeps them.
  - The built-in field types' own rules (a required tick box, an email field, a number's bounds) apply without registering the components, which a Next.js route handler cannot do. Core's new `builtInTypeFacts` table carries them, and `@kraftwizard/forms-components` now takes its implied rules from it.
  - Each value must have its type's shape (a list or an object no longer gets past `maxLength`, `pattern` or `email`), and a choice must be one of the field's options as they are at the time, unless the field sets `allowCustom`.
  - A schema that is not a valid form, one nested to exhaust the stack, or values that are not an object, come back as `{ valid: false }` with the reason under `_form` (and the schema's problems in `issues`), rather than throwing.

- Jump to any month and year in the date pickers, and clear a chosen date.

  The calendar's only way to another month was its arrows, so a birth date
  forty years back took some 480 clicks. Its heading is now a month list and a
  year list (in the form's language), covering the field's limits or, without
  them, 120 years back and 30 ahead; months outside the limits are disabled, and
  focus stays in the list while it is used. The date, date-time and range pickers
  all share it.

  The date picker gains the clear button the date-time and range pickers had: an
  optional date, once chosen, could not be emptied. In all three the button now
  sits between the value and the calendar icon, which stays at the end of the
  field.

  New translation keys: `ui.month` and `ui.year`.

- Store a date range only once both ends are chosen.

  Picking the start stored `{ start, end: '' }` at once; closing the popup kept
  it, and `required` accepted it, so booking and leave forms submitted half-open
  ranges. The start is now held in the picker until the end is chosen, and
  closing it before then leaves the value as it was.

  Presets keep within the field's limits — "Last 7 days" on a field that
  disables past dates is just today, and a preset entirely outside the limits is
  disabled — and their labels are translated (English, Spanish and French built
  in, as `dateTime.last7Days`, `last30Days`, `thisMonth`, `lastMonth`).

- Editing a date-time's time no longer resets it to 00:00: while a part of the time is blank the browser reports an empty value, which was saved and snapped every part back.
- Props the types declared now do what they say, and the designer can set them: a textarea's `resize`, the tags field's `delimiters` and `allowDuplicates`, a slider's `unit` (shown, and read with the value), a QR code's `downloadable`, and `decimalPlaces` on a currency (it was ignored; a currency still uses its own digits when it is not set).
- Descriptors and export formatters: `builtInDescriptors` is a frozen copy, not the array that gets registered; the map descriptor gets designer properties, shared-setting support and a formatter like every other type; `formatValue` takes the form's locale as a third argument, so exports say "Oui"/"Sí" rather than "Yes" and write numbers and dates in the form's locale (the PDF export passes `settings.locale`); and select, radio, autocomplete, checkbox-group, multi-select and matrix answers print by their labels instead of their raw values.
- Display fields take odd props in their stride: a placeholder's `lines`, `rows` and `cols` are whole numbers within reason (-1 or 2.5 threw, 1e7 hung the page), its aliases (`placeholderGraph`, `placeholderGrid`, `placeholderParagraph`) draw their own shapes, and a link's or menu's `icon` given as an object from JSON is left out instead of throwing.
- Validate and submit what the conditions put on screen.

  The renderer and the form store read a field's conditions differently. The
  renderer merged `setProps` overrides into what it drew; the store validated the
  static props and looked only at visibility. So a rule that required a field
  showed an asterisk and never validated it; a rule that relaxed a required field
  still blocked submit; a required field a rule disabled ("disable Shipping
  address when Same as billing is ticked") blocked submit with an error on a
  control nobody could edit; and a value typed into a field that a rule later
  hid — an SSN, before the user switched country — was still submitted.

  Both now read a field through the same `resolveFieldState`:

  - `setProps` drives validation: `{ required: true }` requires the field,
    `{ required: false }` lifts a requirement (a declared `required` rule
    included), and props such as `min` or `pattern` bring the type's rules.
  - A disabled field is not validated, as in HTML; its value is still submitted.
    A field disabled in its props starts disabled, and an `enable` rule (or
    `setProps: { disabled: false }`) can now enable it — before, the static prop
    always won.
  - A hidden field's value is left out of the payload, as are a hidden section's
    fields and a repeater item field hidden in that item. The new
    `settings.submitHiddenFields: true` submits them anyway.

- Validate embedded forms, and bound how they load.

  An embedded form's fields rendered into the host form's top-level keys, which
  the store had compiled from the host schema alone: a required "Tax ID" inside
  one showed its asterisk, had no default value and submitted as nothing. Two
  copies of one section (billing and shipping) shared values and DOM ids. A form
  that embedded itself, directly or through other URLs, kept fetching and
  nesting; and a response with no `fields` array (an API envelope, an error
  body, an inline `{ id }`) made the renderer draw the host form's own fields
  inside the embed, recursing until the tab froze.

  An embedded form is now a section of the host form. Its values form a record
  under the embed's own key, `{ billing: { street } }`, seeded from the
  section's defaults and from `initialValues.billing`. Its fields are validated
  like any other, and reported under their section path, `billing.street`; a
  hidden embed's fields are skipped. Conditions inside the section read its own
  fields first, then the host form's. Inline schemas are compiled with the
  store; one fetched from `formUrl` is handed over with the new store action
  `registerSection` before it renders.

  Loading is bounded: a URL already being embedded further out is refused, as
  is nesting deeper than five forms; a response that is not a form schema is
  reported instead of rendered; and each URL is fetched once per page.

  New in `@kraftwizard/forms-core`: `FormSection` renders fields as a section of the
  current field, `useSectionScope` tells a custom container which section it is
  in, `isFormSchema` and `isFieldList` check the shape of schema JSON, and a
  descriptor's `sectionFields` declares a type that holds a section.

- A file field whose value is not a list — `null` from a database record, say — no longer freezes the page: it made a new empty list on every render, which re-ran the preview effect, which re-rendered, without end.
- File previews no longer break under React StrictMode: their object URLs are made and revoked in one effect, so the development-only extra cleanup no longer revokes an address a preview still shows.
- The suggestion lists of the multi-select, autocomplete and tags fields and the colour picker now float outside the field, against it, so a repeater item or a modal no longer cuts them off. Inside a modal they stay part of the dialog, which no longer closes on a pick. Core exports `PortalContainerProvider` so a custom container can do the same.
- An HTML block no longer starts with an "HTML" label: the default is gone, the designer shows the label setting for the type, and a label renders as a caption rather than an orphan `<label>`. The block honours `field.style`, and static text with `html: true` uses the shipped `.kwf-html-content` rules instead of an absent `prose` class.
- Show HTML fields on server-rendered pages.

  DOMPurify needs a DOM, so `@kraftwizard/sanitize-dompurify` returns `''` on the
  server, trusting that "the client render fills it in". It did not: React keeps
  the server's `innerHTML` when it hydrates and only logs a mismatch. In Next.js
  or Remix, where pages render on the server by default, every sanitized `html`
  or `staticText` field — the terms beside a consent box — stayed blank. Without a
  sanitizer, the server and the browser turned HTML into text differently
  (`&amp;`, the gap between paragraphs), which React reported as a mismatch too.

  HTML fields now render their text on the server and while hydrating, and switch
  to the sanitized HTML once the page is live; a page that was never
  server-rendered shows the HTML from its first render. Turning HTML into text is
  one algorithm everywhere: tags become spaces, entities are decoded, and scripts,
  styles and comments are dropped.

- A new image no longer carries the alt text "Image" (empty, i.e. decorative, until the author describes it). A link that opens a new tab or window says so to screen readers ("opens in a new tab", translated; new `ui.opensInNewTab` key), and `safeRel` hardens every target that opens a new browsing context — a named target such as `help` kept `window.opener` before — not only `_blank`.
- Stop `styles.css` from restyling the host app.

  The stylesheet shipped about 320 bare Tailwind utilities (`.hidden`, `.flex`,
  `.container`, `.collapse` and more) and a `*, ::before, ::after` rule, none of
  them in a cascade layer. In a Tailwind v4 app, whose own utilities are
  layered, KraftWizard's `.hidden` beat the host's `md:flex` and hid its desktop
  navigation, and the `--tw-*` resets cancelled the host's shadows and
  translations. Bootstrap's open `.collapse.show` menus turned invisible and
  `.container` widths changed.

  Every utility is now scoped to the form root as `:where(.kwf-root) .x`. That
  adds no specificity, so forms render exactly as before, including popups,
  which portal inside the root. Tailwind's `--tw-*` defaults are declared only
  inside forms, the unused `.container` class is gone, test files no longer feed
  the class scan, and the `spin` and `pulse` keyframes are renamed `kwf-spin` and
  `kwf-pulse`.

  Utility classes from this stylesheet no longer apply outside a form, including
  on the form root itself. A host that styled its own markup or `rootClassName`
  with them must provide those classes from its own CSS.

- Layout semantics and language: panels, cards, tabs, wizards and wizard steps take a `headingLevel` (2–6; the designer offers it) instead of a fixed `<h3>`/`<h4>`; a labelled panel is a group rather than a region landmark; a tab strip is named after its title; a circular progress is a `progressbar` with its value; "Contains errors", "Breadcrumb", "Home", "Progress", "Dialog", the wizard's step list and "Step n" are translated (new `ui.*` keys in en/es/fr); and a wizard rendered twice no longer repeats its DOM ids.
- Close the Autocomplete and Multi Select lists when focus leaves the field.

  Only a mouse press outside closed them: a keyboard user who tabbed on left the
  list open, `aria-expanded` still true, and the list (above everything) over the
  field they had tabbed into. Leaving the field now closes it. The Multi Select
  also shows its focus ring whenever it has focus, not only while its list is
  open.

- Make the map field's latitude and longitude boxes typable.

  They were controlled through `toFixed(6)`: "40.7" became "40.700000" on the
  next keystroke, a leading "-" was reverted, an empty value showed the default
  centre while nothing was stored, and editing one coordinate zeroed the other.
  Each box now takes what is typed and saves it on leaving the box or on Enter;
  the point is stored once both coordinates are there, an edit to one keeps the
  other, an empty value shows empty boxes, and an out-of-range number is dropped.

- The map field keeps the user's pan (a new centre object each render re-centred it), saves a picked point at once and ignores a geocoder answer for an earlier pick that arrives late, and is a labelled group that carries its error and helper text like every other field.
- Keep the map field working without an API key, and on bundlers with no `process`.

  The field read `process.env.REACT_APP_GOOGLE_MAPS_API_KEY` while rendering.
  Vite and most modern bundlers define no `process` in the browser, so with no
  `apiKey` prop — as in the README — that threw and the form unmounted; and the
  Maps script was requested with an empty key. The environment variable is now
  read only where a bundler defines it, and without a key the field says one is
  needed, keeps its coordinate inputs, and requests no script.

- The optional `@react-google-maps/api` peer now asks for `^2.20.4`, the first release that supports React 19 (`^2.19` let npm pick one that refuses to install next to React 19), and the map field is no longer re-exported from the internal fields barrel, so it cannot leak into the main entry.
- A menu's link items are left to the browser: they no longer also set the location, which navigated twice and, on a Ctrl- or Cmd-click meant for a new tab, took the current tab away from a half-filled form. A client-side router can intercept them.
- Menus leave positioning to Radix: the stylesheet no longer makes the dropdown and submenus absolutely positioned (which made Radix measure an empty box, so menus ran off the screen instead of flipping), and both keep 8px from the viewport edge.
- Put the Modal's dialog on screen, above its overlay.

  Radix renders a dialog's overlay and its content as siblings, and the
  stylesheet only centred the overlay's children. The dialog sat in normal flow
  at the end of the form — below the fold in any form of a dozen fields —
  painted under a fixed, full-viewport overlay: users saw a grey screen, scrolling
  was locked, and any click hit the overlay and closed the dialog.

  The dialog is now the overlay's child (Radix's scrollable-overlay
  arrangement), centred by auto margins, so it sits in the middle of the
  viewport above the page; a dialog taller than the screen scrolls with the
  overlay instead of being cut off at the top. Clicking outside it still closes
  it unless `closeOnOverlayClick` is off. The `full` size keeps a horizontal
  margin only, so it centres vertically like the others.

- Keep a modal's dialog inside its form.

  Popups rendered into a node beside the `<form>`, so a submit or reset button in
  a modal had no form: a "Save" button in a dialog did nothing, Enter in its
  inputs submitted nothing, and the search for the first invalid field after a
  failed submit never looked inside it. The renderer now gives popups a node
  inside its form. With every way of closing a modal switched off — no close
  button, no Escape, no outside click — it was a keyboard trap; its close button
  now stays in that case, and it is named "Close" (it was announced as
  "Cancel").

- The stylesheet honours `prefers-reduced-motion` (animations and transitions, inline ones included, stop; the scroll to the first error is instant) and has print rules (no shadows or motion, fields not split across pages, no dismiss buttons or wizard navigation). The skeleton placeholder pulses twice instead of forever, and the panel's `shadow-kwf-sm` now exists. A progress bar's `color` colours its bar only — it was also applied as the field's text colour; the designer edits it as "Bar colour" and hides the generic Text Color for such types.
- Fields side by side stack where their row is narrow. Their 12-column spans held at any width, so three fields in a row on a phone were a third of it each, their placeholders cut short. Each row now measures itself, and below 30rem (480px) every field in it takes the full width: on a phone, in a sidebar, or in a half-width panel on a wide page. A container's row layout does the same. Core still writes each span inline, through `--kwf-cell-span` and `--kwf-cell-flex`, so a form with no stylesheet lays out as before. The date range picker's shortcuts are a short list beside the calendar again, not buttons as tall as the month, and a row of buttons above it on a phone.
- Number, formatted-number and map coordinate fields that take negative numbers no longer ask for the decimal keyboard, which on iOS has no minus key; a field whose minimum is zero or more still gets it.
- Every package declares the Node versions it is tested on (`engines.node: >=22`); CI runs on Node 22 and 24 and releases on Node 24. Node 20 reached end of life on 30 April 2026.
- Stop the formatted-number field crashing on an incomplete currency code.

  `Intl.NumberFormat` throws for a currency code that is not three letters and
  for fraction digits out of range, and the field's fallback retried with the
  same options, so it threw again during render. The designer's "Currency code"
  box commits every keystroke: typing "INR" rendered "I" first and the whole
  builder unmounted, and a saved "$" took the published form down with it.

  The field's settings are now checked before a formatter is built. A currency
  that is not a three-letter code shows the number as a plain decimal until the
  code is complete, an unknown "shown as" falls back to the symbol, and decimal
  places are clamped to what `Intl` accepts. The designer's currency box says it
  expects three letters.

- A formatted number field rendered on the server shows its value: the text was filled in by an effect, so a server-rendered edit form showed a blank input until hydration.
- Store a formatted number at the precision it shows.

  The field kept whatever was typed and only rounded what it displayed: an
  integer field showed 3 but stored 2.5, two decimal places showed 20.00 but
  stored 19.999, and a percentage stored 0.12300000000000001 for 12.3%. Values
  are now rounded to the field's own precision — its decimal places, a whole
  number for `integer`, the currency's minor unit (none for JPY) — half away
  from zero, as the display rounds, and percentages are stored without
  floating-point noise.

- A prop of the wrong type in a schema is now ignored instead of failing the field with "could not be shown": a label, content or placeholder given as an object, a table's or matrix's columns or rows that are not a list, a breadcrumb's items that are not a list, a colour value that is not text, and an image source that is a number (`safeUrl` now returns nothing for anything but a string).
- Submit once per submit, and report a failed submit once.

  `submit()` never checked whether a submit was already running, so pressing
  Enter twice or double-clicking while `onSubmit` was still waiting on the
  network called it twice — a duplicate order, payment or sign-up. A submit
  while one is in flight now joins it instead: `onSubmit` runs once and both
  callers share its outcome.

  A rejecting `onSubmit` was reported to `onError` as `{ _form }` and then
  rethrown into callers that never caught it — the renderer's submit handler,
  the wizard's Finish button and the `submit` action — so every failed request
  also surfaced as an unhandled promise rejection (Sentry noise, the Next.js
  error overlay). Those callers now catch it. `submit()` itself still rejects,
  so code that calls it can tell, and the message is kept in the new
  `submitError` state until the next submit.

- Show a panel open, with a plain heading, in the designer.

  A panel set to start closed hid its fields from the design canvas, where they
  could then not be selected or edited, and its toggle was a tab stop that did
  nothing a designer needed. The published form is unchanged: the panel still
  starts closed there.

- Make the pattern input keep what was typed, not what the mask printed.

  The field recovered its value by keeping every letter and digit of the
  formatted text, so a mask's own literal digits were read back as typed ones:
  5551234567 typed into `+1 (###) ###-####` displayed `+1 (111) 111-1115` and
  submitted `1111111115`. Masks with prefixes (`+91 #####`, `ID-####`) submitted
  garbage the same way. Positions also took letters in a phone mask, a
  half-typed value passed `required`, and the caret jumped to the end on every
  edit.

  An edit is now read as a change to the text the field showed: characters
  removed take the value characters they displayed with them, and characters
  added fill positions from where they were added. A pasted `+1 (555) 123-4567`,
  `+15551234567` or `15551234567` all read as 5551234567. Backspace on a
  separator deletes the digit before it, and the caret stays where the user was
  typing.

  Positions take digits, with the numeric keyboard on phones; the new
  `accept: 'alphanumeric'` setting (in the designer, "Positions accept") allows
  letters for codes such as postcodes. A partly filled value fails validation,
  and a letter or digit given as the mask character is replaced by `_`, since it
  would be read back as input. The field shows its value on the server too,
  where it used to render empty until an effect ran.

- Store phone numbers as valid E.164.

  - The national trunk prefix is dropped: with +44, "07911 123456" was stored as
    `+4407911123456`, which SMS and voice providers reject; it is now
    `+447911123456`. Italy, San Marino and the Vatican, where the leading 0 is
    part of the number, keep it.
  - A North American (+1) number takes ten digits, not fourteen.
  - A number pasted with another country's code — "+44 7911…" into a +1 field —
    is refused instead of being stored as `+1447911…`.
  - Reformatting no longer throws the caret to the end: it stays after the digit
    just typed or removed.

- Stop the date-time and range pickers' placeholder text sitting on a grey
  block. They marked it with `.kwf-placeholder`, which is also the skeleton
  component's class (a grey, rounded block). Their placeholder text now uses
  `.kwf-value-placeholder`; `.kwf-placeholder` is the skeleton's alone.
- Let screen readers hear the date or time a picker holds.

  The Date, Time, Date & Time and Date Range triggers are buttons named by their
  `<label for>`, which replaces a button's own text in its accessible name: a
  screen reader announced "Due" and never the date shown on it, so the chosen
  value could only be heard by reopening the picker. Each trigger is now named by
  its label and its value together — "Due, 10 January 2026" — or its placeholder
  while empty.

- Select, date, date-range, date-time and time fields no longer mark themselves touched when their own popup opens, so "Required" no longer appears while the user is still choosing. Focus leaving for anywhere else still checks the field.
- Name every control in the properties panel, and make the Tabs and Wizard
  editors edit the real tabs and steps.

  - **Every control has an accessible name.** 76 labels weren't linked to their
    inputs, so screen readers announced "edit text" with no name, and clicking
    a label did nothing. The following are fixed:
    - Label/input pairs are now linked, with ids unique to each panel.
    - Clicking a checkbox's text now toggles it.
    - The column, row, tab and step lists are named groups.
    - Controls inside the rule, condition and action editors have names.
    - Every icon-only remove button says what it removes.

    A test renders every field type across all four tabs and fails on any
    control without a name.

  - **The Tabs and Wizard editors change the actual tabs and steps.** They wrote
    `props.tabs` / `props.steps`, which nothing reads, so adding "Tab 2" there
    did nothing. Renaming, adding and removing now act on the child fields.
  - **`defaultTab` works.** The editor stored an index, but `TabsField` compared
    it against tab ids, so the first tab always opened. A numeric `defaultTab` is
    now read as a position. The editor is a picker of the actual tabs.
  - The rule list shows readable names ("Min length", not "MinLength"). They
    come from the same list as the "Add validation rule" menu.

- Fixes from a QA audit of every field type's inspector tabs and runtime. A number setting with a range in the inspector puts what was typed into that range when you leave it, not while you type: a Progress Ring's Diameter (40 to 400) took 3, and its ring, wider than that, drew a negative radius. The Progress Ring itself never draws one, whatever a schema says. A table's header group runs down to the columns' own headers at most, and when groups take over every column's header, the columns' row, which would have no cells, is left out: an empty header row is not a row. A Time and a Date & Time show the same hour the same way, on the form language's clock unless the designer chose one: a Time showed 9:30 AM beside a Date & Time showing 09:30. The Translate tab offers only words: never a field's pattern, input mask, currency, country code, number locale, accepted file types, link, image address, size or slot name, which a translation would break.
- Explain a QR code value that is too long instead of failing.

  The QR encoder throws on a value past the code's capacity while rendering, and
  the input had no limit: pasting a vCard or a long URL took the whole form down,
  losing everything typed — and behind an error boundary still replaced the field,
  input and all, leaving no way to shorten the value. The field now measures the
  value in bytes against the capacity of its error-correction level and, past it,
  says so where the code would be ("Too long for a QR code: 2,400 of 2,331
  bytes"), keeping the input to edit.

- A range field's number inputs apply what was typed when the input is left or Enter is pressed. Applied on each keystroke, typing 75 into Max with Min at 20 passed through 7 and swapped the ends.
- Rating: the arrow keys move focus with the value, a half rating such as 3.5 stays reachable on the star that holds it (and is read as "3.5 stars"), and `allowHalf` now lets a click on a star's left half, or an arrow key, set a half.
- Install and type-check cleanly on React 19.

  - `qrcode.react` is now `^4.2.0`. Version 3 declared React 16–18 only, so
    every React 19 app installing the components got an "overriding peer
    dependency" warning, and an install with strict peers failed.
  - The Radix ranges now start at the first releases that declare React 19
    (1.1.0 / 2.1.0; radio group and slider 1.2.0), so no install can resolve
    one that does not.
  - Sources that failed to compile against React 19's types are fixed: the
    tabs container read its children's props untyped, the builder used the
    global `JSX` namespace and a `useRef()` without an initial value, and its
    dialog took a focus ref that excluded `null`.

- Make the rich-text toolbar work from the keyboard.

  Its buttons acted on mouse-down only, so Enter and Space did nothing and lists,
  headings, links and quotes were out of reach without a mouse (only bold, italic
  and underline had shortcuts); they had no focus indicator; the button component
  was defined inside render, so React replaced every button whenever the editor
  re-rendered and the one with focus went with it; and links and images were
  asked for with `window.prompt`.

  The buttons act on click (keeping the editor's selection), show a focus ring,
  mark the formatting the selection is in with `aria-pressed`, and form one tab
  stop moved along with the arrow keys, Home and End. A link or image address is
  asked for in the toolbar itself, Enter to add and Escape to cancel, and an
  address that is not a web address is refused there.

- A rich-text field typed in and cleared is blank again: the `<br>` or `<p><br></p>` a browser leaves behind is stored as `''`, so a required editor that looks empty no longer passes.
- Right-to-left forms work beyond the `dir` attribute: tabs, menus, selects, radio groups and sliders get the form's direction (Radix cannot read it from the attribute, so their arrow keys and submenus stayed left to right), the calendar's arrow keys follow reading order, directional chevrons flip, and the stylesheet and components use logical properties (start/end) instead of left/right. Core exports `useTextDirection()`.
- Stop schema regexes from freezing the page.

  A `pattern` rule and a `matches` condition compiled the schema's string and
  tested it on the main thread on every keystroke. `^(a+)+$` — easy to paste
  from the web — took about five seconds against 30 characters.

  - A pattern that could backtrack exponentially (a repeat inside a repeated
    group, or alternatives repeated without bound) or that allows more than
    1,000 repetitions is not used: the rule checks nothing and the condition
    never matches. `validateSchema` reports it as an `unsafe-pattern` warning,
    and the designer flags it next to the pattern.
  - Patterns are tested against at most 5,000 characters (`MAX_PATTERN_INPUT`);
    longer input does not match. Each pattern compiles once.
  - The text field leaves such a pattern off its `pattern` attribute, which the
    browser tests on every change, and the generated Zod schema leaves it out.
  - New in core: `compilePattern`, `testPattern`, `patternProblem`,
    `describePatternProblem`.

- Remote options (`optionsUrl`) and embedded forms (`formUrl`) are fetched only from the page's own origin or a host the form allows in `allowedApiHosts` (the list `callApi` uses); they were fetched from any host as soon as the form rendered. A refused URL says so in place of the field. `KraftFormProvider` takes a `fetcher` (to send headers or credentials to an authenticated endpoint) and a `fetchCacheTtl` (five minutes by default; responses were cached for the life of the page).
- "Select all" in a checkbox group or multi-select adds to what was picked instead of replacing it — up to `maxSelections`, so the user's picks no longer give way to the first options — and neither it nor "Clear all" drops a locked (disabled) option that was already selected.
- Take only ink for a signature, and keep the pad in step with its value.

  Lifting the pen saved the canvas whenever a press had started, even without
  moving, so a tap satisfied `required` and read "Signed" — a blank signature
  accepted on consent and contract forms. A press now saves only once the pen has
  drawn. The pad also redraws whenever its value changes from outside — a form
  reset left the old ink on screen, a repeater row showed another row's signature
  after a delete, and a value that arrived after the form rendered never
  appeared — and it draws through Pointer Events, so mouse, touch and pen take one
  path and a stroke that leaves the pad still ends.

- Draw signatures at the screen's pixel density.

  The canvas had one bitmap pixel per CSS pixel, so on a phone or a Retina
  screen strokes were drawn at half or a third of the resolution and blown up —
  blurry on screen and in the PNG filed with the form. The bitmap now matches
  `devicePixelRatio` (up to 3×) and drawing stays in CSS pixels; a stored
  signature from any screen is drawn into the same area.

- Start a slider and a range inside their own limits.

  Both started at 0 (a range at `{ min: 0, max: 100 }`) whatever their props: an
  untouched "Age" slider with `min: 18` blocked submit with "Must be at least
  18" and drew its thumb off the track, and a range with `min: 100` started
  below its own minimum. A slider now starts at its `min` and a range spans its
  `min` and `max`, in a repeater's items too; a field's own `defaultValue` still
  wins.

  A descriptor's `defaultValue` factory now receives the field's props (over its
  `defaultProps`), and `resolveDefaultValue(descriptor, field)` passes them.

- `stripSensitiveValues(schema, values)` in `@kraftwizard/forms-core/server` (and the main entry): the sensitive-field rule the renderer applies to unfinished responses, for a server to apply again to what it receives. A field is sensitive when marked `sensitive: true`, of a sensitive type (password, signature), or inside a container or embedded form marked so — in a repeater's rows too. It is the one implementation `onPartial` uses as well. `isSensitiveField`, `valueTypeOf` and `builtInValueTypes` (what the built-in types mean for values, without their components) come with it; `@kraftwizard/forms-components` registers its types with those same facts.
- Fix submit buttons, which never submitted.

  `ButtonField` read its mode from a `type` prop while the schema type
  (`ButtonProps.buttonType`), the registry default, all four builder templates and
  every example passed `buttonType`. The key never matched, so every button in the
  library fell back to `type="button"`: clicking a form's submit button did
  nothing, no validation ran and `onSubmit` was never called. It now reads
  `buttonType`.

  Fix `SearchField` swallowing its validation error. It set `aria-invalid` and the
  error border but never rendered the message, so a failed search field showed a
  red outline with no explanation and exposed nothing to a screen reader. It now
  renders the message with `role="alert"` and wires `aria-describedby`, matching
  every other field.

  Both were caught by a new table-driven suite that drives the value path of every
  registered field type end to end — seeded value reaches submission, is visible
  in the control, survives an edit, and blocks an empty required submit.

- A table's `total: 'count'` counts the filled cells of a column of any type. It counted only cells that read as numbers, so a text, select or date column showed 0, and it counted an unticked box. Blanks follow the rule `required` uses, a number column counts only numbers, and a count shows as a plain number, without the column's decimals or unit.
- `tableHeaderRows(columnGroups, columnCount)` is exported: a table's header rows with the columns each stands above, as the form lays them out, for code that writes a table's answers out elsewhere. It moved here from the table field.
- The tags field takes numeric tags and `{ value, label }` suggestions (either crashed the form), ignores Enter while an input method is composing (it committed half a word), turns a pasted "a, b, c" into three tags, and shows focus on its box.
- Icon-only buttons — remove, clear, move, show password, more information — are at least 24 × 24 px to hit (some were 12–20). A failed submit no longer reads out every field's error as an alert on top of the form's summary; an error met on leaving a field still is announced. A textarea's character count is spoken only near its limit, and a range's value display no longer repeats what its thumbs announce.
- Make the time picker's OK save the time it shows.

  With no value the picker's selects showed 9:00 AM, but OK only closed the popup
  and choosing 9 again was no change: a user confirmed 9:00 AM and submitted an
  empty field. OK now saves the time on show when nothing was chosen yet.

- A field's tooltip opens on a click or tap (it was hover-only, so out of reach on touch screens) and is read as part of the control's description; helper text stays visible, and described, while an error shows — it was hidden exactly when its format rules were needed. `useFieldA11y` takes the tooltip as `tip`.
- Make the Tooltip field reachable by keyboard, screen reader and touch.

  Its trigger was a `<span>` holding only a hidden icon: not focusable, with no
  name, and the tooltip it used ignores touch, so its content could only be read
  by hovering with a mouse. The trigger is now a button named by the field's
  label ("More information" without one). Keyboard focus or a tap opens the
  content, a second tap or Escape closes it, and while open it describes the
  button.

- Check schemas before trusting them, and give old ones a way forward.

  Schemas were trusted structurally. Two fields sharing a name merged into one
  value and the first one's `required` was dropped; a misspelt rule type
  (`"requird"`) or a validator nobody registered validated nothing; a field
  named `constructor` corrupted the form's state; a reference to a field that
  does not exist never matched; and a schema with no `fields` array crashed the
  renderer. Each surfaced as misbehaviour somewhere else, if at all.
  `schema.version` is the author's own, so there was also no supported way to
  evolve the schema contract between library versions.

  New in `@kraftwizard/forms-core`:

  - `validateSchema(schema)` returns `{ valid, issues }`, each issue with a path
    (`fields[3].name`), a code, a severity and a message. Development builds log
    them for every schema a form renders.
  - `migrateSchema(schema, fromVersion?)` brings a schema up to the current
    contract and records it in the new `formatVersion`. This first step renames
    the type names an older README taught (`multiSelect`, `richText`,
    `dateTime`), which rendered "Unknown field type", and the long-form condition
    operators. The provider, the store, the designer and embedded forms apply it.

- Enter in a wizard step's input goes to the next step (validating it first) instead of submitting the whole form past the step gate; on the last step it finishes. A field that handles Enter itself is left alone.
- A wizard's Finish submits its form (`requestSubmit`), so it takes the same path as a submit button: the renderer's `onSubmit`, the error count read out and focus on the first invalid field. Next marks a step's fields touched without validating them, then validates once, instead of running every validator twice per click.
- The wizard's step list works by keyboard and screen reader: the arrow keys move focus with the selected step (in reading order, so reversed right to left), Home and End go to the first and last reachable step, Next and Previous take focus to the new step's panel, which is named after the step, a blocked Next focuses the field that blocks it, and a completed step is said to be completed rather than shown only by a tick.
- Stop wizards and tabs offering steps and tabs that conditions hide.

  A step's or tab's own renderer returned nothing when its conditions hid it,
  but the wizard and the tab strip listed their children by type alone. For a
  personal account the indicator still showed "2 Business", and Next landed on
  a blank page; a hidden tab stayed in the strip and opened onto an empty
  panel. A label set by a `setProps` rule was ignored as well.

  The wizard now lists, numbers and moves between only the steps that are
  shown — Next, Previous, the indicator and the arrow keys alike — and a step
  the user is on that becomes hidden gives way to the next one shown. Tabs list
  only shown tabs, and fall back to the first shown tab when the active or
  default one is hidden. Both use the label a rule sets. The designer still
  shows every step and tab.

  New in `@kraftwizard/forms-core`: `useChildConditions(children)` evaluates each child's
  conditions as the renderer would, for containers that list their children.

- Updated dependencies: `@kraftwizard/forms-core@0.2.0`

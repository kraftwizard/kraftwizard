# @kraftwizard/forms-core

## 0.2.0

`@kraftwizard/forms-core` is the form renderer and form store: it draws a form from a JSON schema, runs its conditions, computed fields and validation, and submits the values. This first release also lets a server check a submission exactly as the browser did.

**Highlights**

- Server-side validation: `validateValues(schema, values)` from `@kraftwizard/forms-core/server/validate` runs the same rules and conditions as the form, and fails closed.
- React-free server entry: `@kraftwizard/forms-core/server` carries schema checking, conditions, `computedValue`, the URL guards and `stripSensitiveValues` for route handlers and Server Actions.
- Schema checking: `validateSchema()` reports each problem with a path and code, `migrateSchema()` upgrades older schemas, and `@kraftwizard/forms-core/schema.json` lets an editor or CI check form files.
- Conditions decide what is validated and sent: hidden or disabled fields, and fields in hidden containers, are not validated, and hidden values are left out of the payload.
- Computed fields are derived in the store, chains and repeater rows included, once you call `setExpressionEvaluator`. A blank reading isn't 0: `computed.blankWhen` keeps a result blank until what it needs is filled.
- Technical worksheets: a `table`'s columns take a `kind` (entry, read-only or computed), an `expression`, `unit`, `decimals` and a `total`, and the table `fixedRows` and `columnGroups`. Computed cells are worked out per row in the store. `tableRows`, `tableHeaderRows` and `tableTotal` write a table's answers out elsewhere, and a form carries its `document` details.
- `validateValues`, from `@kraftwizard/forms-core/server/validate`, checks a submission on the server with the rules the browser ran, and fails closed: computed values are worked out again, unknown keys dropped, and each value must have its type's shape.
- Repeaters and embedded forms validate per item and per section, with errors keyed by path, such as `lines.0.sku` or `billing.street`.
- Host control: `<KraftForm onSubmit>` receives validated values, `formRef` gives `getValues`, `setValues`, `reset`, `validate`, `submit` and `setErrors`, and `beforeFields` / `afterFields` add content inside the form.
- Funnel tracking: `handlers.onStepChange`, `onFieldFocus`, `onFieldBlur` and `onPartial` report how a respondent moves through the form, with `sensitive` fields stripped.
- Safe defaults: risky regex patterns are refused, URLs are checked against `allowedApiHosts`, schema `style` cannot reach outside its field, and a `nonce` prop supports a strict Content-Security-Policy.
- Accessibility, language and speed: focus moves to the first invalid field after a failed submit, messages follow the form's locale (English, Spanish and French ship), right-to-left layouts work, and a keystroke re-renders only the fields it affects.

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

- Conditions evaluate as documented. `(base AND all of and) OR any of or` — a failing `and` no longer stops `or` from being consulted. Ordering operators compare dates as dates (and accept `'today'`), so "after this date" works, and an empty value no longer compares as 0. `isEmpty` counts a date range with neither end chosen as empty.
- **Behaviour change:** the `isEmpty` and `isNotEmpty` conditions read a list of only blank values, such as `["  "]` or `["", null]`, as empty, as `required` does. A list holding a record is not empty, even a blank row, so a condition on a repeater or a table showing its starter row reads it as having an entry, as before. Here the two differ: `required` reads a list of blank rows as blank.
- **Behaviour change:** the `isEmpty` and `isNotEmpty` conditions read an answer of only spaces as empty, as `required` and a table's totals do, so blank means one thing everywhere. A rule on `isEmpty` now fires for `"   "`, and `isNotEmpty` no longer does. An ordering comparison such as `lt` gives no answer for it, as for an empty value.
- The public API is smaller: removed the computed-field registry (`registerComputedField`, `unregisterComputedField`, `getComputedFieldConfig` — nothing read it), the deprecated `registerComponent` (use `registerFieldType`), the `fieldTypeRegistry` alias and `getComponent` / `hasComponent` (use `componentRegistry`), and renderer plumbing that was never meant for applications: the raw `KraftFormContext` and `RenderModeContext` (use the hooks), `FieldRenderer`, the action executors and built-in action table, `computeFieldValue`, the legacy condition helpers (use `evaluateFieldConditions` / `resolveFieldState`), `findFieldById`, `findFieldPath`, `mapRemoteOptions`, `GRID_COLUMNS`, `getFieldWidth`, `getFieldSpacingStyle`, `compareLocalDates`, `resolveDateBound` and `formatDateForDisplay`. Each package now has an `api-report.md` that CI checks.
- `fromFormData(schema, formData)`, from `@kraftwizard/forms-core/server/validate`, gives back the values a form held from the `FormData` it was posted as: by `toFormData` from `@kraftwizard/forms-components`, or by an HTML form. `FormData` holds only text and files, so a number came back as `"3"`, a tick box as `"true"` and a list as JSON text, and `validateValues` refused each as the wrong shape. Each field's entry is now read as its type's value: a number or a boolean from its text, a choice as its option's own value, a list, a record or a repeater's items from JSON (a list also as one entry per item), and a file field's files as `{ name, size, type, file }`, in a repeater's items too. Text that isn't its type's value stays text, for `validateValues` to refuse.
- A hidden field reads as empty to conditions and computed fields, and so does a field hidden because of it, in the renderer, the store and `validateValues` alike. A tick box that hid while holding its default `true` kept the field it controlled required, where nobody could see it; and a server, sent no value for the hidden box, filled in its default and rejected what the browser had accepted. The store's new `conditionValues()` returns the values as conditions read them. If a form relied on a hidden field still driving others, show that field, or move the condition onto a field that stays visible.
- Spanish and French move out of the main entry, which every page with a form loads, into `@kraftwizard/forms-core/locales`: 3.1 kB of the entry's 35.3 kB, which an English form never needed. The first form that asks for `es` or `fr` fetches them and shows English until they arrive, then switches, its messages on screen included; a development build warns once, naming the import. Import `@kraftwizard/forms-core/locales` once at startup to have them at the first paint and in server rendering. `@kraftwizard/forms-core/server/validate` registers them itself, so a server's messages are unchanged. A locale registered after a form opened (`registerLocale`) now reaches it too, through the context's new `localesVersion`.
- Schema patterns that could take seconds or minutes on hostile input are refused, as the guard already refused `(a+)+`. That covers alternatives under any repeat, bounded too (`(a|aa){1,500}`), and repeats of overlapping characters side by side (`\d*\d*x`, `\w+\s*\w*`), reported as the new `'overlapping-repeats'` problem. Rewrite them with a character class (`[\d\s-]` for `(\d|\s|-)`) or a required character between the repeats. `validateSchema` reports them, and a refused pattern checks nothing, in the browser and on a server alike. `setPatternEngine()` runs the patterns the guard allows on a linear-time engine such as re2-wasm, which a server passes in; this package adds no dependency for it.
- A schema carries its own text in other languages. A field's `translations`, by locale tag, gives its text props by name (`label`, `placeholder`, `helperText`, a wizard's `nextLabel`), its options' labels by value and its rules' own messages by rule type or validator; `settings.translations` gives the form's title and description. The form reads the entry for its locale (exact tag, else language, else the text as written), in a server's render too, and `translateSchema(schema, locale)` gives the translated schema. Additive: a schema without `translations` is unchanged, and `schema.json` and `validateSchema` accept it.
- `validateValues(schema, values, { timeZone })`, and the store's `timeZone` option, read `'today'` in date limits and conditions in the respondent's time zone. A server in UTC told someone in Auckland, where it was already the next day, that their own today was in the future. Without the option the machine's zone is used as before, which in a browser is the respondent's. An unknown zone makes `validateValues` answer `{ valid: false }`.
- `validateValues` fails closed. It used to accept what the form would never have sent; now:

  - It always checks: `settings.validateOnSubmit: false` lets the browser submit unchecked, not the server accept anything.
  - Computed fields are computed again, not taken from the request. A form with any needs `setExpressionEvaluator` first (now also exported from `/server/validate`), or `validateValues` throws.
  - Keys no field holds are dropped from `values`, in repeater rows and embedded forms too; `keepUnknownKeys: true` keeps them.
  - The built-in field types' own rules (a required tick box, an email field, a number's bounds) apply without registering the components, which a Next.js route handler cannot do. Core's new `builtInTypeFacts` table carries them, and `@kraftwizard/forms-components` now takes its implied rules from it.
  - Each value must have its type's shape (a list or an object no longer gets past `maxLength`, `pattern` or `email`), and a choice must be one of the field's options as they are at the time, unless the field sets `allowCustom`.
  - A schema that is not a valid form, one nested to exhaust the stack, or values that are not an object, come back as `{ valid: false }` with the reason under `_form` (and the schema's problems in `issues`), rather than throwing.

- `validateValues(schema, values, { locale? })`, from the new entry `@kraftwizard/forms-core/server/validate`, checks submitted values the way the form does: it runs the form store the renderer runs, with the same required, length, bound, email, URL, pattern, phone, date-limit and custom rules and the same conditions. It answers `{ valid: true, values }` with what `onSubmit` would have received, hidden fields left out, or `{ valid: false, errors }` keyed as the form keys them. Like `/server` it has no `"use client"` directive and imports no React; it is a separate entry because it carries the store, so `/server` stays small for servers that only check schemas.
- Forms hold technical worksheets. A `table`'s columns gain `kind` (`entry`, `readOnly`, `computed`), `expression`, `required`, `unit`, `decimals` and `total`, and the table `fixedRows`, `columnGroups` and `totalLabel`: its rows now go through what a repeater's do, so a computed column is worked out per row in the store and again by `validateValues`. A plain table is untouched. `computed.blankWhen` keeps a result blank until what it needs is filled in, instead of the 0 that arithmetic on nothing gives. `validateValues` puts back a read-only field's preset and a fixed table's rows and read-only cells, whatever a request sends, and fetches Spanish and French for the first check that asks, 3 kB out of `./server/validate`. `document` carries a controlled document's number, revision, issue, header and footer, and `validateSchema` takes an `expressions` option for checking them with `schemaExpressionIssues` from `@kraftwizard/expressions/checks`. New exports: `tableRows`, `tableTotal`, `blankTableRow`, `tableItemFields`, `TableColumn`, `TableColumnGroup`, `FormDocument`. All additive, with no format version bump.
- `<KraftForm>` draws a Submit button after the fields when the schema has inputs and nothing that submits it — no submit button, no wizard. It is labelled in the form's locale; `submitLabel="Send"` relabels it and `submitLabel={false}` turns it off (hosts that add their own button should pass `false`). `<FormRenderer submitLabel>` does the same, off by default. A field type declares that it submits the form with `submitsForm(props)` in its descriptor; the `button` (as a submit button) and `wizard` types do.
- `settings.expressionPipes: true` lets a form's computed expressions use pipes (`email | domain`). Off by default, where `|` stays bitwise OR. The evaluator is called with `pipes: true` only when a form opts in, and `computedValue` takes `{ pipes }` as a fifth argument for servers.
- Each field's DOM id now carries a prefix unique to its form (`kwf-r1-email`), so two forms whose fields share ids — the examples' `f1` — or one form shown twice repeat none, and labels name their own inputs. `idPrefix` chooses the prefix; `idPrefix=""` keeps the field ids as they are. `focusField` and `scrollToField` find their target by the field's `id` or `name`, as other actions do.
- Ship a JSON Schema for form files: `@kraftwizard/forms-core/schema.json`.

  `validateSchema()` checks a form at runtime, but nothing checked a form file
  as it was written, so a misspelt operator, an unknown action, a rule without
  a type or an event no field fires showed up only when the form misbehaved.
  Point `"$schema"` at the shipped file and an editor or CI step reports them.
  `FormSchema` accepts a `$schema` key, which is ignored at runtime.

- Content beside the fields without replacing the form: `beforeFields` and `afterFields` on `<KraftForm>` and `<FormRenderer>` render inside the form and its provider, so hooks such as `useKraftForm()` work there. `children` still replace the rendered form. The `formRef` handle gains `setErrors(errors)` for errors from your server, and an error set through it, `useKraftForm().setErrors` or an action now shows at once — it stayed hidden until the field was touched or a submit was tried.
- `<KraftForm onSubmit>` now receives the form's values once they pass validation, as `handlers.onSubmit` does. It was the renderer's native submit handler: it got the DOM event and skipped validation, so `onSubmit={(values) => save(values)}` type-checked and saved an event object. To take over the native submit, pass `onSubmit` to `<FormRenderer>` instead.
- Load a record into a form that is already showing. `initialValues` that change after mount are loaded while the user has not edited the form, a new `formRef` prop gives a handle (`getValues`, `setValues`, `reset(values?)`, `validate`, `submit`), and `reset(values)` makes `values` the new reset target. After a schema edit, Reset returns to the host's initial values rather than to what had been typed.
- Matrix answers are keyed so they stay put: rows and columns may be `{ value, label }`, so rewording a label keeps its answers; text, number and select cells are stored under their row (`{ row: { column: value } }`) instead of a flat `row-column` key, where "A-B" + "C" and "A" + "B-C" collided (flat keys saved earlier are still read); and a required matrix needs every row answered. Field types can say what counts as unanswered with the new `FieldTypeDescriptor.isEmpty`. The PDF export prints the labels of keyed rows and columns.
- Make expressions inside a form mean what `@kraftwizard/expressions` says.

  Core passed its own table of 37 functions to the evaluator, spread over the
  expression package's functions and over the form's values. Seventeen names
  collided with different meanings, so `sum(prices)` over [10, 20, 30] was 60 in
  the expressions package and its tests but 0 in a real form, `avg` was 0 and
  `replace` read its search text as a regular expression. A field named
  `currency`, `number`, `count`, `first` or `today` could not be read by name at
  all: the function shadowed it.

  Core now adds only `$` (read a field whose name is not an identifier), so a
  computed field evaluates exactly as `@kraftwizard/expressions` documents, and a
  field's name always reaches its value.

  Breaking: `builtInFunctions` is no longer exported from `@kraftwizard/forms-core`, and
  names only core defined no longer exist in expressions. Use the expression
  package's equivalents: `ifElse` for `if`, `len` for `length`, `substring` for
  `substr`, `contains` for `includes`, `daysBetween` for `dateDiff`, and
  `formatCurrency` / `formatNumber` for `currency` / `number`.

- Errors set with `setError` / `setErrors` — a server's answer, an action's — now stay on their field until the user changes it, and block submit meanwhile (unless the field is hidden or disabled). Validation used to overwrite them, and they never blocked, so a rejected form could be sent again unchanged.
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

- Fixes to how the core renders and validates fields.

  **Behaviour changes:**

  - **Types imply validation.** Email checks email format, URL checks the URL,
    and phone checks E.164. Number, slider and formatted number enforce
    `min`/`max`. Text, textarea and password enforce `minLength`, `maxLength`
    and `pattern`. Date types enforce their limits. These used to exist only as
    HTML attributes, which a `noValidate` form never checks. Declared rules
    still override. Descriptors can add their own with the new `impliedRules`.
  - **Default messages follow the form's language.** The locale is the
    `locale` prop or `settings.locale`, and a French locale now ships. The
    store takes a `locale` option.
  - **Conditions compare typed values sensibly.** `true` equals `'true'`, and
    `1` equals `'1'`, as the designer stores comparison values as text.
  - **A `type="reset"` button resets the form's values,** not just the DOM.

  **Fixes:**

  - **URL safety.**
    - `safeUrl` normalises URLs the way browsers do before checking them.
      `java\tscript:` had slipped through as a "relative" URL.
    - New `safeImageSrc` helper for image sources.
  - **Dates.** New helpers (`parseLocalDate`, `formatLocalDate`,
    `parseLocalDateTime`, `formatLocalDateTime`, `dateBounds`,
    `formatDatePattern`, …) keep calendar dates exact in every time zone.
  - **Failed submits.**
    - Focus and scroll move to the first invalid field.
    - A polite live region announces how many fields need attention.
    - Containers reveal errors hidden inside them via
      `useRevealOnFailedSubmit`.
  - **Popups keep the form's theme.** They portal into the form root
    (`usePortalContainer`) instead of `<body>`, so custom colours, dark mode
    and `dir` apply.
  - **The designer canvas uses its own element ids.** Its fields no longer
    duplicate the preview's, which had pointed preview labels at canvas inputs.
  - **Errors are linked through `aria-describedby`** as well as
    `aria-errormessage`.
  - **Style-tab margins apply in published forms.** They only showed on the
    canvas.
  - **Filled colour follows a custom primary.** A theme object with a custom
    primary also sets the filled colour, unless it sets one of its own.

  **New API:**

  - Hooks for components: `useEditable`, `useT`, `useLocale`,
    `useRemoteOptions` (fetches `optionsUrl`, which nothing implemented) and
    `useDescendantHasError`.
  - Option helpers `sameOptionValue`, `keyForValue`, `valueForKey` and
    `normalizeOptions`.
  - Descriptor fields `properties`, `supports` and `impliedRules`.

- Right-to-left forms work beyond the `dir` attribute: tabs, menus, selects, radio groups and sliders get the form's direction (Radix cannot read it from the attribute, so their arrow keys and submenus stayed left to right), the calendar's arrow keys follow reading order, directional chevrons flip, and the stylesheet and components use logical properties (start/end) instead of left/right. Core exports `useTextDirection()`.
- Built-in rules check what they say. `pattern` must match the whole value, as HTML's `pattern` does (`[0-9]{5}` no longer accepts "abc12345xyz"), and takes `flags` (`i`, `m`, `s`, `u`). `minLength` / `maxLength` on a list count the items chosen. `required` accepts `false` as the answer to a choice; only a tick box or switch must be `true`. Generated Zod schemas anchor patterns the same way.
- Server entries without `"use client"`: `@kraftwizard/forms-core/server` (schema checking, upgrading and walking, and the URL guards — no React) and `@kraftwizard/forms-builder/server` (`verifyLicense`) can be called from Next.js route handlers, Server Actions and Server Components, where every export of the main entries is a client reference. The docs no longer say PDF export runs in Next.js server code.
- `@kraftwizard/forms-core/server` now carries the form's logic, with no React: `evaluateFieldConditions`, `resolveFieldState`, `computedValue`, `evaluateExpression`, `setExpressionEvaluator`, `hasExpressionEvaluator`, `testPattern`, `compilePattern`, `patternProblem`, `describePatternProblem`, `MAX_PATTERN_INPUT` and `buildRefToKeyMap`. A server can re-check a submission as the browser did, and tell that a rule hid a required field. `computedValue(field, values, resolveRef)` gives a field's computed value exactly as the form computes it — the store now computes through it — and is exported from the main entry too, with `buildRefToKeyMap`.
- `stripSensitiveValues(schema, values)` in `@kraftwizard/forms-core/server` (and the main entry): the sensitive-field rule the renderer applies to unfinished responses, for a server to apply again to what it receives. A field is sensitive when marked `sensitive: true`, of a sensitive type (password, signature), or inside a container or embedded form marked so — in a repeater's rows too. It is the one implementation `onPartial` uses as well. `isSensitiveField`, `valueTypeOf` and `builtInValueTypes` (what the built-in types mean for values, without their components) come with it; `@kraftwizard/forms-components` registers its types with those same facts.
- A `nonce` prop on `<KraftForm>`, `<KraftFormProvider>` and `<FormBuilder>`, and `StyleNonceProvider` / `useStyleNonce` for hosts composing their own tree. The components hand it to Radix: a select list's `<style>` element and the scroll lock that selects, menus and dialogs add both carry it, so a strict Content-Security-Policy no longer needs a hash or `'unsafe-inline'` in `style-src-elem` for them.
- `tableHeaderRows(columnGroups, columnCount)` is exported: a table's header rows with the columns each stands above, as the form lays them out, for code that writes a table's answers out elsewhere. It moved here from the table field.
- `tableTotal` and `tableHeaderRows` are exported from `@kraftwizard/forms-core/server`, so a server that writes a table's answers out needn't load the main entry.
- The types describe what the runtime does. Removed: the `layout`, `labelPosition`, `labelWidth` and `debug` settings, `handlers.onAction` and `FormAction`, none of which anything read; the duplicate `KraftFormProviderProps` in the types module. `ValidatorFunction` is now what `registerValidator` takes — `(value, rule, values)` — and `ValidationType` lists `phone`, `minDate` and `maxDate`.
- A rule naming a validator that is not registered now fails with "This field could not be checked" and logs the missing name once, instead of passing silently. A rule of an unknown type still checks nothing, and is now logged once.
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

- A field's actions run in list order, each finishing before the next starts — `[callApi, navigate]` no longer leaves the page before the request is made — and every debounced action on an event runs, not only the last.
- Alerts are quieter and say what they are: info and success alerts are `role="status"` (only warnings and errors interrupt as `role="alert"`), each states its type to screen readers instead of relying on colour and an unlabelled icon, the Dismiss button is translated (new `ui.dismiss` and `ui.alert*` catalogue keys in en/es/fr), and dismissing moves focus to the next control instead of dropping it on the page.
- Only a field's latest validation writes its error, so a slow async check of an earlier value no longer overwrites the result for the current one. A validator that throws now fails its field with "This field could not be checked" instead of rejecting `validateForm` and leaving `isValidating` stuck at `true`.
- Author-facing text stays in the designer: an empty slot no longer shows "Drop content here" in a published form (it shows its `fallbackText`, or nothing), and an embedded form with nothing to embed no longer tells the person filling it in to "Set a form URL". Settings that did nothing are fixed or withdrawn: a cell's vertical alignment now works (cells are grid items, where `vertical-align` had no effect); the designer no longer offers a header cell's "Sortable" or an embedded form's "Use this form's theme" (`inheritTheme` is deprecated and has no effect). A breadcrumb's `maxItems` now keeps that many crumbs — it showed one or more fewer.
- Embedding the designer: the `theme` prop now works and sets the designer's own `data-kwfb-theme` attribute — light mode no longer follows any `[data-theme="light"]` ancestor such as the one next-themes or daisyUI put on `<html>` (pass `theme="light"` instead). New `logo` (or `null`) and `helpUrl` props replace the fixed KraftWizard mark and the `/docs` link, which pointed at the host's own site. The `storeLocal` and `loadLocal` actions keep to a `kraftwizard:` namespace, so a schema can no longer read or overwrite the host origin's other storage keys (values stored earlier under bare keys are not read).
- `callApi` sends what the action needs and no more: the body is the field's own value plus only the fields its new `fields` param lists (it sent every value in the form, passwords included); methods are limited to GET, HEAD, POST, PUT and PATCH; and only the `Content-Type`, `Accept` and `Accept-Language` headers a schema sets are sent. An `allowedApiHosts` entry can now be a URL prefix (`https://api.example.com/forms/`) to keep a schema to the endpoints meant for it. The designer's callApi editor offers the same methods and a list of other fields to send.
- `callApi` sends no body with `GET` or `HEAD`, so those requests no longer fail every time, and hands an error response to the action named in `onError` instead of to `onSuccess`. Both get the parsed body (`null` when empty) and the status.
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

- The complex fields speak the form's language: the range, repeater, rich-text toolbar, file upload, matrix, tags, colour, signature, QR code and map fields' labels and placeholders now come from the catalogue (English, Spanish and French), the range thumbs and the autocomplete toggle read as intended rather than "Start" / "Collapse", and the text, select, search, tags, autocomplete and multi-select types no longer fill in an English placeholder of their own.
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

- A computed field whose expression fails now applies its `onError` policy: by default it takes `defaultValue`, or `null`. It used to keep its last good value, which was then submitted as if current. `onError: 'throw'` logs the error and keeps the value.
- An allowlist entry written as a URL (`allowedApiHosts`, `setAllowedApiHosts`, and the hosts `optionsUrl` and `formUrl` may load from) is compared by its parts: the origin exactly, then the path at a `/`. Compared as text, `https://api.example.com` admitted `https://api.example.com.evil.net` and `https://api.example.com@evil.net`, and `https://api.example.com/forms` admitted `/forms-admin`. A hostname entry now matches without regard to case.
- Slow validators no longer race the rest of the form:

  - Submit sends the values it checked. A value typed while an async validator was still checking was submitted unchecked; such a change is now checked too before anything is sent.
  - `reset()` during a check keeps the check's late result off the fresh form, where it showed a stale error.
  - A repeater row's field lets only its latest check write a result, as other fields already did.
  - A store rebuilt while `onSubmit` is still running (`from`, when the schema changes) takes that submit over, so pressing submit again joins it instead of submitting twice.

- A field derived from a sensitive field is sensitive too, for `stripSensitiveValues` and `onPartial` alike: a computed field whose expression names one or reads a field by a name it works out (`$(name)`, `values[name]`), or whose function expression declares no `dependencies`; the field a sensitive field's `copyToField` writes; the field a `setValue` rule testing one sets; and so on along a chain. Each carried the value, or what it tells, into unfinished responses. Core reads no expressions, so a name inside a string counts too: the rule strips more rather than less.
- `$()` in a computed field reads only the form's own values. `$("constructor")` returned the `Object` function and `$("__proto__")` `Object.prototype`, so an expression from a stored schema could reach `Object.assign`, `Object.keys` and the like; they now read nothing, as any key no field holds does.
- The `email` rule no longer slows down on long input. Its pattern backtracked quadratically, so a value such as `a@` followed by 40,000 dots took 24 seconds to check, on a server too. The check now splits on the `@` instead, accepting exactly the addresses it accepted before, and refuses an address longer than the 254 characters SMTP carries.
- The `log` action prints no sensitive value. It printed the field's value and every value in the form, so a password reached the console, and the error trackers and session replays that record it, with each keystroke. It now prints the values an unfinished response keeps (`getPartialValues()`), and a sensitive field's own value, or one inside a sensitive container or section, as `[sensitive]`. An action context built without the renderer prints no values, and a sensitive field's own as `[sensitive]`. `ActionContext` gains `redacted()`, which the renderer supplies.
- Editing one repeater row keeps the server's errors on the other rows. A row's edit sets the whole list as the repeater's new value, and every outside error inside the repeater (`lines.1.sku`, set with `setErrors`) was dropped with it; now only the errors on item fields whose value changed, or whose row is gone, are.
- Errors that no longer hold stop saying "needs attention". A store rebuilt for a changed schema (`from`) carried every error the old one had found, so an error whose rule the new schema dropped stayed; it now keeps the errors set from outside, checks its touched fields again under the new schema, and drops the rest. The form's "fields need attention" counts only errors on fields on screen, through the store's new `visibleErrorCount()`: an error on a hidden field, or on a key no field holds, had nothing to show.
- `useField(name).inputProps.id` is the form's DOM id for the field (its `idPrefix` and the field id), as the renderer gives its own fields, and `aria-describedby` names its error under that id. It was the bare field id, the same in two forms on one page, so a label could name the other form's input, and it never matched the label the form drew for the field. A custom field that builds its own label from `field.id` should take `inputProps.id` instead.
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

- Compute derived values in the store, so loops cannot take the page down.

  Each mounted field wrote its own computed value, and its `setValue` rule's
  value, from a React effect. Nothing ordered them or noticed a loop: `a = b + 1`
  beside `b = a + 1`, or two `setValue` rules undoing each other, ping-ponged
  until React threw "Maximum update depth exceeded" and unmounted the form — and,
  with no error boundary, the host page. A computed list (`split(fullName, " ")`)
  was a new array on every evaluation, so it never settled either. Fields that
  were not mounted were never computed: a total on a wizard step the user was not
  on, or a repeater row's own `qty * price`, was submitted stale. And computing
  on load marked the form dirty and called `onChange` before anyone typed.

  The form store now derives computed values and `setValue` rule values in the
  same update as the change that caused them, pass by pass until nothing
  changes, comparing lists and records by content. Computed fields whose
  declared `dependencies` form a cycle are named in a console error and left
  alone; a loop through undeclared dependencies or rules stops once a pass limit
  is reached and the form keeps its last values. Repeater rows compute their own
  fields, values derived on load are part of the initial state rather than edits,
  and `self` in an expression now reads the field's own value by its name.

- Descriptors and export formatters: `builtInDescriptors` is a frozen copy, not the array that gets registered; the map descriptor gets designer properties, shared-setting support and a formatter like every other type; `formatValue` takes the form's locale as a third argument, so exports say "Oui"/"Sí" rather than "Yes" and write numbers and dates in the form's locale (the PDF export passes `settings.locale`); and select, radio, autocomplete, checkbox-group, multi-select and matrix answers print by their labels instead of their raw values.
- Document the parts of the schema a form cannot be built without.

  The reference described `FieldDefinition` with a top-level `label` — which no
  component reads — and omitted `name`, `computed`, `actions` and `dependencies`.
  Following it produced fields that rendered unlabelled and submitted under
  generated ids like `text-1738169400123`. The reference is now accurate, with a
  note on the two keys that most often go wrong.

  `columnSpan` was undocumented everywhere, so there was no way to learn how to
  put two fields on one row — the grid now has its own section, including how it
  behaves inside containers and which containers opt out via `ownsChildLayout`.

  Also documents computed values and the `setExpressionEvaluator` step they
  require, `initialValues` for prefilling, `buttonType` for submit buttons, and
  registering custom field types and actions.

  The quick-start example's submit button had no `buttonType`, so the first
  snippet on the site produced a form that could not be submitted.

- Fields that share a name now all validate the value they share. The last one used to replace the others, so a required "email" next to an optional one let an empty value through. `validateSchema` still reports the duplicate.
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

- Keep fields that set an explicit `row`.

  `groupFieldsByRow` numbered implicit rows from 0 in the same map as explicit
  `props.row` values, and each new implicit row replaced the row holding its
  number. Fields on `row: 0` vanished as soon as an unrowed field followed them,
  so the bundled Contact form lost First and Last name and could never be
  submitted. A field on `row: 1` was dropped the same way, and an unrowed field
  could merge into an explicit row.

  An explicit row is a position. Unrowed fields now take the positions left
  over, in order, and no row is ever overwritten. The renderer, repeater items,
  the builder's canvas and preview, and the PDF export all share this helper.
  A `row` that is not a finite number is ignored.

  The Event registration template named the unregistered type `multiSelect` and
  drew "Unknown field type" in place of its session picker. It now uses
  `multiselect`, and the Zod generator maps that type to a list of strings.

- `$()` in a computed expression reads a field by its `id` or its `name`; it read by key only, so `$("f1")` for a field named `price` was undefined.
- After a failed submit, focus lands on the first control of an invalid checkbox group, repeater, table or matrix rather than on its container (which cannot take focus), the error count is announced again on every failed submit, and a collapsed container drawn after the submit — inside the wizard step it moved to — opens over its error.
- A keystroke re-renders the fields it affects, not the whole form.

  Every field subscribed to the whole values object for its conditions, and was
  handed a new field object and new `onChange` / `onBlur` callbacks on each
  render: typing one character in a 50-field form re-rendered all 50
  components, re-running conditions, expressions and heavy widgets (rich text,
  signatures, calendars, maps) on every key press.

  Each field now works out its state — visible, disabled, the props its rules
  set — from the store on every change, but re-renders only when that outcome,
  its own value, its error or its touched state changes. The field object and
  callbacks it passes are stable between renders, and a parent re-rendering no
  longer re-renders its children. Typing in one field of 300 re-renders that
  field alone.

- The suggestion lists of the multi-select, autocomplete and tags fields and the colour picker now float outside the field, against it, so a repeater item or a modal no longer cuts them off. Inside a modal they stay part of the dialog, which no longer closes on a pick. Core exports `PortalContainerProvider` so a custom container can do the same.
- `onFocus` and `onClick` field actions run — focus entering the field, and a click anywhere in it. The designer offered them and the schema declared them, but only `onChange` and `onBlur` were ever dispatched.
- After a failed submit, focus reaches an invalid field inside a collapsed panel on a busy page. The panel keeps its fields in the page while closed, and a hidden field takes no focus: found before the panel opened, it was taken for done, and focus went nowhere. The form now waits until focus actually lands, and stops waiting as soon as the respondent moves focus themselves, so it never takes focus back from them.
- After a failed submit, focus reaches the first invalid control even when the container holding it — a collapsed panel, a closed tab — opens later than the two frames the form waited for. On a busy page it did not, and focus went nowhere.
- The `actions` prop is read when an action runs, so a handler sees the latest render's values (`save: () => api.save(userId)` no longer saves for the first user), and a name you stop passing is no longer registered.
- A field a condition hides no longer leaves an empty row (with its margin) or an empty cell beside its neighbour: hidden fields are left out before the fields are arranged into rows. The design canvas still shows every field.
- Stop required fields inside a hidden section from blocking submit.

  Validation consulted only a field's own conditions. A field inside a Panel,
  Card, Tab, Wizard step, Column or any other container that a condition hides
  has none of its own, so it stayed required while the renderer drew nothing:
  "Company details", shown only when "I am a business" is ticked, made the form
  impossible to submit for everyone else, with the error attached to a control
  that was not on screen.

  A field is now validated only while it and every container around it are
  visible. The same holds inside a repeater's item template, where a section's
  condition reads that item's values.

  `walkValueFields` now passes each field's enclosing containers, outermost
  first, as a second argument to its callback.

- A new image no longer carries the alt text "Image" (empty, i.e. decorative, until the author describes it). A link that opens a new tab or window says so to screen readers ("opens in a new tab", translated; new `ui.opensInNewTab` key), and `safeRel` hardens every target that opens a new browsing context — a named target such as `help` kept `window.opener` before — not only `_blank`.
- `safeImageSrc` no longer accepts `data:image/svg+xml` URLs: inert inside an `<img>`, an SVG data URL runs script when opened as a document, and the helper is exported as a general safe-image check. Raster data URLs and SVG files by address are still accepted.
- Right-to-left languages, plural forms and locale fallback.

  - Direction follows the language: `ar`, `he`, `ar-EG`, `fa`, `ur` and the
    other right-to-left languages lay out right to left with no locale registered
    for them. They resolved to the English locale's left-to-right, although the
    provider sets `dir` from it.
  - A locale code finds its exact locale, else its language, else any registered
    locale of that language: `de` and `de-AT` reach a registered `de-DE`, and
    `es_ES` reads as `es-ES`. Both used to fall back to English.
  - A message can carry plural forms (`{ one, other }`, plus `few`, `many` … where
    a language has them), chosen by `Intl.PluralRules` from its `count`; the
    built-in "{count} selected" no longer reads "1 seleccionados".
  - `formatDate` writes month names (`MMM`, `MMMM`) and reads each token once:
    `DD MMM YYYY` gave "05 033 2026".
  - `formatNumber` puts a negative sign before the currency symbol: "-$1,234.50",
    not "$-1,234.50".
  - Error messages already on screen are checked again in the new language when
    the form's language switches; an error a rule did not make (one set by an
    action) is kept.

- A field type registered after a form is on screen is picked up: the form rebuilds its store (keeping what was typed), where it used to keep treating the type as an unknown input — submitting a wizard's step as a value, leaving an email field unchecked — until the schema's version changed. In development, a field whose type is not registered is reported once in the console. The README shows registering from client code, since a Server Component cannot.
- Layout semantics and language: panels, cards, tabs, wizards and wizard steps take a `headingLevel` (2–6; the designer offers it) instead of a fixed `<h3>`/`<h4>`; a labelled panel is a group rather than a region landmark; a tab strip is named after its title; a circular progress is a `progressbar` with its value; "Contains errors", "Breadcrumb", "Home", "Progress", "Dialog", the wizard's step list and "Step n" are translated (new `ui.*` keys in en/es/fr); and a wizard rendered twice no longer repeats its DOM ids.
- A repeater's `minItems` and a table's `minRows` items now come with the form's starting values, so a fresh form is not made dirty or reported as changed by them, and they come back after a reset. A record loaded with fewer items than the minimum no longer passes submit. Items and rows keep their elements — and the focus in them — when moved or removed. A type's `defaultValue` function now also receives the field.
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
- Every package declares the Node versions it is tested on (`engines.node: >=22`); CI runs on Node 22 and 24 and releases on Node 24. Node 20 reached end of life on 30 April 2026.
- A prop of the wrong type in a schema is now ignored instead of failing the field with "could not be shown": a label, content or placeholder given as an object, a table's or matrix's columns or rows that are not a list, a breadcrumb's items that are not a list, a colour value that is not text, and an image source that is a number (`safeUrl` now returns nothing for anything but a string).
- Share core's state between copies of the package on one page.

  The field registry, the custom validators, the actions, the expression
  evaluator, the locale registry and the React contexts were each a module-level
  singleton. A second copy of `@kraftwizard/forms-core` — 0.2 at the top of an app beside
  a components package that brought 0.1, or a CommonJS copy beside the ESM one —
  had its own of each: `registerAllComponents()` filled one registry while
  `<KraftForm>` read the other, so every field rendered "Unknown field type", and
  a component's `useKraftFormContext()` threw "must be used within a
  KraftFormProvider".

  Each now lives on `globalThis` under a `Symbol.for` key, created by the first
  copy to load and used by the rest, and a console warning names the versions
  when copies of different versions meet.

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

- `handlers.onSubmit` may return any promise. It was typed `void | Promise<void>`,
  so `onSubmit: (values) => fetch(url, …)` — returning `Promise<Response>` — did
  not type-check. The form waits for the promise either way and ignores what it
  resolves to.
- Show registered custom field types in the designer's palette.

  The palette listed the components package's own `builtInDescriptors`, so a type
  registered with `registerFieldType` — the documented way to extend the designer
  — never appeared in it. It now lists what the field type registry holds,
  including types registered after the designer opened, with types of a category
  it does not know under "Other". `<FormBuilder paletteFilter>` (and `<Palette
filter>`) choose which registered types to offer.

  `FieldTypeRegistry` gains `subscribe(listener)` and `getVersion()`, which move
  on every registration and removal.

- A field type can be registered with `palette: false` to keep it out of the designer's palette. The workflow builder registers its settings fields this way, so a form designer on the same page no longer lists them under Other.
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

- Fixes from a QA audit of every field type's inspector tabs and runtime. A number setting with a range in the inspector puts what was typed into that range when you leave it, not while you type: a Progress Ring's Diameter (40 to 400) took 3, and its ring, wider than that, drew a negative radius. The Progress Ring itself never draws one, whatever a schema says. A table's header group runs down to the columns' own headers at most, and when groups take over every column's header, the columns' row, which would have no cells, is left out: an empty header row is not a row. A Time and a Date & Time show the same hour the same way, on the form language's clock unless the designer chose one: a Time showed 9:30 AM beside a Date & Time showing 09:30. The Translate tab offers only words: never a field's pattern, input mask, currency, country code, number locale, accepted file types, link, image address, size or slot name, which a translation would break.
- A form rebuilt for a changed schema — the same form with new content, such as help text that loads late — keeps the respondent's place as well as their values: touched state, errors (an error set from outside still blocks submit until its field changes) and the submit count are kept for every field the new schema still has, and dropped for fields that are gone. A field blurred before the change used to lose its error. `createFormStore` takes the store it replaces as `from`.
- Rebuild the form's state when the schema's content changes, not only its version.

  The store was keyed on `id@version`, so a host that changed a form's fields
  without bumping the version — a feature flag, a tenant's extra field, a CMS
  edit — kept validating against the old ones: a removed required field blocked
  submit with nothing on screen, and a new field had no default and no
  validation. The store is now also keyed on a digest of the fields and
  settings; an equal schema passed on a re-render still keeps it.

  On a rebuild of the same form, what the user typed is kept, even over
  `initialValues` (which are for the form's first render). A different form
  (another `id`) now starts from its own `initialValues` instead of inheriting
  the previous form's input.

- `registerAllComponents()` keeps field types and aliases registered by someone else — an app's own `text` or `dropdown` — unless called with `{ override: true }`. The designer registers the set when it loads, and that used to undo an app's types across the page. Removing a type no longer deletes an alias another type has taken, and in development replacing a registered type is reported.
- Keep a field that throws from taking down the form and the page.

  Nothing in the library caught a render error. Schemas come from databases, APIs
  and other users, and one component choking on one — options given as a string,
  a QR value past the code's capacity, an object where a label belongs —
  unmounted the whole form, losing everything the user had typed, and with no
  boundary of the host's above it, left a white page.

  Every field now renders inside an error boundary. A field that throws is
  replaced by "This field could not be shown." while the rest of the form keeps
  working and keeps its values, its own included; the field tries again when its
  definition changes, as when the designer fixes the property that broke it.
  `<KraftForm>` has a boundary of its own, so a form that cannot render at all
  fails inside its root. Both report through the new `onRenderError(error,
field?)` handler.

- Validate a repeater template given in `props.fields`.

  `RepeaterProps.fields` is the documented item template, and the repeater
  rendered it, but the store compiled only `children`: a required SKU written to
  `props.fields` was never checked, so an empty line submitted, while the same
  template under `children` was validated. `migrateSchema`, which the store, the
  renderer and the designer all apply, now moves a repeater's `props.fields` to
  `children` when it has none, so every reader sees one template.

- A field named like an object property (`constructor`, `toString`, `__proto__`) no longer corrupts the form's state: values, errors and the rest are read as own properties only (a `constructor` field started out holding the Object function) and written as plain keys (`__proto__` replaced the values object's prototype and was dropped from the submit). Schema validation still reports such names.
- A field named like an object property (`__proto__`, `constructor`, `toString`) no longer receives an inherited value as its error or touched state: the renderer and `useField` read `errors['__proto__']` as `Object.prototype`, which then failed to render.
- Honour a condition branch's `target`.

  `ConditionalAction.target` is documented as the field a branch acts on, but
  nothing read it: a rule on `country` with
  `then: { action: 'hide', target: 'state' }` hid `country` itself, and a
  required `state` the rule meant to hide still blocked submit.

  `migrateSchema`, which the store, the renderer and the designer apply to every
  schema, now moves each branch that names another field (by id, else name) onto
  that field, after its own rules, so validation, rendering and `useField` all
  read it as if it had been written there. A target naming the field it is on is
  dropped as redundant. A target naming no field does nothing, and
  `validateSchema` reports it. Rules that keep only an `else` branch now apply.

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

- Stop backslash URLs slipping past `safeUrl` and the `callApi` allowlist.

  `safeUrl` returned any URL without a scheme as a relative path before checking
  anything else. Browsers read `\` as `/` in http(s) URLs, so `\\evil.example`,
  `/\evil.example` and `\/evil.example` all resolve to https://evil.example/
  while looking like paths. Once a host had allowlisted one domain for
  `callApi`, a hostile or compromised schema could post every value a user
  typed — passwords included — to any origin, as a CORS "simple" request with
  no preflight; the same spellings made `navigate` an open redirect.

  Every URL is now resolved against the page as the browser will resolve it, and
  the scheme and host checks read the result. A URL containing a backslash is
  refused outright. With a host list, a relative URL must resolve to a listed
  host too, so `callApi` can reach the page's own origin only when that host is
  listed. Relative links with no host list behave as before.

- Remote options (`optionsUrl`) and embedded forms (`formUrl`) are fetched only from the page's own origin or a host the form allows in `allowedApiHosts` (the list `callApi` uses); they were fetched from any host as soon as the form rendered. A refused URL says so in place of the field. `KraftFormProvider` takes a `fetcher` (to send headers or credentials to an authenticated endpoint) and a `fetchCacheTtl` (five minutes by default; responses were cached for the life of the page).
- Schema `style` and `className` no longer reach outside the field. A field keeps sizing, spacing, colour, type and flex/grid styles, and loses positioning (`position`, `inset`, `z-index`, transforms and utilities such as `fixed inset-0 z-50`), `url(…)` values and negative margins; `color`/`backgroundColor` overrides must be colours. Pass `trustSchemaStyles` to `KraftFormProvider` (or `KraftForm`) to apply schema styles as they are.
- Make "Show this field when…" rules hide the field otherwise.

  A `show` action only ever set a field's visibility to `true`, the value it
  started with, so a rule with no `else` hid nothing. The designer's "Add
  condition" writes exactly that — a `then` and no `else` — so "Show Team size
  when Plan is team" left Team size on screen for every plan. `enable` without
  an `else` never disabled anything, for the same reason.

  A `show` or `enable` rule with no `else` now also means "and otherwise not":
  the field starts hidden (or disabled) and the rule reveals it. Several such
  rules are alternatives, so any one that holds shows the field. A `hide` or
  `disable` rule still leaves the field shown and enabled while it does not
  hold, rules still apply in order with the later one winning, and an explicit
  `else` decides for itself.

  The design canvas now draws every field whatever its conditions say, so an
  author can still see and select a field that a rule hides until it holds.

- Start a slider and a range inside their own limits.

  Both started at 0 (a range at `{ min: 0, max: 100 }`) whatever their props: an
  untouched "Age" slider with `min: 18` blocked submit with "Must be at least
  18" and drew its thumb off the track, and a range with `min: 100` started
  below its own minimum. A slider now starts at its `min` and a range spans its
  `min` and `max`, in a repeater's items too; a field's own `defaultValue` still
  wins.

  A descriptor's `defaultValue` factory now receives the field's props (over its
  `defaultProps`), and `resolveDefaultValue(descriptor, field)` passes them.

- An answer of only spaces is blank: `required` refuses it, in the form and in `validateValues`, a computed field waiting on it with `blankWhen` stays blank, and a table's totals skip it. `"   "` passed `required`, and a cell of spaces counted in `count` and as 0 in `sum`, `avg` and `min`.
- A table's `total: 'count'` counts the filled cells of a column of any type. It counted only cells that read as numbers, so a text, select or date column showed 0, and it counted an unticked box. Blanks follow the rule `required` uses, a number column counts only numbers, and a count shows as a plain number, without the column's decimals or unit.
- Themes: a token map may name the theme it adjusts (`{ base: 'dark', primary: '#7c3aed' }`), and the designer's theme editor uses that instead of spreading a theme name into `{0: 'd', 1: 'a', …}`. Token names must be custom-property names and values must not close the declaration or load a resource (`url(…)`): the provider drops such tokens from a schema's theme, the editor refuses them, and its "As CSS" export contains only its own tokens with values the browser accepts.
- A field's tooltip opens on a click or tap (it was hover-only, so out of reach on touch screens) and is read as part of the control's description; helper text stays visible, and described, while an error shows — it was hidden exactly when its format rules were needed. `useFieldA11y` takes the tooltip as `tip`.
- Public types that rejected valid code: a condition's `value` is optional (`isEmpty` and `isNotEmpty` take none); `onChange` in `FieldComponentProps` is a method, so a component written for any value can be registered for a narrower type; a descriptor's `category` is optional (listed under "Other"); `options` may hold bare strings and a file field's `maxSize` may be text (`"5 MB"`), as the runtime accepts; a computed field built in code may use a function; and `useField`'s `inputProps` can be spread onto an `<input>` for number and boolean fields.
- A wizard's step and the open tab are UI state: moving between them no longer marks the form dirty or calls `onChange`, and `initialValues` can say which step or tab a form opens on. They stay out of the submitted values, as before.
- Make `useField` work for named fields.

  `useField(id)` found the field by `id` and then read `values[id]`, but values are
  kept under the field's `name` (falling back to its id), and the README tells
  authors to name every field. For any named field the hook's value stayed
  `undefined` forever while `setValue` wrote under the name, and
  `useField('email')` threw "not found". It also gave the input the id as its
  `name`, turned a cleared or half-typed number into 0, bound checkboxes through
  `value` instead of `checked`, and kept only the first option of a multiple
  select.

  `useField` now accepts a field's `id` or `name` and reads and writes the value,
  error and touched state under the field's key. `inputProps` names the input by
  that key, binds a boolean value through `checked`, stores a cleared number as
  `null`, reads every selected option of a multiple select, and reflects
  `required`, `disabled` and `readOnly` as the field's conditions leave them.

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

- A field put back as it started is no longer dirty; keys of the initial values that no field holds (an edited record's `id`) are kept and submitted rather than dropped; `clearField` empties a field as its type does (`[]`, `false`) instead of writing `''`; and clearing a choice no longer selects its first option.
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

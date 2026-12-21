# @kraftwizard/forms-builder

## 0.2.0

`@kraftwizard/forms-builder` is the paid drag-and-drop designer for KraftWizard forms: an embeddable `<FormBuilder>` that edits a form schema, previews it, exports it to PDF and generates code. Without a licence key it shows an evaluation watermark on any origin that is not local.

**Highlights**

- Controlled or uncontrolled: `value` drives the designer with each change as one undo step, `onChange` reports only the user's own edits, and `onDirtyChange` / `isDirty` support a "leave without saving?" prompt.
- Each `<FormBuilder>` has its own store (`createBuilderStore()`), and drafts are kept per form under `storageKey`, with `clearBuilderDraft(key)` for sign-out.
- Fields land where the user means: drops go before or after, Tabs, Wizard and Columns arrive with their first child, and custom types can declare `allowedChildTypes`, `allowedParentTypes` and `starterChildren`.
- The properties panel is built from each type's `properties`, and the palette lists every registered type, custom ones included (`paletteFilter` to choose).
- Rules, actions and expressions follow a field when it is renamed or duplicated.
- The designer adapts to its own width, with drawers below 1,180px, and the canvas and structure tree work by keyboard and screen reader.
- The interface is translatable with `locale` and `messages`, a Spanish draft pack ships at `@kraftwizard/forms-builder/locales/es`, and right-to-left locales are laid out mirrored.
- Technical worksheets: the inspector edits a table's columns (entry, read-only or calculated, with the formula checked as you type, unit, decimals and a total), its preset rows and the headers above its columns; a field's calculation (`computed`, `blankWhen`, `displayOnly`); and the form's document details, its number, revision, issue date, header and footer.
- PDF export draws the real form, takes a `font` for non-Latin scripts, follows right-to-left forms and numbers its pages. With `values` it is the filled report, the record of a submission: tables with their computed results, units and totals, across pages with their headers again; matrix answers; each repeater item; a signature's picture (from a PNG or JPEG data URL only, never fetched) or the `approvals` text you give, else an empty box; ☐, ☒ and ✓ drawn as shapes, whatever the font; and the document's details on every page, on light paper. Complex-script shaping is not supported yet.
- Generated React and Zod code compiles for any schema, and the Zod schema accepts what the form actually submits.
- Licensing: `verifyLicense` runs from `@kraftwizard/forms-builder/server`, a licensed designer shows no KraftWizard branding, every exported building block carries the check (`<BuilderLicense>`), and keys verify over plain HTTP too. A key lists its domains exactly, with no wildcard, its subdomains when it says so, and its preview projects; a version released after its updates end stays licensed, with a console warning.

**Installing:** `@kraftwizard/forms-core` is a peer dependency, so install it beside the designer (`npm install @kraftwizard/forms-builder @kraftwizard/forms-core`) and your app, the designer and its components share one copy of the form engine.

**Upgrading:** this is the first published release, so there is nothing to migrate. If you tried a preview build, the details below include a migration note for each change that affects it.

The full list of changes follows.

### Details

#### Minor Changes

- The designer's accessibility. Its inputs', selects' and text areas' edges were about 1.25:1 against the panel, under WCAG 1.4.11's 3:1; a new `--kwfb-border-control` token draws them at 3.3:1 or more on every surface, in both themes. Under forced colours (Windows High Contrast), which drop the box-shadows every focus ring is drawn with, focus is a system-coloured outline. Adding, deleting, pasting and duplicating a field, undo and redo are announced to screen readers ("Deleted Email."), and the store's new `lastChange` says what happened. In the narrow layouts an opened drawer takes focus, Escape closes it, and focus goes back to the button or field that opened it.
- The published API is what the package means to keep. **Breaking:** `useBuilderStore` is a hook only: it also carried `getState`, `setState` and `subscribe` of a store no `<FormBuilder>` uses — each makes its own — so `useBuilderStore.getState()` read and changed nothing on screen; make a store with `createBuilderStore()`, pass it as `store`, and call its methods instead. **Breaking:** `BuilderState` no longer lists the store's internals — the undo `history` and `historyIndex`, the `clipboard` and `cancelDraftSave` (`canUndo`, `canRedo` and the rest stay) — and the legacy index-based `moveField` is gone (use `moveFieldTo` or `placeField`). **Removed:** the `cn` class-name helper from the main entry. **New type exports**, for types the exports already named: `ToolbarProps`, `ToolbarLayout`, `UseBuilderStore`, `VerifyLicenseOptions` and `LicenseProduct` (the last also from `./server`).
- The inspector edits a field's calculation. A Calculation section on the Main tab turns on `computed`, with its formula and what is wrong with it shown as you type, `blankWhen` as a list, and `displayOnly`, and a Sensitive toggle sets `sensitive`, on and fixed for passwords and signatures. Turned off, each leaves no key. The section loads with the tab.
- The designer's `--kwfb-*` chrome tokens are public API. The README lists the 55 a host may set — surfaces, text, accent, borders, status colours, radii, shadows, fonts, motion, spacing and panel sizes, plus `--kwfb-font-family` — with their dark and light values and what each colours, and says where to set them (`.kwf-builder, .kwf-builder-layer`, after the designer's stylesheet; `[data-kwfb-theme='light']` for the light theme). A test holds the table to what `builder.css` declares. The focus rings and the older `--kwfb-bg-primary`, `-secondary` and `-surface` names are not part of it.
- New `colorScheme` prop: light or dark for the forms on the canvas and in Preview, as on `<KraftForm>`. They took none, so in a host with its own scheme they followed the device. Left unset they still do; the designer's own chrome stays `theme`. `Canvas` and `PreviewPanel` take it too, for panels laid out by hand.
- The Rules tab builds, shows and edits "and" and "or" conditions and an "otherwise". A condition takes "and" conditions that must also hold and "or" conditions that stand in for it (**+ And**, **+ Or**), each with its own, two levels deep, and a rule can say what happens **Otherwise** — the engine's `when.and`, `when.or` and `else`, which the editor used to show only as "kept as written". A rule left alone keeps its shape: no empty lists are added and no keys move. The conditions editor loads the first time the Rules tab opens, so the designer's entry is smaller (53.7 kB gzipped).
- `<FormBuilder value={schema}>` controls the designer. Each new `value` the host passes is shown as one step in the user's undo history, without being reported back through `onChange`, and a `value` equal to the form shown changes nothing, so passing back what `onChange` reported is free. With only `initialSchema`, a host's update to the same form was dropped and opening another form wiped the user's undo history. The store's new `applyExternal(schema)` does the same for a host that holds the store.
- The designer knows what is unsaved. `onDirtyChange(isDirty)` reports when the form gains or loses unsaved changes, and the store's `isDirty` says the same, for a "leave without saving?" prompt. A save marks saved only the form as it was when the save began: "Saved" used to cover an edit made while `onSave` was still running, and now the status says newer changes are not saved yet. Cmd/Ctrl+S saves from anywhere in the designer, typing in the inspector included, instead of the browser saving the page.
- The form's settings edit its document details: number, revision, issue date, header and footer, written to `schema.document`. An emptied value removes its key, and the last one removes `document`. `updateSchema` now removes a key given as `undefined` rather than keeping it with no value. The section loads when the form's settings show.
- The autosaved draft comes back over a form the host opens. With `initialSchema` and a `storageKey` the draft was never read, so a reload lost every unsaved edit; now, when the draft holds edits to that same version of the form that were never saved, the designer offers them back — Restore changes applies them as one undoable step, Discard them removes the draft — and a draft of another form, or of a version saved since, is not offered. A restored draft, offered or opened on mount, is reported through `onChange` and counts as unsaved; it used to reach neither. New on the store: `draftOffer`, `offerDraft()`, `acceptDraft()` and `declineDraft()`, and `markSaved(revision, schema?)` takes the form as saved. The draft keeps a note beside it under `<storageKey>.meta`, which `clearBuilderDraft` removes too.
- Hosts put their own editors and panels in the designer. `propertyEditors` replaces the inspector's control for a setting, by key (`placeholder`) or by type and key (`rating.max`, which wins); the component gets `{ field, name, value, onChange, id, label }`, its change is one undoable step, and by type and key a setting the type doesn't declare is added under More settings. `slots.toolbar` goes at the end of the toolbar, and `slots.inspector(field)` at the foot of the inspector, given `null` for the form's own settings. New types `PropertyEditorProps`, `PropertyEditors` and `BuilderSlots`.
- Hosts can offer their own templates. `<FormBuilder templates>` takes a list of `HostTemplate` (`{ id, name, description?, schema }`) or a function that fetches one the first time the Forms tab opens; they show above the built-in starters, under "Your templates", and a failed fetch says so with Try again. `builtInTemplates={false}` leaves only the host's. New types `HostTemplate` and `TemplatesSource`.
- The designer's own interface is translatable. Its 442 strings (header, toolbar, palette, canvas controls, tree, inspector, theme editor, templates, code panel, preview, dialogs and the drag announcements) are a message catalogue: `<FormBuilder locale messages>` choose the language and replace any string, `type.<type>`, `category.<category>`, `prop.<key>` and `hint.<key>` name what a field type's descriptor gives in English, and a key that isn't the designer's is a type error. English loads with the designer; a Spanish draft pack, `@kraftwizard/forms-builder/locales/es`, loads the first time a designer runs in Spanish, or a host passes it as `messages`. A right-to-left locale sets `dir="rtl"` on the designer, laid out with logical CSS properties (drawers, tree and tab arrow keys mirrored), while the canvas and the preview keep the form's own direction. `BuilderLocaleProvider` sets the language for panels laid out by hand. The form-language picker offers the locales `@kraftwizard/forms-core` has registered instead of a fixed EN, ES and FR, and keeps a form's language it does not list. A lint rule (`react/jsx-no-literals`) keeps new text out of the components.
- A live JSON editor. Edit JSON in the toolbar opens the form as text, with line numbers; as you type it says where the text stops being JSON, or lists what `validateSchema` finds, by path. Apply puts the form on the canvas as one step to undo, and is refused while the JSON is invalid or the schema has errors (warnings don't stop it). It loads the first time it opens, and needs no new dependency. `ToolbarProps` takes `onEditJson`.
- `@kraftwizard/forms-builder/styles.layer.css`: the designer's stylesheet inside the `kwf` cascade layer, for apps on Tailwind v4 or other cascade layers, beside the components' `styles.layer.css`. `styles.css` is unchanged and stays the default.
- A licensed designer shows no KraftWizard branding. With a licence key that covers the host, the header leaves out the KraftWizard Forms mark (it stays hidden while the key is checked, so it never flashes), the import prompt reads "Paste a form schema…", and generated code says "Generated by the form designer". Unlicensed, or with no key, the designer looks as before, and a `logo` of your own shows either way. `generateCode(schema, target, { branded: false })` writes the neutral header on its own.
- New `onChangeDebounce` prop: milliseconds to wait after the user's last change before calling `onChange`, once, with the form as it is then, rather than once per keystroke. `0`, the default, keeps a call after each change. A call still waiting is made at once when the designer unmounts or the page is hidden.
- The designer's dialogs, Code panel, Preview and drag overlay open above the host page. They were `position: fixed` inside the designer, so a host header with a higher z-index covered them and a host ancestor with a `transform` or `filter` pinned them to itself; they now open in a `.kwf-builder-layer` at the end of `<body>` that takes the designer's theme, direction and language, and keeps taking the pointer while a host dialog turns it off for `<body>`. New `zIndex` prop for that layer, `100000` by default. The designer is `isolation: isolate`, so its own drawers and menus stack inside it. `--kwfb-*` tokens set on the designer's element don't reach the layer: set them on `:root`, or on `.kwf-builder, .kwf-builder-layer`.
- `slots.panel` puts a side panel of the host's own in the designer: after the inspector, and over the canvas where the designer is narrow. A panel applies a whole form as one undoable change with `replaceSchema`, from `useBuilderStore`. The slot has no chrome of its own: content the host hides and keeps mounted takes no width, and where the designer is narrow a hidden panel leaves no shadow and catches no clicks.
- Give each designer its own state, and its draft its own key.

  The builder had one store, made when the module was imported: two designers
  on a page shared one form and one undo history, and the autosaved draft was
  read before any page code ran, under a single key for every form, tenant and
  user — on a shared machine the next user opened the last one's unsaved form,
  and a server render showed an empty designer where the browser showed the
  draft.

  - Each `<FormBuilder>` has its own store. `createBuilderStore()` makes one to
    pass as `store` when you need the state from outside; `useBuilderStore()`
    inside a designer reads that designer's state.
  - `storageKey` sets the draft's localStorage key and `autosave={false}` turns
    drafts off; `clearBuilderDraft(key)` removes one, on sign-out say.
  - The draft is opened once the designer mounts, so server and browser render
    the same; the drag-and-drop context has a stable id for the same reason.

  `useBuilderStore.getState()` and the other store methods now act on the store
  used by designer parts outside a `<FormBuilder>`, not on a `<FormBuilder>`'s —
  pass a store as `store` to reach that one.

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

- Copy and paste reach past one designer. A copied field goes onto the system clipboard as well, so it pastes into another designer, another tab, or the same form after a reload; where the browser keeps the clipboard from the page, the copy made on the page is pasted instead, whichever designer on it made it. A copy no longer pastes once something else has been copied over it, and text the user selected copies as text. `pasteField(target?, field?)` takes the field to paste.
- The designer translates a form. The inspector's new Translate tab writes a field's `translations` in core's shape: its label, placeholder, help text, tooltip and other text settings, its option labels by value and its rules' messages by rule type or validator, in a language chosen from those registered and those the form has text in, or added by tag. What isn't translated yet is marked, with the text as written as its hint, and counted for the field and the whole form; with no field selected, the form's title and description go under `settings.translations`. Each edit is one undoable step, a cleared value removes its key, and a language with no text writes nothing. The tab loads the first time it opens. `updateField` now removes a key given as `undefined` rather than keeping it with no value.
- The inspector edits a worksheet's table. Each column takes who fills it (entry, read-only or calculated), a formula with what is wrong with it shown as you type, required, unit, decimals and a footer total. `fixedRows` is a grid of rows by column with preset cells, marking read-only and calculated columns, and `columnGroups` the headers above the columns, in one row or several. What is left at its default isn't written. The table editors moved out of the designer's entry and load when a table is selected, with their English strings; `col.*`, `rows.*` and `groups.*` stay `messages` keys.
- The PDF export prints a filled report. With `values`:
  - **tables** print their rows, the headers above their columns, units, decimals and totals, across pages when long, with the headers again on each;
  - **matrices** mark their answers;
  - **repeaters** print each item with its own answers;
  - **signatures** print their picture, from a PNG or JPEG data URL only, never fetched; without one, the box holds the text `approvals` gives for the signature's name (who approved it and when, say), and is otherwise empty, with no placeholder and no words of the report's own about signing;
  - **a form's `document`** header, number, revision, issue date and footer go on every page.

  The paper is always light, and a `font` draws every piece of text, the document's header and footer and table units and cells included. A table used to print one empty row, a matrix its empty boxes, and a repeater its empty template. A blank form's signature no longer says “Sign here”: it is the same empty box.

  The `pdf-export` entry's size budget goes from 6 kB to 6.2 kB (6,348 B) for the report, approved by the founder on 2026-11-10.

- Licence hosts, shared with the workflow builder. **Breaking:** `verifyLicense(key, host, product, trust?)` takes the product explicitly, `'forms'` or `'workflow'`, as its third argument; a call from plain JavaScript that passes the trust third still checks Forms, as before. `host` is a hostname, or `{ hostname, protocol, electron }` (the new `LicenseHost` type). **Changed:** without a key, only `localhost`, `*.localhost` and loopback addresses (`127.x.x.x`, `[::1]`) run without the watermark; `*.local` names and `0.0.0.0` now need a key. A key covers preview deployments on `*.vercel.app`, `*.netlify.app` and `*.pages.dev` only for its own projects: one named for a licensed domain (`acme-git-main-team.vercel.app` for `acme.com`), or one the key lists; any key covered every preview before. Keys can carry a new optional `allow` list — `customDomains` (any host, for a SaaS whose tenants bring their own domains), `file` (pages opened from a file) and `electron` (Electron apps) — and keys without it verify as before. The editors pass the page's protocol and Electron to the check.
- `@kraftwizard/forms-core` is now a peer dependency of the components and the designer, not a dependency of each. An app that renders forms and embeds the designer gets one copy of the form engine, so the field types it registers, its expression evaluator and its schemas are the ones the components and the designer use, and the engine downloads once. Install it beside them: `npm install @kraftwizard/forms-core @kraftwizard/forms-components @kraftwizard/forms-builder`. npm 7 and later and pnpm 8 and later install a missing peer for you; Yarn asks you to add it. The forms packages now release as one fixed version, so their peer ranges always match.
- Licence keys are format 2 (`v: 2`), and the check reads no other format: no customer key of an earlier one was issued.

  - **No wildcard.** A key lists each domain, and a domain covers exactly itself. Its subdomains are covered only when the key says `subdomains: true`. A `*` or `*.` domain covers nothing.
  - **Previews are listed in the key** (`previews`), each a project's host on Vercel, Netlify or Cloudflare Pages: `acme.vercel.app` covers `acme-git-main-team.vercel.app`, `acme.netlify.app` covers `deploy-preview-42--acme.netlify.app`, and `acme.pages.dev` covers `abc123.acme.pages.dev`. They don't count against the tier's domains, though a key lists no more of them than it has domains, and never more than 5. A preview is no longer matched by the licensed domain's name.
  - **After `updatesUntil`,** a version released later stays licensed, with no watermark and no KraftWizard branding: `verifyLicense` returns `{ state: 'licensed', payload, warning: 'updates_lapsed' }` and prints a console warning to renew. It used to show the watermark. `LicenseStatus`'s licensed arm gains `warning`, and `LicensePayload` gains `subdomains` and `previews`, with `v: 2`.
  - Every key names the signing key that issued it (`kid`).

- The PDF export draws ☐, ☒ and ✓ as small vector shapes wherever they're printed: labels, values, table cells, headers and footers. Each is sized and aligned to the text around it, in the same ink, with right-aligned, multi-line and right-to-left text too, so they come out right whatever the font. Helvetica printed them as "?", and Noto Sans has none of them. The rest of the text prints as before.

  The `pdf-export` entry's size budget goes from 6.2 kB to 6.5 kB (6,656 B) for this, approved by the founder on 2026-11-10.

- Export PDFs in any script, with the values entered.

  - `font` option (`{ family, normal, bold? }`, base64 TrueType): Hindi,
    Chinese, Arabic, Cyrillic or Greek labels printed as `????` because
    jsPDF's Helvetica draws only Windows-1252. With a font that covers them,
    text is drawn as written.
  - Without a font, the whole of Windows-1252 is drawn: €, curly quotes,
    dashes, bullets, ellipses and ™ were replaced or turned into `?`.
  - Control characters become spaces instead of disappearing ("first
    linesecond line").
  - `values` option, and the preview's Export PDF passes what was entered —
    it printed an empty form whatever had been typed.
  - A PDF exporter chunk that fails to load is reported in the toolbar and the
    preview instead of failing silently.
  - Exporting under Node's ESM failed with "jsPDF is not a constructor".

  Not yet: right-to-left layout and complex-script shaping (jsPDF draws
  Devanagari conjuncts and Arabic letters unjoined), and splitting a field
  taller than a page across pages.

- PDF export follows the form's direction. A right-to-left form (`settings.direction: 'rtl'`, or the new `direction` export option) prints mirrored — text from the right margin, a row's first field on the right, tick boxes after their labels — and Hebrew and Arabic text is written in reading order rather than backwards.
- Generate the properties panel from the field types.

  - **The Main tab is built from each type's `properties` and `supports`.**
    It replaces a 1,200-line switch and hand-kept type lists, which had
    drifted:
    - 36 settings wrote keys no component read.
    - Tooltip and Size did nothing.
    - Alias-typed fields (`radioGroup`, `datePicker`) got no settings.
    - Tooltip, Breadcrumb, Menu, Modal and Embedded Form could not be
      configured at all.
  - **Saved forms are migrated on load.** The old keys (`imgWidth`,
    `openInNewTab`, `actionType`, `decimals`, `timeFormat`, …) are renamed to
    the keys the components read, so those settings take effect.
  - **The Theme editor adds "Filled buttons", "Text on filled" and "Rating
    stars".** Unset, filled surfaces follow Primary.
  - **Style-tab margins moved to the renderer,** so published forms match the
    canvas.

- Server entries without `"use client"`: `@kraftwizard/forms-core/server` (schema checking, upgrading and walking, and the URL guards — no React) and `@kraftwizard/forms-builder/server` (`verifyLicense`) can be called from Next.js route handlers, Server Actions and Server Components, where every export of the main entries is a client reference. The docs no longer say PDF export runs in Next.js server code.
- A `nonce` prop on `<KraftForm>`, `<KraftFormProvider>` and `<FormBuilder>`, and `StyleNonceProvider` / `useStyleNonce` for hosts composing their own tree. The components hand it to Radix: a select list's `<style>` element and the scroll lock that selects, menus and dialogs add both carry it, so a strict Content-Security-Policy no longer needs a hash or `'unsafe-inline'` in `style-src-elem` for them.

#### Patch Changes

- The designer imports core's Spanish and French (`@kraftwizard/forms-core/locales`) itself, now that core's main entry carries English only, so its form-language menu offers them and a form designed in either reads in it from the start.
- The header's default mark is the KraftWizard Forms mark and name, in place of a placeholder grid. `logo` still replaces it, and `logo={null}` still hides it.
- The chip that follows the pointer while a palette item is dragged takes the designer's theme, direction and language. It rendered beside the designer's element, outside its `data-kwfb-theme`, so a light designer dragged a dark chip; it now renders in the designer's overlay layer.
- Embedding the designer: the `theme` prop now works and sets the designer's own `data-kwfb-theme` attribute — light mode no longer follows any `[data-theme="light"]` ancestor such as the one next-themes or daisyUI put on `<html>` (pass `theme="light"` instead). New `logo` (or `null`) and `helpUrl` props replace the fixed KraftWizard mark and the `/docs` link, which pointed at the host's own site. The `storeLocal` and `loadLocal` actions keep to a `kraftwizard:` namespace, so a schema can no longer read or overwrite the host origin's other storage keys (values stored earlier under bare keys are not read).
- With `hidePalette` the header no longer shows the Components, Tree, Settings and Forms tabs. They choose what the palette's place shows, so without the palette they were four buttons that did nothing.
- The JSON editor checks the form's formulas with `schemaExpressionIssues`: one that doesn't parse, `^` written for a power, or a function that doesn't exist stops Apply, and a name no field holds is a warning.
- A key the designer acts on stays in the designer. Escape that deselected a field, Delete, Cmd/Ctrl+Z and the other shortcuts went on to the host page as well, so a host dialog the designer sat in closed under it; Escape in the designer's own dialogs, Code panel and Preview did the same. They now stop at the designer, and a key it leaves alone, such as Escape with nothing selected, still reaches the page. During a keyboard drag its keys are kept from the host's React handlers while the drag still hears them.
- A keystroke in the designer re-renders the field it edits, not the whole form. The canvas subscribed to the whole schema and gave every card a callback made from it, each card found its own place with a search of the tree (quadratic in the form's size), and the canvas's form provider migrated, fingerprinted and rebuilt its store on every edit, so every field on the canvas re-rendered: 339 ms per keystroke at 50 fields, and 200 fields never finished. Each card now reads its own selection and place, places are worked out once per change, the provider is rebuilt only when what its store compiles changes (names, types, rules, defaults, the tree's shape, settings), and tree rows are memoised. At 300 fields a keystroke takes a few tens of milliseconds and renders one field.
- The designer's own interface takes the KraftWizard design: the iris accent, warm neutral surfaces in light and violet-cast ink in dark, a two-column field palette, a dotted canvas with an accent selection and drop line, and restyled properties, tree, preview and dialogs. It reads Geist for its text when the page loads it, and bundles no webfont. Only `styles.css` changed: class names, props, keyboard behaviour and the evaluation badge are as they were. The light theme's focus ring and Preview header no longer keep their dark values.
- The template gallery, the Code panel and the theme editor load the first time they are opened, as chunks of their own. They were in the designer's entry, which every page that embeds it downloads; the entry is 1 kB smaller (54.1 kB gzipped).
- The Code and Preview overlays are proper modals: focus moves in when they open, Tab stays inside, Escape closes them and focus returns to the button that opened them; Preview is now a labelled `dialog`. Escape lets a popup inside the preview (a select's list) close first. The designer's dialogs no longer refocus their first control on every keystroke when given an inline `onClose`.
- At narrow widths the designer's server-rendered HTML no longer paints its panels docked before hydration. The server can't measure the designer, so it rendered the wide layout and a phone showed both panels until hydration snapped them away as drawers; until it has measured itself, the designer now hides the panels that will be drawers by the window's width (under 1180px the palette, under 900px the inspector).
- A designer narrower than 1,180px now opens with its side panels closed. It measured its width after the first paint, so it drew the panels docked and then slid them away as drawers, with the component palette half off the edge meanwhile. Drawers still slide when they open and close.
- A `licenseKey` that isn't a string no longer leaves the designer "checking" for good. A number or an object from plain JavaScript threw inside `verifyLicense`, so the check never settled and the designer showed neither the watermark nor KraftWizard's branding; `verifyLicense` now answers `unlicensed` ("The licence key is not a string") for any such value, and a check that fails for any reason ends as `unlicensed`.
- Open a form in the designer without corrupting the host's stored forms.

  The designer applied `initialSchema` by merging it into a store that outlives
  any one builder, after its `onChange` effect had already fired with whatever
  that store held. A host wired as `onChange={(s) => api.save(formId, s)}` saved
  the previous form over the one being opened, every time it was opened; the
  opened form inherited the previous one's description, theme and language; and
  one undo brought the previous form back, ready to be saved.

  Opening a form now replaces the schema outright, brings it up to the current
  schema contract (as importing already did, so an old saved `"false"` default
  no longer ticks a consent box), and starts a fresh undo history and
  selection. `onChange` fires for the user's own changes only — edits, undo and
  redo, imports and templates — and never for the form the host passed in, and
  an inline handler no longer re-reports the same schema on every render.

  Passing a form with a different `id` to a mounted designer opens that form; a
  re-render with the same form keeps the user's edits. The new `schemaKey` prop
  names the form when its `id` does not. Loading a template replaces the form
  rather than merging into it, and stays one undoable step.

  The store gains `loadSchema` (open a form), `replaceSchema` (replace the form
  as one undoable edit) and `revision`, which counts the user's changes.

- Packaging and API hygiene: four `@radix-ui/*` dependencies no file imported are removed; `DeviceView` and `InsertTarget`, which public types name, are exported; new fields copy their type's default props without `structuredClone` (missing from browsers the ES2020 target covers, and throwing on a function in default props); and download links are revoked after the download has started rather than at once.
- Cmd/Ctrl+V pastes with no field selected, where a palette click would put a field. The shortcut gave up before paste whenever nothing was selected, so copying a field, clicking the empty canvas and pasting did nothing. With nothing copied, the key is left to the page.
- The theme editor's preset buttons have a background of their own. They took the browser's, or, under a host's button reset, none, so they read as bare text on the panel.
- Preview computes computed fields. Core carries no expression evaluator and the designer installed none, so a calculated field sat empty in Preview. It now loads `@kraftwizard/expressions`, a new dependency, when Preview opens, and keeps an evaluator the host installed.
- The README says what the designer does. Its props table lists every prop of `FormBuilderProps` — `licenseKey` and `paletteFilter` were missing — and a test now fails when the table and the props type differ. It no longer tells hosts to call `registerAllComponents()`, which the designer does itself (the root README said the same), and the root README says the designer keeps an autosaved draft in `localStorage`, under a `storageKey` per user and form.
- The designer's parts subscribe to what they show: the toolbar, palette items, tree rows, inspector sub-editors, theme editor, preview and template gallery no longer re-render on every keystroke anywhere in the designer (they subscribed to the whole store); the toolbar and palette read the form when a button is pressed.
- Ship the utilities the designer uses in `@kraftwizard/forms-builder/styles.css`.

  The stylesheet was built from a file with no `@tailwind` directive, so it held
  none of the Tailwind utilities the designer's markup relies on. It looked right
  only in the demo, whose own Tailwind build scans this package. A customer who
  imported the stylesheet as documented got a Preview that rendered inline below
  the designer with no overlay or backdrop, a Code panel that pushed the canvas
  down, and unstyled template, theme and rules panels.

  The utilities are now built into the stylesheet and scoped to the designer's
  own roots (`.kwf-builder` and each exported panel), so they cannot restyle the
  host page. The Preview overlay, which renders beside `.kwf-builder` rather than
  inside it, has its own `.kwf-builder-preview` rule. Its frame now falls back to
  the default colours when no theme stylesheet defines the `--kwf-*` tokens,
  instead of turning transparent over the dark backdrop.

- Where the palette is a drawer, the header's Components, Tree, Settings and Forms tabs open it on what they chose. A click changed the closed drawer's contents and showed nothing until the drawer was opened by hand, as at 1280px in an app with a sidebar. Focus goes into the panel, one that loads when first opened included.
- Two designers on one page no longer collide. The inspector's, the JSON dialog's, the Code panel's, the template confirmation's and the theme editor's ids were fixed strings (`kwf-prop-name`, `kwf-json-text`, `kwf-code-title`), so the second designer's labels named the first one's inputs; each designer's are now its own. Two designers that autosave under one `storageKey` — the default, say — overwrote each other's drafts silently; the console now says so. The README shows how to offer each designer, or each tenant, its own field types through `paletteFilter`, as types are registered for the whole page.
- A licensed designer no longer names KraftWizard when it refuses an import: "Not a KraftWizard schema" became "Not a form schema" wherever the designer shows no KraftWizard branding, as `showsBranding` decides; the Spanish pack has both.
- Stop shipping the builder's source in its source maps.

  The published tarball carried eight source maps with `sourcesContent`: the
  complete, commented TypeScript of the commercial designer — properties panel,
  code generator and the licence check itself — in 850 kB of its 1,459 kB. Anyone
  installing the evaluation package received the product's source.

  The builder now publishes without source maps (667 kB unpacked). The MIT
  packages keep theirs. `pack:check` refuses a non-MIT package whose tarball
  contains a source map.

- `callApi` sends what the action needs and no more: the body is the field's own value plus only the fields its new `fields` param lists (it sent every value in the form, passwords included); methods are limited to GET, HEAD, POST, PUT and PATCH; and only the `Content-Type`, `Accept` and `Accept-Language` headers a schema sets are sent. An `allowedApiHosts` entry can now be a URL prefix (`https://api.example.com/forms/`) to keep a schema to the endpoints meant for it. The designer's callApi editor offers the same methods and a list of other fields to send.
- The empty canvas's and empty containers' hints use the designer's muted text colour instead of 60 % opacity, which measured 2.4:1.
- Keep a cleared property cleared.

  Clearing a text property saved `undefined`, which the store deletes, so a
  property the field type has a default for — a text field's placeholder "Enter
  text", a label, a currency code — came back: on the canvas straight away, and in
  the saved JSON, after a reload, in the preview and in a PDF, while the
  properties box stayed empty. Such a property now keeps an empty string; one the
  type has no default for is still removed. The Label, Placeholder, Help text and
  Tooltip boxes also show the field's effective value, as the canvas does.

- Generated code works as given: a component whose title matches an import (`Form Craft`) is named `KraftFormForm` instead of clashing with `KraftForm`; a generated React file can be pasted back into the designer's import, as its header says; the Zod target's install line is `npm install zod`; and a form with `callApi` actions allowlists the hosts they post to (`allowedApiHosts`), without which the action did nothing in the generated app.
- A field dropped onto a Columns block, in the gap around its columns, goes into its last column. Columns now declares the children it lays out (`allowedChildTypes`: Column, Cell and Header Cell), as Tabs and Wizard do, so the designer routes anything else into a column; it sat beside the columns instead, and the block turned into a grid of cells. A field is never routed into a Header Cell, which holds none. The toolbar's Canvas width sets the canvas's width: Tablet is 768px and Mobile 375px, with a phone's margins, so a half-width row stacks there as it will on a phone; it only set the preview's size, so the canvas stayed as wide whichever was chosen. The designer's own buttons no longer show the browser's grey, raised button on a page with no CSS reset: a column's remove button, Add Column and the preview's device and close buttons were. A zero-specificity reset gives them a transparent background, no border of the browser's and the designer's font; the form on the canvas, and a host's button in it, are left alone.
- Descriptors and export formatters: `builtInDescriptors` is a frozen copy, not the array that gets registered; the map descriptor gets designer properties, shared-setting support and a formatter like every other type; `formatValue` takes the form's locale as a third argument, so exports say "Oui"/"Sí" rather than "Yes" and write numbers and dates in the form's locale (the PDF export passes `settings.locale`); and select, radio, autocomplete, checkbox-group, multi-select and matrix answers print by their labels instead of their raw values.
- Designer accessibility: focus is a solid 2px ring in the accent colour (the soft halo measured about 1.3:1); filled danger buttons use a deep red that white text reads on (2.8:1 before, in the dark theme); the inspector's Main / Style / Actions / Rules tabs are a tablist with selected state and arrow-key movement; closed drawers are inert, so Tab no longer walks into hidden panels; and the drop animation is skipped for people who prefer reduced motion.
- Make the design canvas and structure tree work by keyboard and screen reader.

  Selecting a field was click-only: the whole card was the drag activator, so
  Enter on it started a drag and never selected. The rendered field's real inputs
  sat in the tab order — the stylesheet said the canvas made them `inert`, but
  nothing did. The tree had no tab stop until something was selected and no
  arrow keys. Reordering was drag-only, keyboard drops always landed before their
  target (so moving a field down one place left it where it was), drag
  announcements read raw ids, and deleting a field dropped focus on the page.

  - Each canvas card is one tab stop, named for its field. Enter or Space selects
    it, Delete removes it. The rendered field inside is `inert`.
  - Keyboard dragging starts from a drag handle; a pointer still drags from
    anywhere on the card. A keyboard drop lands after a target below where the
    field started and before one above.
  - Move up and Move down buttons, and `Alt + ↑` / `Alt + ↓` for the selected
    field, move it one place without dragging. The store gains
    `nudgeField(fieldId, 'up' | 'down')`.
  - A selected card's controls join the tab order after it, so a long form is
    not five stops per field.
  - Drag announcements name fields: "Picked up Email", "Email will go after
    Phone", "Email was dropped after Phone".
  - Deleting, duplicating, pasting or moving a field keeps focus on the field
    acted on, or its neighbour — not the page.
  - The structure tree follows the ARIA tree pattern: one tab stop, arrow keys,
    Home and End, Right and Left to open, enter, close and leave rows, Enter to
    select, F2 to rename and Delete to remove the focused row.

- Keep the designer's keyboard shortcuts inside the designer.

  They listened on the whole document, and undo was handled before the
  text-editing check: Cmd/Ctrl+Z in the host page's own text fields — or in the
  designer's Label box — undid the designer instead, and Backspace on any focused
  button, the host's or Cancel in the designer's own clear-form dialog, deleted
  the selected field. Cmd/Ctrl+V pasted a field into the form from anywhere on
  the page.

  Shortcuts are now handled on the designer's own element, only for keys pressed
  inside it, never inside a dialog or a text input, and Delete and Backspace
  leave buttons and other controls alone.

- One bad schema no longer takes the designer down, or keeps it down.

  The only check on an imported schema or the autosaved draft was that `fields`
  was an array. A field whose props had the wrong shape — `matrix.rows: "x"`,
  `select.options: "abc"` — threw when selected and unmounted the whole designer;
  autosave had already written it, so every reload crashed again until
  localStorage was cleared by hand.

  - Importing checks the schema's structure (`validateSchema`: shapeless fields,
    duplicate ids and keys, nesting) and refuses it with the reasons, and refuses
    a file over 5 MB.
  - A draft with structural errors is set aside under
    `kraftwizard.forms.builder.draft.rejected`, with a console warning, instead of being
    loaded.
  - The properties panel contains a field it cannot draw, saying so and offering
    to delete the field or undo; the rest of the designer stays usable.
  - Any other failure shows a way back — Undo last change, Discard draft — in
    place of the designer, and the change that caused it is not autosaved.

- A drag can no longer delete the field being dragged.

  Drop targets were told apart by their ids — `canvas`, `container-<id>` — so a
  field whose own id began `container-` was taken for the body of a container
  that did not exist. And moving a field removed it before checking that its
  destination existed, then saved the result: the field, or a whole container
  with everything in it, disappeared.

  Drops are now routed by what each target registered itself as, under ids no
  field is likely to take; a drop on anything else does nothing. `placeField`
  (and `moveFieldTo`) leave a field where it is when the destination is not in
  the form.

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

- The inspector edits the form itself when no field is selected: title, description, form id, text direction (so right-to-left forms can be authored) and when fields are checked (on leaving, while typing). Nothing in the designer wrote these, so every form was "New Form" in its code, PDF and file names.
- Generate code that compiles for any schema, and that a schema cannot inject into.

  A field's pattern went into the generated Zod file as a regex literal and the
  form's id into the generated component's fetch URL, both as they stood. The
  date pattern `^\d{2}/\d{2}$` broke the file with five syntax errors, an empty
  pattern turned the rest of the line into a comment, and a quote in either let
  an imported or tenant-authored schema write code into the customer's component
  or server-side schema. Patterns are now written as `new RegExp("…")` from a JSON
  string and the URL as a JSON string of the encoded id; an empty or invalid
  pattern, or a limit that is not a number, is left out, as the form ignores it.
  Every target generated from every bundled template is now compiled in tests.

- The inspector starts afresh for each field: its tabs are keyed by the selected field, so the options editor no longer opens in the previous field's URL mode with its "Valid response", and a half-typed JSON value cannot be saved into the next field. The JSON property editor is controlled (it follows undo and selection changes, and marks text that does not parse instead of silently dropping it), and the options editor's Manual / From URL toggle reports which is on (`aria-pressed`).
- Carry the licence check into every exported building block.

  The licence check and its watermark lived only in `<FormBuilder>`, while the
  palette, canvas, inspector, toolbar, tree and preview were public exports. A
  host composing its own designer from them — the documented route to a custom
  layout — ran unlicensed and unmarked on any domain.

  Each exported block now carries the check. Inside `<FormBuilder>` or the new
  `<BuilderLicense licenseKey={…}>` it uses that licence, which is verified once
  and shows a single watermark; used on its own, it checks for itself, so without
  a key it shows the "Unlicensed — evaluation only" watermark on any origin that
  is not local, in the corner of the page. `PreviewPanelProps` is now exported.

- Let licence signing keys rotate, and single licences be revoked.

  The verifier knew exactly one public key and licence keys did not say which key
  signed them. A leaked signing key could only be replaced by shipping a new
  public key, which invalidated every customer's licence at once; and a refunded
  or charged-back licence could never be revoked, even in a later release.

  Licences now record the id of the key that signed them (`kid`, with a payload
  version `v`), and the builder trusts a ring of public keys: keep the previous
  key after rotating and the licences it signed stay valid, remove it to revoke
  them all. A list of revoked licences ships with each release. Licences issued
  before key ids existed are checked against every trusted key, so they keep
  working. `scripts/sign-license.mjs` writes `kid` and `v` and gains a `revoke`
  command, and `pack:check` checks every key in the ring, including that each id
  matches its key.

- A fully qualified hostname with a trailing dot (`example.com.`) matches its licensed domain. Which preview deployments a key covers is in the licence-hosts change.
- Licence keys are checked against KraftWizard's production signing key, id `69ed47a788071ba8`, and no longer against the development key, `a9291728633e71ac`. A key signed with the development key now reads as unlicensed; keys issued from the licence portal or by KraftWizard verify. The package metadata names the source repository, github.com/kraftwizard/kraftwizard, and its issue tracker.
- Licence keys can name the product they unlock. A key without one is a Forms key, as every key issued so far is; a key for KraftWizard Workflow no longer unlocks the form builder, and a Suite key unlocks both. The verifier is now shared with the workflow builder.
- The licence's 12-month update window is enforced, without disabling anything: each build carries its release date, and a key whose `updatesUntil` is earlier than the installed version's release date reads as unlicensed (watermark and console notice, naming the dates and how to renew). Versions released inside the window stay licensed for good. `verifyLicense` accepts a `releaseDate` option.
- Verify a licence key on pages served over plain HTTP.

  Browsers expose WebCrypto (`crypto.subtle`) only to secure contexts, and the
  licence check returned "unlicensed — serve over HTTPS" without it. A builder
  running on an intranet host or a staging box without TLS showed the evaluation
  watermark to a customer holding a valid key.

  Where WebCrypto is missing, the same ECDSA P-256 / SHA-256 signature is now
  verified in plain JavaScript. It accepts exactly what WebCrypto accepts: the
  test suite checks it against Node's SHA-256 and against signatures WebCrypto
  made, including edited payloads, other keys and malformed signatures.

- List-type property editors (tag suggestions, colour presets, rich-text toolbar, list default values) keep what is typed and read it into items when the box is left (or on Enter in a one-line box). They split, trimmed and filtered on every keystroke, so "New York" lost its space as it was typed and a new line could not be started.
- Matrix answers are keyed so they stay put: rows and columns may be `{ value, label }`, so rewording a label keeps its answers; text, number and select cells are stored under their row (`{ row: { column: value } }`) instead of a flat `row-column` key, where "A-B" + "C" and "A" + "B-C" collided (flat keys saved earlier are still read); and a required matrix needs every row answered. Field types can say what counts as unanswered with the new `FieldTypeDescriptor.isEmpty`. The PDF export prints the labels of keyed rows and columns.
- The stylesheet honours `prefers-reduced-motion` (animations and transitions, inline ones included, stop; the scroll to the first error is instant) and has print rules (no shadows or motion, fields not split across pages, no dismiss buttons or wizard navigation). The skeleton placeholder pulses twice instead of forever, and the panel's `shadow-kwf-sm` now exists. A progress bar's `color` colours its bar only — it was also applied as the field's text colour; the designer edits it as "Bar colour" and hides the generic Text Color for such types.
- Keep a field's name exactly as typed.

  The Name box saved every keystroke through slugify-and-suffix and showed the
  result back: typing `emailConfirm` beside an `email` passed through `email`,
  became `email2` and ended as `email2Confirm`; `user_id` became `userId`, and
  `address.city` became `addresscity`. Clearing the box saved an empty name, and
  layout fields took names too, so a Panel labelled "Email" took `email` from the
  input added after it.

  - The Name box edits a draft, saved on Enter or on leaving it; Escape puts the
    saved name back. A name the field cannot take — empty, with characters other
    than letters, digits, `_` and `-`, reserved, or another field's — is refused
    with the reason, and the saved name stays. The tree's rename (F2) follows the
    same rules.
  - The store's `renameField` sets the name exactly as given and returns why it
    refused one, or `null`.
  - New layout and display fields get no name; fields that hold a value — and an
    embedded form, which holds its fields' record — still do, and the embedded
    form's Name can now be edited.

- Every package declares the Node versions it is tested on (`engines.node: >=22`); CI runs on Node 22 and 24 and releases on Node 24. Node 20 reached end of life on 30 April 2026.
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
- Paste (Cmd/Ctrl+V) places the copy where a palette click would — inside a container you selected, otherwise after the selection at its depth — and under the same structural rules, so a pasted Tab, Column or Wizard Step lands in (or is wrapped in) its container instead of becoming an orphan at the root that renders nothing. `pasteField` also accepts an insert target.
- Rewrite PDF export so it renders the actual form.

  The old layout mixed units and shapes, producing a page that did not resemble
  the form it came from:

  - **Every control was drawn on top of its own label.** The document is created
    with `unit: 'mm'` but the code used `fontSize` — points — directly as a
    distance, offsetting each box ~11mm upward.
  - **Column widths were divided by the span twice.** A three-column row computed
    57mm per field and then re-applied the span inside the field renderer, drawing
    each at 19mm with the text wrapped and spilling out of the box.
  - **Static content was framed as an input.** Spacers, HTML blocks and headings
    each got an empty text box, so the export read as a form of blank fields.
  - **`????????`** — a password placeholder, superscripted dilutions (`10⁻¹`) and
    a summation (`ΣC / ΣV`) all fell outside Latin-1 and became question marks.
  - Long button labels were clipped by a fixed-width pill.

  The layout now measures in millimetres throughout, applies each field's column
  span once, decides between a control and a note from the registry's `isInput`,
  transliterates common non-Latin-1 characters, and sizes buttons to their text.
  Matrix and table fields render as real grids, containers as titled frames, and
  each page carries a "Page n of m" footer. Output remains vector text — selectable
  and searchable, not a screenshot — and still needs no DOM, so it runs server-side.

  Also adds a `PDFExportConfig.pageNumbers` option (default `true`).

- PDF export prints a long answer in full, keeps the line breaks it was typed with, and carries an answer or note taller than a page onto the following pages instead of cutting it off at the bottom edge.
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

- Rules, actions and expressions follow a field when it is renamed or duplicated.

  Renaming rewrote only the field's own `name`: a condition on `country`, an
  action aimed at it and an expression reading it kept the old name, so renaming
  `country` to `countryCode` silently switched off "show State when country is
  US". Duplicating or pasting copied every rule verbatim, so a copied Address
  section followed the original section's inputs.

  - A rename rewrites every reference to the field's old name — condition
    subjects (in `and` / `or` too) and targets, action `targetField`s, computed
    expressions and dependencies — in the field's own key space, leaving an item
    template that has a field of that name of its own alone. In an expression it
    rewrites the field where it is read, not properties, calls or strings (other
    than the argument of `$()`), and reads a name that is not an identifier
    through `$()`.
  - A duplicated or pasted field or section points its references to fields
    inside it at their copies.
  - The Rules tab says when a rule reads a field that is not in the form, and
    shows a rule that names its field by id.

- Make the designer's Required rule mark the field as required.

  Adding a `required` validation rule wrote only `field.validation`. The asterisk
  beside a label comes from `props.required`, which is a different key read by a
  different consumer, so the field blocked an empty submit while looking entirely
  optional — the user discovered it was mandatory by being refused. Adding or
  removing the rule now keeps the marker in step.

  Also: the Actions tab's hint now points to `registerAction()` for adding your
  own actions, and the last hardcoded blue in the properties panel uses a theme
  token.

- Built-in rules check what they say. `pattern` must match the whole value, as HTML's `pattern` does (`[0-9]{5}` no longer accepts "abc12345xyz"), and takes `flags` (`i`, `m`, `s`, `u`). `minLength` / `maxLength` on a list count the items chosen. `required` accepts `false` as the answer to a choice; only a tick box or switch must be `true`. Generated Zod schemas anchor patterns the same way.
- The rules editor no longer passes off what it cannot edit as something else: an action it has no control for (`setProps`) or an unknown operator is shown as written instead of as "Show" or "Equals", and a rule's `and`/`or` conditions, `then.target`, `setProps` props and `else` branch are listed under the rule ("Also, kept as written: …"). Validation limits keep decimals and show a limit of 0 (they went through `parseInt` and `|| ''`).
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

- Save says what happened: `onSave` may return a promise, and the toolbar shows "Saving…", then "Saved" — or "Could not save. Try again." when it rejects or throws (it said "Saved" either way). Without `onSave`, Save writes the local draft at once and says so only if the browser stored it. The store gains `flushDraft()` and `flushPendingDraft()`, and a pending autosave is written when the page is left.
- Store invariants: deleting a container lets go of a selected field inside it; a Tabs, Wizard or Columns keeps its last tab, step or column whichever way a delete comes (canvas and tree could empty it); a duplicate is selected as inserted, so the next palette click goes after it rather than into it; and `insertField` gives every field in the subtree an id, not only its root.
- Themes: a token map may name the theme it adjusts (`{ base: 'dark', primary: '#7c3aed' }`), and the designer's theme editor uses that instead of spreading a theme name into `{0: 'd', 1: 'a', …}`. Token names must be custom-property names and values must not close the declaration or load a resource (`url(…)`): the provider drops such tokens from a schema's theme, the editor refuses them, and its "As CSS" export contains only its own tokens with values the browser accepts.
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

- Public types that rejected valid code: a condition's `value` is optional (`isEmpty` and `isNotEmpty` take none); `onChange` in `FieldComponentProps` is a method, so a component written for any value can be registered for a narrower type; a descriptor's `category` is optional (listed under "Other"); `options` may hold bare strings and a file field's `maxSize` may be text (`"5 MB"`), as the runtime accepts; a computed field built in code may use a function; and `useField`'s `inputProps` can be spread onto an `<input>` for number and boolean fields.
- Undo history: form-level edits coalesce like field edits — typing a title or dragging a theme colour is one undo step instead of one per keystroke or picker tick, which pushed every structural edit out of the 50-step history (`updateSchema` takes an optional coalescing key). Undo and redo let go of a selected field that the restored form no longer has, and discarding the draft cancels an autosave still pending, which wrote the discarded form back.
- New options, table columns and matrix rows and columns take the next free number instead of the count, so removing one and adding another no longer creates a second `col2` or `option2` sharing its data key; each editor also warns when two entries share a value.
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

- Generate a Zod schema that accepts what the form actually submits.

  The generated server-side schema answered 400 to valid submissions. Its type
  switch matched `multiSelect` and `dateTime`, which nothing registers; a slider,
  range, date range, file, matrix, table and repeater became a string or a number;
  a repeater's template fields became top-level keys; an optional field was only
  `.optional()`, though the store submits '' for a blank text field and null for
  a blank number; and a required consent box was `z.boolean()`, which accepts
  false.

  Each type now has the shape the store submits — option values keep their type,
  a range is `{ min, max }`, a date range `{ start, end }`, a file list carries
  name, size and type, a repeater is a list of item objects — an optional field
  also accepts its blank, a required checkbox must be `true`, and a type's own
  checks (an email field's address check) are included once.

- Updated dependencies: `@kraftwizard/forms-core@0.2.0`, `@kraftwizard/forms-components@0.2.0`, `@kraftwizard/expressions@0.2.0`

# @kraftwizard/forms-builder

Drag-and-drop form designer for
[KraftWizard Forms](https://forms.kraftwizard.com).

> **Commercial software.** Free to evaluate, licence required for production.
> See [LICENSE.md](./LICENSE.md). The rest of KraftWizard — `@kraftwizard/forms-core`,
> `@kraftwizard/forms-components`, `@kraftwizard/forms-themes` — is MIT.

```bash
npm install @kraftwizard/forms-builder @kraftwizard/forms-core
```

`@kraftwizard/forms-core` is a peer dependency: your app, the designer and its
components share one copy of the form engine, with your own field types in it.

## Usage

```tsx
'use client';

import { FormBuilder } from '@kraftwizard/forms-builder';
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-builder/styles.css';

export default function Designer() {
  return (
    <FormBuilder
      onSave={async (schema) => {
        await fetch('/api/forms', { method: 'POST', body: JSON.stringify(schema) });
      }}
    />
  );
}
```

The designer registers the built-in field types itself, so it needs no
`registerAllComponents()`; call that where you render forms with `<KraftForm>`.
The two stylesheets are all the designer needs: your app does not have to run
Tailwind or scan this package. Their utilities apply only inside the designer
and its forms, so nothing in them restyles the rest of your page. An app on
Tailwind v4 or other cascade layers imports `styles.layer.css` from both
packages instead, before its own CSS, so its utilities win and Tailwind's
Preflight doesn't restyle the designer (see "Which stylesheet?" in the
components README).

### Props

| Prop | Type | Notes |
|---|---|---|
| `initialSchema` | `FormSchema` | The form to open. Replaces what the designer held, with a fresh undo history. Pass a form with another `id` to open that one; a re-render with the same form keeps the user's edits |
| `value` | `FormSchema` | The form, controlled by the host: each new `value` is shown, as one step the user can undo, and passing back what `onChange` reported changes nothing. Takes the place of `initialSchema` and the autosaved draft |
| `schemaKey` | `string` | Which form `initialSchema` is, when its `id` does not say. Defaults to `initialSchema.id` |
| `onChange` | `(schema) => void` | Fires after each change the user makes (edits, undo, redo, import, template), never for the form you opened |
| `onChangeDebounce` | `number` | Milliseconds to wait after the user's last change before calling `onChange`, once, with the form as it is then; `0` (the default) calls it after each change. A waiting call is made at once when the designer unmounts or the page is hidden |
| `onSave` | `(schema) => void \| Promise<unknown>` | Save button and Cmd/Ctrl+S; a returned promise shows Saving…, then Saved or a failure. Only the form as it was when the save began is marked saved. Without it, Save writes the local draft |
| `onDirtyChange` | `(isDirty: boolean) => void` | Called when the form gains or loses unsaved changes, for a "leave without saving?" prompt. The store's `isDirty` says the same |
| `hideToolbar` | `boolean` | |
| `hidePalette` | `boolean` | Hides the palette, and the header's Components, Tree, Settings and Forms tabs, which choose what its place shows |
| `paletteFilter` | `(descriptor) => boolean` | Which registered field types the palette offers; all by default. Types are registered for the whole page, so this is how two designers, or two tenants, offer different ones (see Persistence) |
| `hideProperties` | `boolean` | |
| `templates` | `HostTemplate[] \| () => Promise<HostTemplate[]>` | Your own templates in the Forms tab, above the built-in ones (see Templates, code and theming) |
| `builtInTemplates` | `boolean` | Offer the five built-in templates too; `true` by default |
| `propertyEditors` | `Record<string, ComponentType<PropertyEditorProps>>` | Your own controls for field settings, by key (`placeholder`) or by type and key (`rating.max`) (see Your own editors and panels) |
| `slots` | `{ toolbar?: ReactNode; inspector?: (field) => ReactNode; panel?: ReactNode }` | Your own panels at the end of the toolbar, at the foot of the inspector, and a side panel |
| `theme` | `'light' \| 'dark'` | The designer's colour scheme (dark by default), on its own `data-kwfb-theme` attribute |
| `colorScheme` | `'light' \| 'dark'` | Light or dark for the forms on the canvas and in Preview, as on `<KraftForm>`. Left unset they follow the device. The designer's own chrome is `theme` |
| `logo` | `ReactNode` | The header's mark; `null` for none. By default KraftWizard's, which a licensed designer leaves out |
| `helpUrl` | `string` | A Documentation link in the header; none by default |
| `licenseKey` | `string` | Your commercial licence key, checked in the browser with no network call. Without one the designer works in full and shows an evaluation watermark off `localhost` (see Licensing) |
| `sanitize` | `(html) => string` | Renders HTML fields as HTML on the canvas and in Preview. Without it they show plain text. Pass `sanitize` from `@kraftwizard/sanitize-dompurify` |
| `nonce` | `string` | Your Content-Security-Policy's style nonce, for the `<style>` elements popups add on the canvas and in Preview (see Server rendering and CSP in the main README) |
| `storageKey` | `string` | localStorage key of the autosaved draft. Give each user and form its own (see Persistence) |
| `autosave` | `boolean` | Autosave a draft and restore it on the next visit. Default `true` |
| `store` | `BuilderStore` | The designer's state, from `createBuilderStore()`, to read or drive it from outside. Without it each designer has its own |
| `locale` | `string` | The language of the designer's own interface, a BCP 47 tag; `en` by default. `es` loads a Spanish draft pack the first time it is used. Arabic, Hebrew, Persian and Urdu lay the designer out right to left. Not the form's language, which the toolbar's picker sets (see Languages) |
| `messages` | `Messages` | The designer's strings over the shipped ones: a pack from `@kraftwizard/forms-builder/locales/<code>`, your own translation, or a few words (`{ 'tb.preview': 'Try it' }`). A key that isn't the designer's is a type error |
| `className` | `string` | |
| `zIndex` | `number` | The z-index of the layer the dialogs, Code panel, Preview and drag overlay open in, at the end of `<body>`; `100000` by default |

The designer adapts to the width it is given, not the viewport, so it works
inside any host layout. From 1180px both side panels are docked. Between 900
and 1179px the palette becomes a drawer. Below 900px both panels are drawers
and the secondary toolbar actions move into a "More" menu. Where the palette
is a drawer, the header's Components, Tree, Settings and Forms tabs open it on
what they chose. Server-rendered,
before it has measured itself, the designer goes by the window's width
instead, so a phone doesn't paint docked panels that then snap away.

The dialogs, the Code panel, the Preview and the drag overlay open in a layer
of their own at the end of `<body>` (`.kwf-builder-layer`), in the designer's
theme, direction and language (a light designer drags a light chip), so a host header or an ancestor with a
`transform` doesn't cover or clip them. `zIndex` sets the layer's z-index. The
designer itself is `isolation: isolate`: its drawers and menus stack inside it,
not against your page. `--kwfb-*` tokens set on the designer's own element
don't reach the layer; set them on `.kwf-builder, .kwf-builder-layer` (see
Theming the designer's own chrome). A host dialog that keeps focus inside its
own element pulls it back out of the layer, so let its focus trap allow
`.kwf-builder-layer`.

## Languages

The designer's own interface — header, toolbar, palette, canvas controls,
tree, inspector, theme editor, templates, code panel, preview, dialogs and
what a screen reader hears while dragging — comes from a catalogue of 555
strings. English loads with the designer. Every other language is a pack
of its own: `locale="es"` loads the Spanish draft the first time a
designer runs in Spanish, or import it to have it at once:

```tsx
import { FormBuilder } from '@kraftwizard/forms-builder';
import es from '@kraftwizard/forms-builder/locales/es';

<FormBuilder locale="es" messages={es} />
```

`messages` also replaces single strings, and names what comes from a field
type's descriptor in English: `type.<type>` for a type's name,
`category.<category>` for a palette group, `prop.<key>` and `hint.<key>`
for a setting's label and hint. The Spanish draft names the built-in types;
their settings stay in English.

A right-to-left `locale` sets `dir="rtl"` on the designer, which is laid out
with logical CSS properties: the palette and its drawer move to the right,
and the arrow keys of the tree and the inspector's tabs follow. The canvas
and the preview keep the form's own direction, from its language or its
Text direction setting. For panels laid out by hand, wrap them in
`<BuilderLocaleProvider locale messages>`.

The toolbar's form-language picker writes the form's `settings.locale`, and
offers the languages `@kraftwizard/forms-core` has registered
(`registerLocale`), not a fixed English, Spanish and French.

## The canvas renders your real components

The designer does not draw approximations of your fields. It mounts
`@kraftwizard/forms-core`'s renderer in design mode and decorates each field with
selection chrome, so the canvas, the preview, the published form and the PDF
export are the same code path. A component that is broken in production is
broken on the canvas too, which is the point.

Each field on the canvas re-renders only when it changes: typing in one
field's label re-renders that field, however long the form (a test holds a
keystroke at 300 fields to one field rendered).

## What the panels do

**Main** — label, name, placeholder, help text, tooltip, size, default value,
and the settings of the selected field's type. The panel is generated from the
type's descriptor (`properties` and `supports`), so a custom type registered
with `properties` gets its own settings here, and every setting shown is one
its component reads. Forms saved by earlier versions under old keys
(`imgWidth`, `actionType`, …) are migrated on load.

**Style** — row and column span on a 12-column grid, margins, text and
background colour. Colours are applied as `--kwf-text` / `--kwf-background`
overrides on the field, so the label, the control and any nested field follow.

**Actions** — lifecycle actions (`onChange`, `onBlur`, `onFocus`) with optional
debounce. The handler list is read from the engine, so an action you register
with `registerAction()` appears here automatically.

**Rules** — validation rules, and conditional show / hide / enable / disable /
setValue driven by any other field in the form, including fields nested inside
containers. A condition takes "and" conditions that must also hold and "or"
conditions that stand in for it, each of which can have its own (**+ And**,
**+ Or**, two levels deep), and a rule can say what happens **Otherwise**.
That is the engine's `when.and`, `when.or` and `else`, evaluated as
`(condition AND all of and) OR any of or`. A rule you open and leave alone
keeps its shape: no empty lists are added and no keys move. The editor loads
the first time the Rules tab opens.

**Tables** — a table's settings hold a worksheet. Each column says who fills
it: the person (entry, which can be required), the form (read-only, from the
fixed rows) or the row (calculated, with a formula over the row's cells by
column id and the form's fields; what is wrong with it shows as you type).
Each takes a unit, decimals and a footer total. **Fixed rows** is a grid of
rows by column whose cells are the presets: add a row and the table has a set
number of rows, read-only and calculated columns marked. **Column groups** are
the headers above the columns, in one row or several, each across a number of
columns and down a number of header rows. What is left at its default isn't
written, and a column you don't touch keeps its shape. These editors load
when a table is selected.

**Calculation** (on the Main tab of a field that holds a value) — turn on a
calculation and write its formula, with what is wrong with it shown as you
type. **Blank until these are filled** is `computed.blankWhen`, fields or
`list.column`: without it, blanks count as 0. On a number or text field,
**Show as a result, not an input** is `displayOnly`. **Sensitive** marks
personal or secret data, never kept in an unfinished response; passwords and
signatures always are. This section loads with the tab.

**Document** (in the form's settings, with no field selected) — a controlled
document's number, revision, issue date, header and footer, written to
`schema.document`. An emptied value takes its key away, and with none left
the form has no `document`.

## Your own editors and panels

`propertyEditors` replaces the inspector's control for a setting with your
own: by its key, for every type (`placeholder`), or by type and key
(`rating.max`), which wins. Your component gets the selected `field`, the
setting's `name`, its `value`, `onChange` (one change the user can undo;
`undefined` unsets it), the `label` the inspector shows and the `id` that
label names. By type and key, a setting the type doesn't declare is added
under More settings.

`slots` places your own panels: `toolbar` at the end of the toolbar, and
`inspector`, given the selected field (or `null` for the form's own
settings), at the foot of the inspector under whichever tab is open. `panel`
is a side panel after the inspector, over the canvas where the designer is
narrow. Your content draws its width, border and background, and you decide
when it shows, from a `toolbar` button, say. Hidden with `display: none`, it
stays mounted and takes no room.

```tsx
import { FormBuilder, type PropertyEditorProps } from '@kraftwizard/forms-builder';

function BrandColour({ id, value, onChange }: PropertyEditorProps) {
  return <input id={id} type="color" value={String(value ?? '#000000')} onChange={(e) => onChange(e.target.value)} />;
}

export function Designer() {
  return (
    <FormBuilder
      propertyEditors={{ 'button.color': BrandColour }}
      slots={{ toolbar: <button type="button">Publish</button>, inspector: (field) => (field ? <p>Used in 3 forms</p> : null) }}
    />
  );
}
```

What's inside the designer can change the form: `replaceSchema`, from
`useBuilderStore` in a panel, swaps the whole form as one change the user can
undo, reported through `onChange`. From outside, make the store with `createBuilderStore()`,
pass it as `store`, and call `store.getState().replaceSchema(schema)`.

```tsx
import { useBuilderStore } from '@kraftwizard/forms-builder';
import type { FormSchema } from '@kraftwizard/forms-core';

function Suggestion({ schema }: { schema: FormSchema }) {
  const replaceSchema = useBuilderStore((state) => state.replaceSchema);
  return <button type="button" onClick={() => replaceSchema(schema)}>Use this form</button>;
}
```

## Translating a form

The inspector's **Translate** tab writes a field's text in other languages,
in the shape `@kraftwizard/forms-core` reads: the field's `translations`, by
locale tag. Pick a language from those registered (`registerLocale`) and
those the form already has text in, or add one by its tag. The tab lists the
field's label, placeholder, help text, tooltip and any other text setting
its type declares, its option labels (by option value) and its rules' own
messages (by rule type, or a custom rule's `validator`), each with the text
as written as its hint. What isn't translated yet is marked, and counted for
the field and for the whole form. With no field selected, the form's title
and description go under `settings.translations` the same way.

Each edit is one step to undo. A cleared value removes its key, an entry
left empty is removed, and a language with no text in it writes nothing.
The canvas and Preview show a language once the form's own locale
(`settings.locale`, the toolbar's form-language picker) is set to it. The
tab loads the first time it opens.

```json
{
  "id": "size",
  "type": "select",
  "props": { "label": "Size", "options": [{ "value": 1, "label": "Small" }] },
  "validation": [{ "type": "required", "message": "Choose a size" }],
  "translations": {
    "es": { "label": "Talla", "options": { "1": "Pequeña" }, "messages": { "required": "Elija una talla" } }
  }
}
```

## Templates, code and theming

**Templates** (Forms tab) — five starter schemas, each demonstrating one
capability beyond "here are some fields": validation and row layout, conditional
logic, a multi-step wizard, containers and repeaters, dependent selects. Loading
one asks first when there is work on the canvas, and is undoable.

**Generated code** (`</>` in the toolbar) — a React component in TS or JS, and a
**Zod schema** that parses exactly what the form posts, keyed by field `name`.
The install command lists only the packages the schema actually needs. The
schema stays embedded as data rather than expanded into JSX, so generated code
can be pasted back into the designer and edited visually — the round trip stays
closed, which is the trap most builders fall into.

**The form as JSON** (Edit JSON in the toolbar) — the schema as text, with
line numbers. As you type, the editor says where the text stops being JSON,
or lists what `validateSchema` finds, by path, its formulas included. **Apply** puts the form on the
canvas as one step to undo, and is off while the JSON is invalid or the
schema has errors; warnings, such as an unregistered field type, don't stop
it. It loads the first time it opens.

**Theme editor** (Settings tab) — `--kwf-*` token editing with live preview and
four presets, written into `schema.settings.theme` so the theme travels with the
form. Exports as a plain CSS block you can lift into a stylesheet.

**Your own templates** go in the same tab, above the starters, under "Your
templates". Pass a list, or a function that fetches one the first time the
tab opens; when it fails, the tab says so and offers Try again.
`builtInTemplates={false}` leaves only yours. A template's `name` and
`description` are shown as you give them, in your users' language, and
loading one replaces the form as one step the user can undo.

```tsx
import { FormBuilder, type HostTemplate } from '@kraftwizard/forms-builder';

const fetchTemplates = async (): Promise<HostTemplate[]> => (await fetch('/api/form-templates')).json();

export function Designer() {
  return <FormBuilder templates={fetchTemplates} builtInTemplates={false} />;
}
```

The template gallery, the Code panel and the theme editor load the first time
they are opened, as chunks of their own, so a page that embeds the designer
doesn't download them up front.

## Theming the designer's own chrome

The designer draws itself from `--kwfb-*` custom properties, and these are
part of its public API: set them to fit it to your product. Set them on a
class you pass as `className`, and on `.kwf-builder-layer` so the dialogs,
the Code panel and the Preview follow, in a stylesheet loaded after the
designer's:

```css
.kwf-builder,
.kwf-builder-layer {
  --kwfb-accent: #0f766e;
  --kwfb-accent-solid: #0f766e;
  --kwfb-radius-md: 4px;
  --kwfb-font-family: 'Inter';
}

/* A value for the light theme only. */
[data-kwfb-theme='light'] {
  --kwfb-bg-canvas: #f8fafc;
}
```

The dark theme's values are on `:root`; `<FormBuilder theme={'light'}>` sets the light ones
on the designer's element and its layer, so an override on `:root` alone
reaches the dark theme only. Keep text at 4.5:1 on the surfaces it sits on,
and `--kwfb-border-control` at 3:1, as the shipped values are. The focus
rings (`--kwfb-focus-ring`, `--kwfb-focus-halo`) are built from
`--kwfb-accent`, and `--kwfb-bg-primary`, `--kwfb-bg-secondary` and
`--kwfb-bg-surface` are older names kept for a while; neither is listed, as
neither is meant to be set.

| Token | Dark | Light | Used for |
|---|---|---|---|
| `--kwfb-font-family` | unset | unset | Your font, put first in `--kwfb-font-sans` |
| `--kwfb-bg-canvas` | `#0d0c11` | `#f6f5f2` | Behind the canvas, and the designer as a whole |
| `--kwfb-bg-panel` | `#15141b` | `#ffffff` | Panels, inputs and dialogs |
| `--kwfb-bg-raised` | `#1a1921` | `#fbfaf8` | Raised surfaces: dialog footers, template cards, theme presets |
| `--kwfb-bg-sunken` | `#111016` | `#f0eee9` | Wells: the header's tabs, segmented controls, the JSON editor's line numbers |
| `--kwfb-bg-hover` | `#1f1e27` | `#f3f1ec` | Rows and buttons under the pointer |
| `--kwfb-overlay` | `rgba(5, 4, 8, 0.64)` | `rgba(23, 21, 31, 0.4)` | Behind a dialog |
| `--kwfb-overlay-strong` | `rgba(5, 4, 8, 0.82)` | `rgba(23, 21, 31, 0.62)` | Behind the Preview |
| `--kwfb-text-primary` | `#f3f2f7` | `#17151f` | Text |
| `--kwfb-text-secondary` | `#bab7c7` | `#4a4757` | Secondary text and icons |
| `--kwfb-text-muted` | `#918da1` | `#6b6779` | Hints and placeholders; hover edge of inputs |
| `--kwfb-ink` | `#f3f2f7` | `#17151f` | The primary action: Save, a dialog's main button |
| `--kwfb-ink-hover` | `#dcd8ff` | `#2c2745` | The primary action under the pointer |
| `--kwfb-on-ink` | `#15141b` | `#ffffff` | Text on the primary action |
| `--kwfb-accent` | `#8d82ff` | `#5b4cf0` | Selection, links, focus rings |
| `--kwfb-accent-hover` | `#a59cff` | `#4a3ad9` | Accent under the pointer |
| `--kwfb-accent-strong` | `#a59cff` | `#4a3ad9` | A stronger accent, where the accent sits on its soft fill |
| `--kwfb-accent-soft` | `rgba(141, 130, 255, 0.14)` | `#efedfe` | Soft accent fills: the selected field, active tabs |
| `--kwfb-accent-line` | `rgba(141, 130, 255, 0.42)` | `#c9c3fb` | Accent edges: a palette item or drop target under the pointer |
| `--kwfb-accent-solid` | `#6153e6` | `#5b4cf0` | Filled accent buttons |
| `--kwfb-accent-solid-hover` | `#5546d6` | `#4a3ad9` | Filled accent buttons under the pointer |
| `--kwfb-on-accent` | `#ffffff` | `#ffffff` | Text on filled accent buttons |
| `--kwfb-border` | `#282632` | `#e7e4dd` | Dividers and panel edges |
| `--kwfb-border-light` | `#383543` | `#d5d1c7` | Stronger dividers |
| `--kwfb-border-control` | `#706c80` | `#858090` | Edges of inputs, selects and text areas (3:1 or more) |
| `--kwfb-success` | `#3fca8f` | `#13805b` | Success text |
| `--kwfb-success-soft` | `rgba(63, 202, 143, 0.13)` | `#e3f4ec` | Success fills |
| `--kwfb-warning` | `#f2b445` | `#a86200` | Warning text |
| `--kwfb-warning-soft` | `rgba(242, 180, 69, 0.13)` | `#fdf1dc` | Warning fills |
| `--kwfb-error` | `#f27373` | `#cc3434` | Error text |
| `--kwfb-error-soft` | `rgba(242, 115, 115, 0.13)` | `#fde8e8` | Error fills |
| `--kwfb-error-solid` | `#c43434` | `#cc3434` | Filled destructive buttons |
| `--kwfb-info` | `#6aa2ff` | `#2160d8` | Information text |
| `--kwfb-info-soft` | `rgba(106, 162, 255, 0.13)` | `#e4ecfc` | Information fills: the draft offer |
| `--kwfb-radius-xs` | `4px` | same | Corner radii, smallest to largest |
| `--kwfb-radius-sm` | `6px` | same |  |
| `--kwfb-radius-md` | `8px` | same |  |
| `--kwfb-radius-lg` | `12px` | same |  |
| `--kwfb-radius-xl` | `16px` | same |  |
| `--kwfb-shadow-xs` | `0 1px 0 rgba(0, 0, 0, 0.3)` | `0 1px 0 rgba(23, 21, 31, 0.04)` | Shadows, smallest to largest |
| `--kwfb-shadow-sm` | `0 1px 2px rgba(0, 0, 0, 0.5)` | `0 1px 2px rgba(23, 21, 31, 0.06), 0 1px 1px rgba(23, 21, 31, 0.04)` |  |
| `--kwfb-shadow-md` | `0 8px 20px -8px rgba(0, 0, 0, 0.6)` | `0 6px 16px -6px rgba(23, 21, 31, 0.14), 0 2px 4px rgba(23, 21, 31, 0.05)` |  |
| `--kwfb-shadow-lg` | `0 28px 56px -16px rgba(0, 0, 0, 0.75)` | `0 24px 48px -16px rgba(23, 21, 31, 0.24), 0 4px 10px rgba(23, 21, 31, 0.06)` |  |
| `--kwfb-font-sans` | `var(--kwfb-font-family, 'Geist', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif)` | same | The interface font (set `--kwfb-font-family` to put yours first) |
| `--kwfb-font-mono` | `'Geist Mono', ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace` | same | Code and JSON |
| `--kwfb-ease` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | same | The easing of slides and fades |
| `--kwfb-dur-fast` | `120ms` | same | Short transitions |
| `--kwfb-dur-med` | `200ms` | same | Drawer slides |
| `--kwfb-space-1` | `4px` | same | Spacing steps |
| `--kwfb-space-2` | `8px` | same |  |
| `--kwfb-space-3` | `12px` | same |  |
| `--kwfb-space-4` | `16px` | same |  |
| `--kwfb-palette-width` | `264px` | same | The palette, docked |
| `--kwfb-properties-width` | `340px` | same | The inspector, docked |
| `--kwfb-header-height` | `52px` | same | The header |
| `--kwfb-toolbar-height` | `44px` | same | The toolbar |

These are the designer's chrome only. The forms on the canvas and in the
Preview take the renderer's own `--kwf-*` tokens, which the theme editor
sets per form.

## Multi-step forms

The `wizard` type validates the current step before advancing, so a user cannot
reach step 4 and only then learn step 1 was invalid. `Finish` submits. Set
`validateOnStep: false` for a wizard used as progressive disclosure over
optional fields. The step index is UI state and is **not** included in the
submitted payload.

## Keyboard

Shortcuts act on keys pressed inside the designer — not elsewhere on the host
page, not in its dialogs, and not while typing in a text field, where undo is
the field's own. Delete and Backspace also leave buttons and other controls
alone.

A key the designer acts on goes no further, so a designer inside your own
dialog doesn't close it: Escape that deselects a field or closes the
designer's dialog, Code panel or Preview, Delete, undo and the other
shortcuts stop at the designer. A key it leaves alone — Escape with nothing
selected — reaches your page as usual. A handler that listens on the
document in the capture phase (Radix's dialog does) hears every key first;
there, leave keys whose target is inside the designer to it.

Each field on the canvas is one tab stop, named for its field; the rendered
field inside it is inert, so its inputs are not. A selected field's controls —
drag handle, Move up, Move down, Duplicate, Delete — join the tab order after
it.

| | |
|---|---|
| `Tab` | Next field on the canvas, then the selected field's controls |
| `Enter` / `Space` | Select the focused field |
| `Space` on the drag handle → arrows → `Space` | Drag a field without a mouse (`Esc` cancels) |
| `Alt + ↑` / `Alt + ↓` | Move the selected field one place up or down |
| `Cmd/Ctrl + S` | Save, as the Save button does, while typing in the inspector too |
| `Cmd/Ctrl + Z` / `Shift + Cmd/Ctrl + Z` | Undo / redo |
| `Cmd/Ctrl + D` | Duplicate |
| `Cmd/Ctrl + C` / `V` | Copy / paste field; with nothing selected, the copy goes at the end of the form |
| `Delete` / `Backspace` | Delete the focused field, else the selected one; focus moves to the next field |
| `Esc` | Deselect |

In the structure tree, one row is the tab stop: `↑` `↓` `Home` `End` move,
`→` opens a row and then enters it, `←` closes it and then goes to its parent,
`Enter` selects, `F2` renames and `Delete` removes the focused row.

Drags are announced to screen readers by field name — "Email will go after
Phone" — rather than by id, and so are adding, deleting, pasting and
duplicating a field, undo and redo ("Deleted Email."). The store's
`lastChange` says the same.

In the narrow layouts an opened drawer takes focus, Escape closes it, and
focus goes back to whatever opened it. Inputs, selects and text areas have
edges at 3:1 or more against every surface, and under forced colours
(Windows High Contrast) focus is a system-coloured outline, as the usual
focus rings are shadows that forced colours drop.

Palette items can be clicked to append, as well as dragged.

A copied field goes onto the system clipboard as well, so it pastes into
another designer, another tab, or the same form after a reload. Where the
browser keeps the clipboard from the page, the copy made on the page is
pasted instead, in this designer or another one on it. `pasteField(target,
field)` on the store pastes a field you hand it.

## Persistence

Edits autosave to `localStorage`, so a refresh does not destroy the form.
With no `initialSchema` the draft is reopened when the designer mounts. With
one, the designer opens your form and, when the draft holds edits to that
same version of it that were never saved, offers them back: Restore changes
applies them as one step the user can undo, Discard them removes the draft. A
draft of another form, or of a version your server has since replaced, is not
offered. Either way a restored draft reaches `onChange`, and counts as
unsaved. `onSave` is for real persistence; the draft is a safety net, not
storage.

The key defaults to `kraftwizard.forms.builder.draft`. In an app with accounts, give
each user and form its own, and remove it on sign-out — on a shared machine a
single key hands the next user the last one's unsaved form:

```tsx
import { FormBuilder, clearBuilderDraft } from '@kraftwizard/forms-builder';

<FormBuilder storageKey={`drafts:${user.id}:${form.id}`} initialSchema={form.schema} />;

// on sign-out
clearBuilderDraft(`drafts:${user.id}:${form.id}`);
```

`autosave={false}` turns drafts off. Each `<FormBuilder>` has its own state,
so two on one page edit separate forms; `createBuilderStore()` makes a store
you can pass as `store` to reach a designer's state from outside
(`store.getState()`, `store.subscribe()`). Inside a designer — in panels you
lay out yourself under `<BuilderStoreProvider value={store}>` —
`useBuilderStore(selector)` reads that designer's state; it is a hook only,
with no store of its own to call `getState()` on. Two
designers on one page need a `storageKey` each — on one key each overwrites
the other's draft, and the console says so. Their ids are their own, so the
labels of one never name the other's inputs.

Field types are registered once for the whole page, for every designer on it.
To give tenants field types of their own, register them all, named for their
tenant, and offer each designer its tenant's through `paletteFilter`:

```tsx
function TenantDesigner({ tenantId }: { tenantId: string }) {
  return (
    <FormBuilder
      paletteFilter={(type) => !type.type.startsWith('tenant-') || type.type.startsWith(`tenant-${tenantId}-`)}
    />
  );
}
```

## PDF export

jsPDF is ~350 kB and most sessions never export, so it loads on demand. To call
it directly:

```ts
import { downloadFormAsPDF } from '@kraftwizard/forms-builder/pdf-export';

downloadFormAsPDF(schema, { title: 'Application form' });
```

jsPDF's built-in font draws Windows-1252 only. For other scripts pass a
TrueType font covering them, base64-encoded, and `values` to print answers:

```ts
downloadFormAsPDF(schema, {
  font: { family: 'NotoSans', normal: notoSansBase64, bold: notoSansBoldBase64 },
  values: submittedValues,
});
```

A form whose `settings.direction` is `'rtl'` (or an export given
`direction: 'rtl'`) prints mirrored, as it renders: text set from the right
margin, the first field of a row on the right. Hebrew and Arabic come out in
reading order, Arabic with its joined letter forms. jsPDF does not shape
scripts whose letters combine or reorder — Devanagari, Bengali, Thai and the
like — so in those a cluster can print as its separate letters. A long answer
prints in full, across pages if it needs them.

With `values`, the export is the filled report, the record of a submission. Pass
it the values `validateValues` returned, so computed fields and cells are what
the server worked out; the export doesn't compute them again.

- **A table** prints its rows: the values given, else its presets. Its headers
  sit above the columns as `columnGroups` lays them out, each column's unit
  beside its header, numbers to their decimals, and the totals in a footer. A
  long table runs across pages with its headers again on each.
- **A matrix** marks each row's answer in its column, or prints what was typed.
- **A repeater** prints each item with its own answers.
- **A signature** prints its picture. Only a PNG or JPEG data URL is drawn,
  and a URL is never fetched. Without one the box holds the text `approvals`
  gives for the signature's name, such as who approved the record and when,
  and is otherwise empty: the report has no words of its own about signing.
- **A form's `document`** puts its header and its number, revision and issue
  date at the top of every page, and its footer at the bottom.

The paper is always light, dark ink on white, whatever the form's theme or the
designer's colour scheme. A `font` draws every piece of text, the document's
header and footer, table headers, units, cells and approvals included.
☐, ☒ and ✓ are drawn as small shapes in the text's ink, sized to it, wherever
they're printed, so they come out right whatever the font: Helvetica and Noto
Sans have none of them.

## Licensing

```tsx
<FormBuilder licenseKey={process.env.NEXT_PUBLIC_KRAFTWIZARD_LICENSE} />
```

Unlicensed use is fully functional and unlimited in time. A `licenseKey` that
isn't a string — a number from a parsed environment value, say — is treated
as no licence, with the watermark, rather than leaving the check unfinished. Served from a
non-`localhost` origin it shows an "Unlicensed — evaluation only" watermark in
the corner. It will not break your build, block a feature, or degrade at
runtime.

A licensed designer names KraftWizard nowhere: no mark in the header, and no
"KraftWizard" in its prompts or in the reason it gives for refusing an import.

| Tier | Domains |
|---|---|
| StartUp | 1 |
| Business | 3 |
| Enterprise | Unlimited, each listed, including SaaS deployment |

Composing a designer of your own from the exported blocks (`Palette`,
`Canvas`, `PropertiesPanel`, `Toolbar`, `TreeView`, `PreviewPanel`)? Wrap them
in `BuilderLicense`, which checks the key once:

```tsx
<BuilderLicense licenseKey={key}>
  <Palette />
  <Canvas />
  <PropertiesPanel />
</BuilderLicense>
```

A block used outside it checks for itself, so without a key it shows the same
watermark.

`localhost`, `*.localhost` and loopback addresses (`127.0.0.1`, `[::1]`)
never need a key, so evaluation and local development are frictionless; a
`.local` name is another machine on the network and needs one, as does
`0.0.0.0`.

A key lists its domains, each exactly: there is no wildcard. A licence for
`acme.com` covers `acme.com`, and covers `app.acme.com` only when it was issued
with subdomains. Preview deployments are covered when the key lists their
project: `acme.vercel.app` covers `acme-git-main-team.vercel.app`,
`acme.netlify.app` covers `deploy-preview-42--acme.netlify.app`, and
`acme.pages.dev` covers `abc123.acme.pages.dev`. Previews don't count against
the domain allowance.

Keys are ECDSA P-256 signatures over a JSON payload, verified locally against a
public key embedded in the bundle — no network call, no telemetry, works
air-gapped. Pages served over plain HTTP, where browsers withhold WebCrypto,
verify in plain JavaScript instead. A lapsed update window does **not** disable software already in
production; the licence is perpetual for versions released inside it. Each
build carries its release date. A version released after a key's
`updatesUntil` stays licensed, with no watermark and no KraftWizard branding:
the check says so in the console, and `verifyLicense` returns
`{ state: 'licensed', payload, warning: 'updates_lapsed' }`. Renewing covers it.

Being a client-side check, this cannot stop a determined attacker — nothing
that runs on the user's machine can. It is an honest-customer speed bump and a
compliance record, which is what the [licence](./LICENSE.md) rests on.

To check a key in server code — a route handler or a Server Action, where the
designer's `"use client"` entry cannot be called — import it from
`@kraftwizard/forms-builder/server`:

```ts
import { verifyLicense } from '@kraftwizard/forms-builder/server';

const status = await verifyLicense(key, 'acme.com', 'forms');
```

The third argument is the product checking, `forms` here. Without a key,
only `localhost`, `*.localhost` and loopback addresses run without the
watermark; `.local` names and `0.0.0.0` don't. A key covers its domains, their
subdomains when it says so, and the preview projects it lists. A key can also
allow tenants' custom domains (an Enterprise key), pages opened from a file,
and Electron apps; pass `{ hostname, protocol, electron }` in place of the
hostname to check those. A licensed status may carry `warning:
'updates_lapsed'`, for a version released after the key's updates ended.

## License

Commercial — see [LICENSE.md](./LICENSE.md).

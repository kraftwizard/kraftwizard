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

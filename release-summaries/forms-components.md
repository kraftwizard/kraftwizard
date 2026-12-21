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

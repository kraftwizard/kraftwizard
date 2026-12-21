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

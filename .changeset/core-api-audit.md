---
'@kraftwizard/forms-core': minor
---

The public API is smaller: removed the computed-field registry (`registerComputedField`, `unregisterComputedField`, `getComputedFieldConfig` — nothing read it), the deprecated `registerComponent` (use `registerFieldType`), the `fieldTypeRegistry` alias and `getComponent` / `hasComponent` (use `componentRegistry`), and renderer plumbing that was never meant for applications: the raw `KraftFormContext` and `RenderModeContext` (use the hooks), `FieldRenderer`, the action executors and built-in action table, `computeFieldValue`, the legacy condition helpers (use `evaluateFieldConditions` / `resolveFieldState`), `findFieldById`, `findFieldPath`, `mapRemoteOptions`, `GRID_COLUMNS`, `getFieldWidth`, `getFieldSpacingStyle`, `compareLocalDates`, `resolveDateBound` and `formatDateForDisplay`. Each package now has an `api-report.md` that CI checks.

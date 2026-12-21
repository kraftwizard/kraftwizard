---
'@kraftwizard/forms-builder': patch
---

The inspector starts afresh for each field: its tabs are keyed by the selected field, so the options editor no longer opens in the previous field's URL mode with its "Valid response", and a half-typed JSON value cannot be saved into the next field. The JSON property editor is controlled (it follows undo and selection changes, and marks text that does not parse instead of silently dropping it), and the options editor's Manual / From URL toggle reports which is on (`aria-pressed`).

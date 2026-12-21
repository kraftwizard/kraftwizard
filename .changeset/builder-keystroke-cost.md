---
'@kraftwizard/forms-builder': patch
---

A keystroke in the designer re-renders the field it edits, not the whole form. The canvas subscribed to the whole schema and gave every card a callback made from it, each card found its own place with a search of the tree (quadratic in the form's size), and the canvas's form provider migrated, fingerprinted and rebuilt its store on every edit, so every field on the canvas re-rendered: 339 ms per keystroke at 50 fields, and 200 fields never finished. Each card now reads its own selection and place, places are worked out once per change, the provider is rebuilt only when what its store compiles changes (names, types, rules, defaults, the tree's shape, settings), and tree rows are memoised. At 300 fields a keystroke takes a few tens of milliseconds and renders one field.

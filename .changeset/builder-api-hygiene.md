---
'@kraftwizard/forms-builder': minor
---

The published API is what the package means to keep. **Breaking:** `useBuilderStore` is a hook only: it also carried `getState`, `setState` and `subscribe` of a store no `<FormBuilder>` uses — each makes its own — so `useBuilderStore.getState()` read and changed nothing on screen; make a store with `createBuilderStore()`, pass it as `store`, and call its methods instead. **Breaking:** `BuilderState` no longer lists the store's internals — the undo `history` and `historyIndex`, the `clipboard` and `cancelDraftSave` (`canUndo`, `canRedo` and the rest stay) — and the legacy index-based `moveField` is gone (use `moveFieldTo` or `placeField`). **Removed:** the `cn` class-name helper from the main entry. **New type exports**, for types the exports already named: `ToolbarProps`, `ToolbarLayout`, `UseBuilderStore`, `VerifyLicenseOptions` and `LicenseProduct` (the last also from `./server`).

---
'@kraftwizard/forms-builder': minor
---

Give each designer its own state, and its draft its own key.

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

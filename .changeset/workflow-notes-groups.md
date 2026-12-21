---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': minor
---

Sticky notes and groups on the canvas. A definition's new `layout` holds plain-text notes with a place, size and colour, and groups — a labelled frame around the steps they list, which follows them as they move. The runtime ignores `layout`, so it needs no `requires` feature; `validate()` only warns about notes and groups it can't draw (`layout.invalid`). The editor adds a note from More, edits and recolours it in place, groups selected steps from the inspector, renames and ungroups a frame, and drops deleted steps from their group. Hosts can turn it off with `features.notes`.

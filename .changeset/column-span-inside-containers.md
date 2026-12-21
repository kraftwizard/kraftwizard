---
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-core': patch
---

Honour `columnSpan` inside containers.

Row grouping was applied only to top-level fields. A container's children were
mapped straight to the renderer with no grouping, so a 7/5 pair inside a Panel,
Card or Wizard step stacked full-width — the property was editable in the
designer and silently ignored at render time.

Containers now share the top level's row layout. Containers that read their
children positionally (`wizard` picks the active `wizardStep`, `tabs` the active
tab) or impose their own flow (`container`, `columnGroup`, `repeater`, `slot`)
opt out through the new `ownsChildLayout` descriptor flag and still receive
their children as direct element children.

Custom container types that lay out their own children should set
`ownsChildLayout: true` when registering.

---
'@kraftwizard/workflow-builder': minor
---

Right-to-left layout. With `locale="ar"` or `"he"`, or the new `dir` prop, the editor, run list, run inspector and ops screens mirror: panels, toolbars, menus, tabs, directional icons, arrow keys and text. The canvas keeps its geometry so a saved layout looks the same in every language; its controls and the text in steps mirror. Every root now sets `dir` and `lang`, so an English editor on a right-to-left page stays left to right.

---
'@kraftwizard/workflow-builder': patch
---

The toolbar's More and test-run menus showed one row in a real browser: their height was capped by the toolbar. The panel rail's tab list held a button that isn't a tab; the shortcuts button now sits beside it. Keyboard and screen-reader fixes, against WCAG 2.2 AA: every control shows a focus ring; steps and connections can be selected, moved and removed from the keyboard, with translated names and descriptions; Enter and Delete on a toolbar button no longer act on the selected steps; Save and Publish keep their names when narrow; the toast region is always present. New: a draft accessibility self-assessment (docs/accessibility.md), not a conformance claim.

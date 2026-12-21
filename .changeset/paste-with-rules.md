---
'@kraftwizard/forms-builder': patch
---

Paste (Cmd/Ctrl+V) places the copy where a palette click would — inside a container you selected, otherwise after the selection at its depth — and under the same structural rules, so a pasted Tab, Column or Wizard Step lands in (or is wrapped in) its container instead of becoming an orphan at the root that renders nothing. `pasteField` also accepts an insert target.

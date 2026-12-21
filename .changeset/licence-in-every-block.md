---
'@kraftwizard/forms-builder': patch
---

Carry the licence check into every exported building block.

The licence check and its watermark lived only in `<FormBuilder>`, while the
palette, canvas, inspector, toolbar, tree and preview were public exports. A
host composing its own designer from them — the documented route to a custom
layout — ran unlicensed and unmarked on any domain.

Each exported block now carries the check. Inside `<FormBuilder>` or the new
`<BuilderLicense licenseKey={…}>` it uses that licence, which is verified once
and shows a single watermark; used on its own, it checks for itself, so without
a key it shows the "Unlicensed — evaluation only" watermark on any origin that
is not local, in the corner of the page. `PreviewPanelProps` is now exported.

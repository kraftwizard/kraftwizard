---
'@kraftwizard/forms-components': patch
---

An HTML block no longer starts with an "HTML" label: the default is gone, the designer shows the label setting for the type, and a label renders as a caption rather than an orphan `<label>`. The block honours `field.style`, and static text with `html: true` uses the shipped `.kwf-html-content` rules instead of an absent `prose` class.

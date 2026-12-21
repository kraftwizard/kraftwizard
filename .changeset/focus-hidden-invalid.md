---
'@kraftwizard/forms-core': patch
---

After a failed submit, focus reaches an invalid field inside a collapsed panel on a busy page. The panel keeps its fields in the page while closed, and a hidden field takes no focus: found before the panel opened, it was taken for done, and focus went nowhere. The form now waits until focus actually lands, and stops waiting as soon as the respondent moves focus themselves, so it never takes focus back from them.

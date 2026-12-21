---
'@kraftwizard/forms-builder': patch
---

Cmd/Ctrl+V pastes with no field selected, where a palette click would put a field. The shortcut gave up before paste whenever nothing was selected, so copying a field, clicking the empty canvas and pasting did nothing. With nothing copied, the key is left to the page.

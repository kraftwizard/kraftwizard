---
'@kraftwizard/forms-builder': minor
---

New `onChangeDebounce` prop: milliseconds to wait after the user's last change before calling `onChange`, once, with the form as it is then, rather than once per keystroke. `0`, the default, keeps a call after each change. A call still waiting is made at once when the designer unmounts or the page is hidden.

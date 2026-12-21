---
'@kraftwizard/forms-components': patch
---

Make the Tooltip field reachable by keyboard, screen reader and touch.

Its trigger was a `<span>` holding only a hidden icon: not focusable, with no
name, and the tooltip it used ignores touch, so its content could only be read
by hovering with a mouse. The trigger is now a button named by the field's
label ("More information" without one). Keyboard focus or a tap opens the
content, a second tap or Escape closes it, and while open it describes the
button.

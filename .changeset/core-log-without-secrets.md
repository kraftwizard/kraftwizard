---
'@kraftwizard/forms-core': patch
---

The `log` action prints no sensitive value. It printed the field's value and every value in the form, so a password reached the console, and the error trackers and session replays that record it, with each keystroke. It now prints the values an unfinished response keeps (`getPartialValues()`), and a sensitive field's own value, or one inside a sensitive container or section, as `[sensitive]`. An action context built without the renderer prints no values, and a sensitive field's own as `[sensitive]`. `ActionContext` gains `redacted()`, which the renderer supplies.

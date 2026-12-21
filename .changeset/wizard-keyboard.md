---
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-core': patch
---

The wizard's step list works by keyboard and screen reader: the arrow keys move focus with the selected step (in reading order, so reversed right to left), Home and End go to the first and last reachable step, Next and Previous take focus to the new step's panel, which is named after the step, a blocked Next focuses the field that blocks it, and a completed step is said to be completed rather than shown only by a tick.

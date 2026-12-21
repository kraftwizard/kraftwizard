---
'@kraftwizard/forms-components': patch
---

The date picker's days and month arrows set their own transparent background. Without Preflight they kept the browser's button face, a grey that put today's date below AA contrast (1.7:1 in dark mode, 3.1:1 in light on Safari) on the dates where it sat on it.

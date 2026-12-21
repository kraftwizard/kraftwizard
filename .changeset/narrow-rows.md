---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Fields side by side stack where their row is narrow. Their 12-column spans held at any width, so three fields in a row on a phone were a third of it each, their placeholders cut short. Each row now measures itself, and below 30rem (480px) every field in it takes the full width: on a phone, in a sidebar, or in a half-width panel on a wide page. A container's row layout does the same. Core still writes each span inline, through `--kwf-cell-span` and `--kwf-cell-flex`, so a form with no stylesheet lays out as before. The date range picker's shortcuts are a short list beside the calendar again, not buttons as tall as the month, and a row of buttons above it on a phone.

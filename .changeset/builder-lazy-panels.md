---
'@kraftwizard/forms-builder': patch
---

The template gallery, the Code panel and the theme editor load the first time they are opened, as chunks of their own. They were in the designer's entry, which every page that embeds it downloads; the entry is 1 kB smaller (54.1 kB gzipped).

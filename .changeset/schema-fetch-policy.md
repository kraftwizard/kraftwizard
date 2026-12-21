---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Remote options (`optionsUrl`) and embedded forms (`formUrl`) are fetched only from the page's own origin or a host the form allows in `allowedApiHosts` (the list `callApi` uses); they were fetched from any host as soon as the form rendered. A refused URL says so in place of the field. `KraftFormProvider` takes a `fetcher` (to send headers or credentials to an authenticated endpoint) and a `fetchCacheTtl` (five minutes by default; responses were cached for the life of the page).

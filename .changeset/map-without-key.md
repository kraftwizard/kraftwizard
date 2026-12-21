---
'@kraftwizard/forms-components': patch
---

Keep the map field working without an API key, and on bundlers with no `process`.

The field read `process.env.REACT_APP_GOOGLE_MAPS_API_KEY` while rendering.
Vite and most modern bundlers define no `process` in the browser, so with no
`apiKey` prop — as in the README — that threw and the form unmounted; and the
Maps script was requested with an empty key. The environment variable is now
read only where a bundler defines it, and without a key the field says one is
needed, keeps its coordinate inputs, and requests no script.

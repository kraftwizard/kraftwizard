---
'@kraftwizard/forms-core': minor
---

The types describe what the runtime does. Removed: the `layout`, `labelPosition`, `labelWidth` and `debug` settings, `handlers.onAction` and `FormAction`, none of which anything read; the duplicate `KraftFormProviderProps` in the types module. `ValidatorFunction` is now what `registerValidator` takes — `(value, rule, values)` — and `ValidationType` lists `phone`, `minDate` and `maxDate`.

---
'@kraftwizard/forms-core': patch
---

Share core's state between copies of the package on one page.

The field registry, the custom validators, the actions, the expression
evaluator, the locale registry and the React contexts were each a module-level
singleton. A second copy of `@kraftwizard/forms-core` — 0.2 at the top of an app beside
a components package that brought 0.1, or a CommonJS copy beside the ESM one —
had its own of each: `registerAllComponents()` filled one registry while
`<KraftForm>` read the other, so every field rendered "Unknown field type", and
a component's `useKraftFormContext()` threw "must be used within a
KraftFormProvider".

Each now lives on `globalThis` under a `Symbol.for` key, created by the first
copy to load and used by the rest, and a console warning names the versions
when copies of different versions meet.

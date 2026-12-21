---
'@kraftwizard/forms-core': patch
---

A field type registered after a form is on screen is picked up: the form rebuilds its store (keeping what was typed), where it used to keep treating the type as an unknown input — submitting a wizard's step as a value, leaving an email field unchecked — until the schema's version changed. In development, a field whose type is not registered is reported once in the console. The README shows registering from client code, since a Server Component cannot.

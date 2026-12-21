---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-builder': patch
---

Descriptors and export formatters: `builtInDescriptors` is a frozen copy, not the array that gets registered; the map descriptor gets designer properties, shared-setting support and a formatter like every other type; `formatValue` takes the form's locale as a third argument, so exports say "Oui"/"Sí" rather than "Yes" and write numbers and dates in the form's locale (the PDF export passes `settings.locale`); and select, radio, autocomplete, checkbox-group, multi-select and matrix answers print by their labels instead of their raw values.

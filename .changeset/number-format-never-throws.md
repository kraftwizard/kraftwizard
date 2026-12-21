---
'@kraftwizard/forms-components': patch
---

Stop the formatted-number field crashing on an incomplete currency code.

`Intl.NumberFormat` throws for a currency code that is not three letters and
for fraction digits out of range, and the field's fallback retried with the
same options, so it threw again during render. The designer's "Currency code"
box commits every keystroke: typing "INR" rendered "I" first and the whole
builder unmounted, and a saved "$" took the published form down with it.

The field's settings are now checked before a formatter is built. A currency
that is not a three-letter code shows the number as a plain decimal until the
code is complete, an unknown "shown as" falls back to the symbol, and decimal
places are clamped to what `Intl` accepts. The designer's currency box says it
expects three letters.

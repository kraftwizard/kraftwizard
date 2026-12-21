---
'@kraftwizard/forms-components': patch
---

Props the types declared now do what they say, and the designer can set them: a textarea's `resize`, the tags field's `delimiters` and `allowDuplicates`, a slider's `unit` (shown, and read with the value), a QR code's `downloadable`, and `decimalPlaces` on a currency (it was ignored; a currency still uses its own digits when it is not set).

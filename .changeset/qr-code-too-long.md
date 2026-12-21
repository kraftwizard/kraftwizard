---
'@kraftwizard/forms-components': patch
---

Explain a QR code value that is too long instead of failing.

The QR encoder throws on a value past the code's capacity while rendering, and
the input had no limit: pasting a vCard or a long URL took the whole form down,
losing everything typed — and behind an error boundary still replaced the field,
input and all, leaving no way to shorten the value. The field now measures the
value in bytes against the capacity of its error-correction level and, past it,
says so where the code would be ("Too long for a QR code: 2,400 of 2,331
bytes"), keeping the input to edit.

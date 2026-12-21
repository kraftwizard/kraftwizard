---
'@kraftwizard/forms-builder': patch
---

Verify a licence key on pages served over plain HTTP.

Browsers expose WebCrypto (`crypto.subtle`) only to secure contexts, and the
licence check returned "unlicensed — serve over HTTPS" without it. A builder
running on an intranet host or a staging box without TLS showed the evaluation
watermark to a customer holding a valid key.

Where WebCrypto is missing, the same ECDSA P-256 / SHA-256 signature is now
verified in plain JavaScript. It accepts exactly what WebCrypto accepts: the
test suite checks it against Node's SHA-256 and against signatures WebCrypto
made, including edited payloads, other keys and malformed signatures.

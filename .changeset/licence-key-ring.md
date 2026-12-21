---
'@kraftwizard/forms-builder': patch
---

Let licence signing keys rotate, and single licences be revoked.

The verifier knew exactly one public key and licence keys did not say which key
signed them. A leaked signing key could only be replaced by shipping a new
public key, which invalidated every customer's licence at once; and a refunded
or charged-back licence could never be revoked, even in a later release.

Licences now record the id of the key that signed them (`kid`, with a payload
version `v`), and the builder trusts a ring of public keys: keep the previous
key after rotating and the licences it signed stay valid, remove it to revoke
them all. A list of revoked licences ships with each release. Licences issued
before key ids existed are checked against every trusted key, so they keep
working. `scripts/sign-license.mjs` writes `kid` and `v` and gains a `revoke`
command, and `pack:check` checks every key in the ring, including that each id
matches its key.

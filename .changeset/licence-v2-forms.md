---
'@kraftwizard/forms-builder': minor
---

Licence keys are format 2 (`v: 2`), and the check reads no other format: no customer key of an earlier one was issued.

- **No wildcard.** A key lists each domain, and a domain covers exactly itself. Its subdomains are covered only when the key says `subdomains: true`. A `*` or `*.` domain covers nothing.
- **Previews are listed in the key** (`previews`), each a project's host on Vercel, Netlify or Cloudflare Pages: `acme.vercel.app` covers `acme-git-main-team.vercel.app`, `acme.netlify.app` covers `deploy-preview-42--acme.netlify.app`, and `acme.pages.dev` covers `abc123.acme.pages.dev`. They don't count against the tier's domains, though a key lists no more of them than it has domains, and never more than 5. A preview is no longer matched by the licensed domain's name.
- **After `updatesUntil`,** a version released later stays licensed, with no watermark and no KraftWizard branding: `verifyLicense` returns `{ state: 'licensed', payload, warning: 'updates_lapsed' }` and prints a console warning to renew. It used to show the watermark. `LicenseStatus`'s licensed arm gains `warning`, and `LicensePayload` gains `subdomains` and `previews`, with `v: 2`.
- Every key names the signing key that issued it (`kid`).

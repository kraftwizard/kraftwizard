# KraftWizard Workflow Builder — Commercial License

Copyright (c) 2026 AKSHITH JOBIRIN S. All rights reserved.

`@kraftwizard/workflow-builder` is **commercial software**. It is not
MIT-licensed, and it is not covered by the MIT licence that applies to
`@kraftwizard/workflow-core` and the KraftWizard Forms open-source packages (`@kraftwizard/forms-core` and the rest).

The package is published publicly on npm so it can be evaluated before purchase.
Publishing it publicly is not a grant of licence.

## Evaluation

You may install, run and evaluate this package without a licence key, without a
time limit, for the purposes of development, testing and evaluation.

Unlicensed use is fully functional. Away from the hosts below it displays a
persistent "Unlicensed · evaluation" badge. The software will not refuse to
run, break your build, or degrade at runtime.

These hosts never require a key: `localhost`, any name ending in `.localhost`,
an address in `127.0.0.0/8` and `[::1]`. Every other host needs one, including
`.local` names and `0.0.0.0`.

## What a licence grants

A valid KraftWizard Workflow (or Suite) licence key grants a perpetual,
non-exclusive, non-transferable right to use the software in production on the
hosts the key covers, and removes the badge there. Supply it as
`<WorkflowBuilder licenseKey="…" />`. A key for KraftWizard Forms alone does
not unlock this package.

| Tier | Domains | Notes |
|---|---|---|
| Internal | Up to 3 | For tools your own organisation uses |
| SaaS | Up to 3 | Includes deployment inside one SaaS product for your customers |
| OEM | Unlimited, each listed | Includes redistribution inside a product you ship to others to host |

A Suite licence unlocks this package and the KraftWizard Forms builder, with
the domains of its Forms tier: 1 for StartUp, 3 for Business, unlimited (each
listed) for Enterprise. Every Workflow and Suite licence is sold through
KraftWizard's sales team; there is no self-serve purchase.

### The hosts a key covers

- **Domains.** A key lists each of its domains, and covers each exactly. There
  is no wildcard: a key cannot cover every domain, or every subdomain by
  pattern.
- **Subdomains.** A key covers the subdomains of its domains, at any depth
  (`app.acme.com` and `eu.app.acme.com` for `acme.com`), only when it was
  issued with subdomains. Otherwise it covers the listed domains alone.
  Subdomains are available on every tier at no extra charge: ask for them when
  the key is issued.
- **Preview deployments.** A key may list preview projects on Vercel
  (`acme.vercel.app`), Netlify (`acme.netlify.app`) and Cloudflare Pages
  (`acme.pages.dev`), up to as many as it has domains and at most 5. Each
  covers that project's host and the platform's hosts for each deploy:
  `acme-<anything>.vercel.app`, `<anything>--acme.netlify.app` and
  `<anything>.acme.pages.dev`. Previews don't count against the domains. No
  other preview host is covered unless the key lists it as a domain.
- **Any host.** A Workflow SaaS or OEM key, or a Suite Enterprise key, may be
  issued to run on any host, for a product whose customers bring their own
  domains. A Workflow key does so in this package only; it never unlocks the
  KraftWizard Forms builder.
- **Files and desktop apps.** A key may be issued to cover pages opened from a
  file (`file://`) and Electron apps.
- **Changing domains.** Ask KraftWizard to change a key's domains. Each change
  issues a new key and revokes the old one.

### Updates

Each licence includes 12 months of updates from the day the key is issued.
Versions released within that window may be used in perpetuity. A version
released after it is not covered until you renew. The software does not stop
or show the badge on such a version: it notes in the browser console that the
licence's updates have ended. A renewal covers a further 12 months.

### Refunds

Licence fees are not refundable. The software is fully usable without a key,
with the badge, so that you can evaluate it before you buy. A refund given at
our discretion, or a payment reversed or disputed, ends the licence, and the
key is revoked: releases from then on treat it as unlicensed.

## What a licence does not grant

You may not:

- Sublicense, resell, rent or redistribute this package, in source or compiled
  form, as a standalone product or as the primary value of a product;
- Remove, obscure or circumvent the licence check or the evaluation badge;
- Remove or hide the React Flow attribution on the canvas;
- Use one licence key across more domains than the tier permits, or share a key
  outside your organisation;
- Publish a fork of this package to a public registry.

You **may** bundle the compiled output into your own application and distribute
that application, including to your own customers, within the domain allowance
of your tier.

## Third-party software

The canvas is built on [React Flow](https://reactflow.dev) (`@xyflow/react`),
MIT-licensed, copyright (c) 2019-2025 webkid GmbH.

## No warranty

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHOR BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Contact

Licensing questions and purchases: <https://account.kraftwizard.com/contact?product=workflow>

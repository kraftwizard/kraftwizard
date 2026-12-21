# Security policy

This policy covers the KraftWizard forms packages: `@kraftwizard/forms-core`, `@kraftwizard/forms-components`, `@kraftwizard/forms-builder`, `@kraftwizard/forms-themes`, `@kraftwizard/expressions` and `@kraftwizard/sanitize-dompurify`. What each supports is in [SUPPORT.md](SUPPORT.md).

## Reporting a vulnerability

Email **security@kraftwizard.com** with what you found, the version, and how to reproduce it. Don't open a public issue.

Please give us a reasonable time to fix the problem before you publish it. We won't take legal action against research done in good faith that respects users' data and stops at what is needed to show the problem.

## What happens next

| When | What we do |
|---|---|
| Within 24 hours of your report | We confirm we have it, and who is handling it. |
| Within 72 hours | We tell you whether we can reproduce it, how severe we think it is, and what happens next. |
| Critical or actively exploited | A fix or a published workaround as fast as we can, aiming for 7 days. |
| High | A fix in the next patch release, aiming for 30 days. |
| Medium and low | A fix in a scheduled release. |

We credit reporters in the release notes unless they ask us not to, and we publish a security advisory for every fixed vulnerability once the public repository exists.

## The EU Cyber Resilience Act

Reporting obligations under the Cyber Resilience Act apply to products sold in the EU from 11 September 2026. Whether KraftWizard counts as a manufacturer of these packages is waiting for a lawyer's view; until we have it, we follow the Act's timelines anyway (Article 14):

- **Actively exploited vulnerability:** an early warning to the CSIRT designated as coordinator and to ENISA, through the single reporting platform, **within 24 hours** of becoming aware of it; a vulnerability notification **within 72 hours**; and a final report no later than **14 days** after a fix or mitigation is available.
- **Severe incident affecting the packages' security:** an early warning **within 24 hours**, an incident notification **within 72 hours**, and a final report **within one month**.
- **Users:** we tell affected users, and licensees directly, about the vulnerability or incident and what to do, as soon as there is something they can do.

## Supported versions

During the 0.x preview, only the latest release receives security fixes. From 1.0, the latest minor of the current major and the last minor of the previous major do, for 12 months after the next major ships.

## Verifying what you install

- Each release carries its software bill of materials at `dist/sbom.cdx.json` (CycloneDX 1.5, production dependencies).
- npm provenance attestations will be published once the source repository is public; until then they can't be, and `npm audit signatures` shows none for these packages.
- The packages collect no usage data and never contact KraftWizard: no telemetry, no licence server, no update check. The designer's licence key is checked in the browser, offline. A form makes network requests only where its schema configures them — API actions and data sources, to the URLs you give — and the Google Maps field loads Google's script only if you register it.

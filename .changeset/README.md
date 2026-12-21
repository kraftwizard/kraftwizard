# Changesets

Run `npx changeset` for any change that affects a published package. It asks
which packages changed, at what semver level, and writes a markdown file here.
The release workflow reads those files to version, changelog and publish.

## Conventions for 0.x

While the version is `0.x`, semver's major slot is unused, so:

- **minor** (`0.1.0` → `0.2.0`) — a breaking change.
- **patch** (`0.1.0` → `0.1.1`) — a feature or a fix.

Never pick "major"; it would jump to `1.0.0`.

## Linked packages

`core`, `components`, `builder` and `themes` are **linked** — they always share
a version number. `components` peer-depends on a `core` of the same minor, and
holding them in lockstep means a user cannot end up with a mismatched pair that
typechecks but breaks at runtime.

`expressions` and `sanitize-dompurify` version independently. They are optional
adapters with narrow, stable surfaces, and there is no reason a DOMPurify bump
should force a new `core`.

`@kraftwizard/forms-demo` is ignored — it is the marketing site, not a package.

## Not every change needs one

Docs, tests, CI and internal refactors that leave the public API untouched can
skip it. When in doubt, write one: an extra changelog line costs nothing, a
silently unreleased fix costs a bug report.

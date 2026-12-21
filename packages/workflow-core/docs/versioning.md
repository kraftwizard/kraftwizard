# Versioning and deprecation

How `@kraftwizard/workflow-core` and `@kraftwizard/workflow-builder` are
versioned, how long old workflows keep working, and how changes are announced
.

## Two things have versions

- **The packages** follow [semver](https://semver.org): `major.minor.patch`.
- **The definition format** has `schemaVersion`, an integer in every
  definition, and each step has a `typeVersion`. They change only when the
  saved JSON changes shape, and every change ships a migration
  ([migrations](migrations.md)). A package release often changes neither.

## Now: 0.x preview

Both packages are at 0.1. Until 1.0:

- A **minor** release (0.1 → 0.2) may break the API or the format. Every
  breaking change is listed in the changelog, with what to do.
- A **patch** release (0.1.0 → 0.1.1) fixes bugs and adds things without
  breaking anything.
- A format change still ships a migration: workflows saved on 0.1 load on 0.2.

Pin the minor while on 0.x: `"@kraftwizard/workflow-core": "~0.1.0"`, or
`^0.1.0`, which npm treats the same way for 0.x.

## From 1.0

- **Breaking API changes only in a major release**, each with a migration
  guide ([the template](migrations.md#migration-guides)).
- **Minor** releases add features; **patch** releases fix bugs.
- **Format migrations are kept for every format version since 1, and for
  format 0.** A definition saved by any earlier release loads in any later
  one; `migrate()` never drops a migration.
- **Deprecation before removal.** Something to be removed is deprecated in a
  minor release first, at least one minor before the major that removes it:
  marked `@deprecated` in the types, listed in the changelog, and warned about
  once on the console when it's used, saying what to use instead.

There's no deprecation helper or warning in the code yet; nothing is
deprecated.

## Released together

`@kraftwizard/workflow-core` and `@kraftwizard/workflow-builder` are linked
in the changesets configuration (`.changeset/config.json`): a release of one
bumps both to the same version. The editor depends on the runtime package
(for the format, `validate()`, the step manifests and dry runs), so use the
same version of each.

The editor states the range of `@kraftwizard/workflow-core` it supports in its
`package.json`, as a peer dependency (`^0.1.0` today): your app
installs `@kraftwizard/workflow-core` itself, and the editor and your server
share that one copy. npm warns, or with strict peers refuses, when the version
is outside the range.

Both packages migrate everything they load, and `migrate()` refuses a
definition with a `schemaVersion` newer than it knows — `FormatVersionError`,
code `format.version`, "upgrade @kraftwizard/workflow-core" — so the runtime
won't run it wrongly. Upgrade the runtime before or with the editor: an editor
that saves a newer format than your workers know produces workflows they
refuse.

## The format freeze

The format is frozen at Phase C, before the licence goes on sale.
After the freeze a release may only add to the format, or change it with a
migration. Until then the spec is a draft and may change, with migrations.

## Open question

The spec is called **"v0"** ([spec/README.md](../spec/README.md)) while
definitions carry **`schemaVersion: 1`**, and the spec says freezing it makes
it "spec v1" without changing `schemaVersion`. Whether the spec's name and
`schemaVersion` should match is a founder decision that hasn't been made; this
page doesn't decide it.

## Where changes are listed

- `CHANGELOG.md` in each package, generated from changesets at release.
- [Migration guides](migrations.md#migration-guides), one per format migration
  or breaking change.

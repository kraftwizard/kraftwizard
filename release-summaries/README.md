# Release summaries

Each package's summary for its next minor or major release: a short, readable
introduction that `npm run version` puts first under the release's
heading in the package's `CHANGELOG.md`, above the changesets' list, and then
deletes. `npm run release:check` fails while a package planning a minor or
major release has none. The file is the package's name without its scope:
`forms-core.md` for `@kraftwizard/forms-core`.

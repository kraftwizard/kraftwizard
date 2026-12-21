/**
 * How a release's changesets are written into its changelog (`.changeset/config.json`).
 *
 * Changesets' own writer starts every entry with the commit it came in, and
 * adds an "Updated dependencies" line for every changeset that touched a
 * dependency: 105 of them in one package's notes for a single release, all
 * naming the same handful of commits. Here an entry is its changeset's text,
 * and a release's updated dependencies are one line.
 */
async function getReleaseLine(changeset) {
  const [first, ...rest] = changeset.summary.split('\n').map((line) => line.trimEnd());
  return [`- ${first}`, ...rest.map((line) => (line ? `  ${line}` : ''))].join('\n');
}

async function getDependencyReleaseLine(_changesets, dependenciesUpdated) {
  if (!dependenciesUpdated.length) return '';
  return `- Updated dependencies: ${dependenciesUpdated.map((d) => `\`${d.name}@${d.newVersion}\``).join(', ')}`;
}

module.exports = { default: { getReleaseLine, getDependencyReleaseLine }, getReleaseLine, getDependencyReleaseLine };

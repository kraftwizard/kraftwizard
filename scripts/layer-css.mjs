#!/usr/bin/env node
/**
 * A built stylesheet again, inside the `kwf` cascade layer, for hosts that
 * use layers (Tailwind v4 puts its preflight in `base` and its utilities in
 * `utilities`). Usage:
 *
 *   node ../../scripts/layer-css.mjs dist/styles.css dist/styles.layer.css
 *
 * The plain stylesheet stays as it is: rules in a layer lose to every rule
 * outside one, so a host with a global `button {}` or a reset would restyle
 * the form. The layered one opens by placing `kwf` after `base` and before
 * `components` and `utilities`, so a host's utilities on a field win and
 * Tailwind's preflight doesn't. That order holds when this file is the first
 * to name the layers: imported before the host's own CSS, or with the host
 * declaring the same order first.
 *
 * Wrapped after Tailwind has built the file, not with `@layer` in the
 * source, where Tailwind would drop any rule whose classes it doesn't find
 * in its content globs.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const LAYER_ORDER = '@layer theme, base, kwf, components, utilities;';

/** `css` inside `@layer kwf`, after the order statement. */
export function layered(css) {
  // Neither may sit inside a layer block; a built file of ours has neither.
  if (/@charset|@import/.test(css)) throw new Error('layer-css: the stylesheet has @charset or @import, which must stay outside a layer');
  return `${LAYER_ORDER}\n@layer kwf{${css.trim()}}\n`;
}

// Run as a script, not when a test imports `layered`.
const [from, to] = process.argv.slice(2);
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && from && to) {
  writeFileSync(to, layered(readFileSync(from, 'utf8')));
  console.log(`layer-css: ${to}`);
}

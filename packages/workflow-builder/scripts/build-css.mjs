#!/usr/bin/env node
/**
 * Builds dist/styles.css: the tokens (already scoped), then React Flow's base
 * styles, the forms components' field styles, the shared primitives, the builder's own styles and its React Flow overrides, every selector
 * prefixed with `.kw-root` so nothing applies outside the components (EMB-15),
 * and every keyframe name with `kwwb-` (G-23).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prefixKeyframes, scopeCss } from './scope-css.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const pkg = join(here, '..');
const require = createRequire(import.meta.url);
const read = (p) => readFileSync(p, 'utf8');

const reactFlow = read(require.resolve('@xyflow/react/dist/base.css'));
const css = prefixKeyframes(
  [
    '/* @kraftwizard/workflow-builder — styles. React Flow base styles: MIT, © webkid GmbH. */',
    read(join(pkg, 'src/styles/tokens.css')),
    scopeCss(reactFlow, '.kw-root'),
    // The forms renderer's field styles: step settings are drawn by it (LIB-05).
    scopeCss(read(require.resolve('@kraftwizard/forms-components/styles.css')), '.kw-root'),
    scopeCss(read(join(pkg, 'src/styles/primitives.css')), '.kw-root'),
    scopeCss(read(join(pkg, 'src/styles/builder.css')), '.kw-root'),
    scopeCss(read(join(pkg, 'src/styles/flow.css')), '.kw-root'),
  ].join('\n'),
  // Every keyframe name gets ours, so the host's can't clash (G-23).
  'kwwb-'
);

mkdirSync(join(pkg, 'dist'), { recursive: true });
writeFileSync(join(pkg, 'dist/styles.css'), css);
console.log(`dist/styles.css ${(css.length / 1024).toFixed(1)} kB`);

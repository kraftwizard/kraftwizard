#!/usr/bin/env node
/**
 * Every workspace resolves the React major CI asked for.
 *
 * `npm install --no-save react@19` at the root used to leave React 18 nested
 * in each workspace whose devDependencies said `^18.2.0`, so the "React 19"
 * job built against 18 and nothing ever ran on 19. Usage:
 *
 *   node scripts/check-react.mjs 19
 */

import { createRequire } from 'node:module';
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const want = process.argv[2];
if (!/^\d+$/.test(want ?? '')) {
  console.error('Usage: node scripts/check-react.mjs <major>');
  process.exit(2);
}

const workspaces = readdirSync(join(root, 'packages'))
  .map((name) => join('packages', name))
  .filter((dir) => existsSync(join(root, dir, 'package.json')));

const wrong = [];
for (const dir of ['.', ...workspaces]) {
  const require = createRequire(join(root, dir, 'package.json'));
  for (const name of ['react', 'react-dom']) {
    let version;
    try {
      version = require(`${name}/package.json`).version;
    } catch {
      continue;
    }
    if (version.split('.')[0] !== want) wrong.push(`${dir}: ${name}@${version}`);
  }
}

if (wrong.length) {
  console.error(`Expected React ${want} in every workspace, found:\n  ${wrong.join('\n  ')}`);
  process.exit(1);
}
console.log(`React ${want} in every workspace.`);

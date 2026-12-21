import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { functionNames } from './functions';
import { builtInPipes } from './pipeline';

// The README is where most people learn the vocabulary, and it once listed
// functions that never existed (`if`, `number`, `date`, `formatDate`) while
// missing real ones (`ifElse`, `toNumber`, `formatCurrency`).
describe('README', () => {
  it('documents exactly the built-in functions', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const section =
      readme.split('<!-- functions:start -->')[1]?.split('<!-- functions:end -->')[0] ?? '';
    expect(section, 'README needs its functions:start / functions:end markers').not.toBe('');

    const documented = new Set([...section.matchAll(/`(\w+)\(/g)].map((match) => match[1]));
    expect([...documented].sort()).toEqual([...functionNames].sort());
  });

  it('documents exactly the pipes', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const section = readme.split('<!-- pipes:start -->')[1]?.split('<!-- pipes:end -->')[0] ?? '';
    expect(section, 'README needs its pipes:start / pipes:end markers').not.toBe('');
    const documented = new Set([...section.matchAll(/`\\\| (\w+)/g)].map((match) => match[1]));
    expect([...documented].sort()).toEqual(Object.keys(builtInPipes).sort());
  });
});

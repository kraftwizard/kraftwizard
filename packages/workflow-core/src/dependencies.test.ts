/**
 * Dependency hygiene (TRU-12): what ships with workflow-core and
 * workflow-builder is permissively licensed, so CI fails on a copyleft
 * licence in a shipped bundle. Advisories need the registry: the nightly
 * pipeline runs `npm run deps:check -- --audit`.
 */
import { describe, expect, it } from 'vitest';
import { licenceProblems, permissive, shipped } from '../scripts/dependency-check.mjs';

describe('dependency hygiene (TRU-12)', () => {
  it('ships only permissively licensed packages', () => {
    const list = shipped();
    expect(list.map((d) => d.name)).toEqual(expect.arrayContaining(['@kraftwizard/expressions', '@xyflow/react', 'react']));
    expect(licenceProblems(list).map((d) => `${d.name}@${d.version}: ${d.licence} (${d.via})`)).toEqual([]);
  });

  it('tells copyleft and unknown licences from permissive ones', () => {
    for (const ok of ['MIT', 'Apache-2.0', '(MIT OR GPL-3.0)', 'ISC AND BSD-3-Clause', 'Apache-2.0 WITH LLVM-exception', 'BSD-2-Clause']) expect(permissive(ok), ok).toBe(true);
    for (const bad of ['GPL-3.0', 'AGPL-3.0-only', 'LGPL-2.1+', 'MPL-2.0', 'MIT AND GPL-2.0', '(GPL-2.0 OR AGPL-3.0)', 'SSPL-1.0', 'BUSL-1.1', 'SEE LICENSE IN LICENSE', 'UNLICENSED', '']) expect(permissive(bad), bad).toBe(false);
    expect(licenceProblems([{ name: 'leftpad-gpl', version: '1.0.0', licence: 'GPL-3.0', via: 'workflow-core' }])).toHaveLength(1);
  });
});

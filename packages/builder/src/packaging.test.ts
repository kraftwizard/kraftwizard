import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { componentRegistry } from '@kraftwizard/forms-core';
import { createField } from './store/structure';

/**
 * Packaging and API hygiene (BLD-38): four Radix packages were dependencies
 * no file imported, and `createField` used `structuredClone`, which throws on
 * a function in a type's default props.
 */

const root = join(__dirname, '..');
const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });

describe('the builder package', () => {
  it('depends only on what its source imports', () => {
    const { dependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
    const code = sources(join(root, 'src')).map((file) => readFileSync(file, 'utf8')).join('\n');
    const unused = Object.keys(dependencies).filter((name) => !code.includes(`'${name}`));
    expect(unused).toEqual([]);
  });

  it('copies default props holding a function', () => {
    const format = () => 'x';
    componentRegistry.register({
      type: 'bld38Probe',
      component: (() => null) as never,
      label: 'Probe',
      category: 'field',
      defaultProps: { label: 'Probe', options: [{ value: 'a', label: 'A' }], format },
    });
    const field = createField('bld38Probe', undefined, () => 'id-1');
    expect(field.props?.format).toBe(format);
    expect(field.props?.options).not.toBe(componentRegistry.get('bld38Probe')?.defaultProps?.options);
    componentRegistry.unregister('bld38Probe');
  });
});

describe('the server entry (REL-13)', () => {
  it('has no "use client" and checks a key in plain Node', async () => {
    const built = readFileSync(join(root, 'dist', 'server.js'), 'utf8');
    expect(built).not.toMatch(/^["']use client["']/);
    const { verifyLicense } = (await import(join(root, 'dist', 'server.js'))) as typeof import('./server');
    expect((await verifyLicense(undefined, 'localhost', 'forms')).state).toBe('licensed');
  });
});

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The repository's release configuration (REL-08 onward). It ships nowhere,
 * so it is checked from here, beside the docs-accuracy test.
 */

const SDK = join(__dirname, '..', '..', '..', '..');
const read = (path: string) => readFileSync(join(SDK, path), 'utf8');
const published = readdirSync(join(SDK, 'packages'))
  .filter((dir) => existsSync(join(SDK, 'packages', dir, 'package.json')))
  .map((dir) => JSON.parse(read(`packages/${dir}/package.json`)) as { name: string; private?: boolean })
  .filter((pkg) => !pkg.private)
  .map((pkg) => pkg.name)
  .sort();

describe('versioning (REL-08)', () => {
  it('groups every published package, so the family versions together', () => {
    // expressions and sanitize-dompurify stayed at 0.1.0 while the rest moved on.
    const config = JSON.parse(read('.changeset/config.json')) as { linked?: string[][]; fixed?: string[][] };
    expect([...(config.fixed ?? []), ...(config.linked ?? [])].flat().sort()).toEqual(published);
  });

  it('releases the forms packages as one version, so their forms-core peer ranges always match (ARCH-04)', () => {
    const config = JSON.parse(read('.changeset/config.json')) as { fixed?: string[][] };
    const forms = (config.fixed ?? []).find((g) => g.includes('@kraftwizard/forms-core'));
    expect(forms?.slice().sort()).toEqual(['@kraftwizard/expressions', '@kraftwizard/forms-builder', '@kraftwizard/forms-components', '@kraftwizard/forms-core', '@kraftwizard/forms-themes', '@kraftwizard/sanitize-dompurify']);
    for (const dir of ['components', 'builder', 'workflow-builder']) {
      const pkg = JSON.parse(read(`packages/${dir}/package.json`)) as { dependencies?: Record<string, string>; peerDependencies?: Record<string, string> };
      expect(pkg.peerDependencies?.['@kraftwizard/forms-core'], dir).toBeDefined();
      expect(pkg.dependencies?.['@kraftwizard/forms-core'], dir).toBeUndefined();
    }
  });
});

describe('supported Node versions (REL-11)', () => {
  const ci = read('.github/workflows/ci.yml');

  it('are tested on the current LTS lines, not an end-of-life one', () => {
    expect(ci).toMatch(/node: \[22, 24\]/);
    expect(`${ci}\n${read('.github/workflows/release.yml')}`).not.toMatch(/node-version: (18|20)\b/);
  });

  it('are declared by every published package', () => {
    for (const dir of readdirSync(join(SDK, 'packages')).filter((d) => existsSync(join(SDK, 'packages', d, 'package.json')))) {
      const pkg = JSON.parse(read(`packages/${dir}/package.json`)) as { private?: boolean; engines?: { node?: string } };
      if (!pkg.private) expect(pkg.engines?.node, dir).toBe('>=22');
    }
  });
});

describe('CI and dependency hygiene (REL-14)', () => {
  it('lets every main run finish', () => {
    // `cancel-in-progress: true` cancelled main's runs when commits landed close together.
    expect(read('.github/workflows/ci.yml')).toContain("cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}");
  });

  it('holds back type majors with the React majors they belong to', () => {
    const dependabot = read('.github/dependabot.yml');
    for (const name of ["'@types/react'", "'@types/react-dom'"]) expect(dependabot).toContain(`dependency-name: ${name}`);
  });
});

describe('repository leftovers (REL-15)', () => {
  it('has no pnpm workspace file in an npm-only repository', () => {
    expect(existsSync(join(SDK, 'pnpm-workspace.yaml'))).toBe(false);
  });

  it('maps every package in the shared tsconfig, and every mapping exists', () => {
    const paths = (JSON.parse(read('tsconfig.json')) as { compilerOptions: { paths: Record<string, string[]> } }).compilerOptions.paths;
    expect(Object.keys(paths).filter((key) => !key.endsWith('/*')).sort()).toEqual(published);
    const demo = read('packages/demo/tsconfig.json');
    const targets = [...demo.matchAll(/"(\.\.\/[^"*]+)"/g)].map((m) => m[1]);
    for (const target of targets) expect(existsSync(join(SDK, 'packages', 'demo', target)), target).toBe(true);
  });

  it('starts the demo from the root, and versions through the root script', () => {
    const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;
    expect(scripts.dev).toBe('npm run dev -w @kraftwizard/forms-demo');
    expect(read('.github/workflows/release.yml')).toContain('version: npm run version');
  });
});

describe('pending release notes (REL-16)', () => {
  const pending = readdirSync(join(SDK, '.changeset')).filter((f) => f.endsWith('.md') && f !== 'README.md');
  const text = (file: string) => read(`.changeset/${file}`);

  it('do not say callApi is missing from the built-in actions', () => {
    for (const file of pending) expect(text(file), file).not.toMatch(/callApi`?, which is not one of the engine's built-in/);
  });

  it('keep component and designer notes out of the themes changelog', () => {
    for (const file of pending.filter((f) => text(f).split('---')[1]?.includes("'@kraftwizard/forms-themes'"))) {
      expect(text(file), file).not.toMatch(/\*\*Alignment and layout\.\*\*|\*\*Icons\.\*\*|The designer's muted text/);
    }
  });
});

describe('a server entry without "use client" (REL-13)', () => {
  it('core’s runs anywhere: no directive, no React, the schema tools', async () => {
    const built = read('packages/core/dist/server.js');
    expect(built).not.toMatch(/^["']use client["']/);
    expect(built).not.toMatch(/from ["']react["']/);
    const server = (await import(join(SDK, 'packages/core/dist/server.js'))) as Record<string, unknown>;
    for (const name of ['validateSchema', 'migrateSchema', 'safeUrl', 'getFieldKey']) expect(typeof server[name], name).toBe('function');
    expect(Object.keys((JSON.parse(read('packages/core/package.json')) as { exports: object }).exports)).toContain('./server');
  });
});

describe('the entry points the gates check', () => {
  /** A script's `PACKAGES` table: directory to the entry points it checks. */
  const tableOf = (script: string): Record<string, string[]> => {
    const body = /const PACKAGES = \{([\s\S]*?)\};/.exec(read(script))![1];
    return Object.fromEntries(
      [...body.matchAll(/'?([\w-]+)'?: \[([^\]]*)\]/g)].map(([, dir, list]) => [dir, [...list.matchAll(/'([^']+)'/g)].map((m) => m[1])])
    );
  };

  it.each(['scripts/attw.mjs', 'scripts/api-report.mjs'])('%s checks every entry point with types', (script) => {
    const table = tableOf(script);
    for (const dir of Object.keys(table)) {
      const exportsMap = (JSON.parse(read(`packages/${dir}/package.json`)) as { exports: Record<string, { import?: { types?: string } }> }).exports;
      const typed = Object.entries(exportsMap).filter(([, target]) => typeof target === 'object' && target.import?.types).map(([key]) => key);
      expect(table[dir].sort(), `${script} ${dir}`).toEqual(typed.sort());
    }
  });
});

describe('documentation and governance (DOC-11)', () => {
  it('states browser support, server rendering, CSP and versioning in the README', () => {
    const readme = read('README.md');
    for (const heading of ['## Browser support', '## Server rendering and CSP', '## Versioning']) expect(readme).toContain(heading);
  });

  it('has issue and pull request templates', () => {
    for (const file of ['.github/ISSUE_TEMPLATE/bug_report.md', '.github/ISSUE_TEMPLATE/feature_request.md', '.github/PULL_REQUEST_TEMPLATE.md']) {
      expect(existsSync(join(SDK, file)), file).toBe(true);
    }
  });

  it('no longer tells Next.js users to load the designer with ssr: false', () => {
    expect(read('packages/demo/src/app/docs/sections.tsx')).not.toMatch(/\{ ssr: false \}\s*\);/);
  });
});

describe('bundle budgets (QA-04)', () => {
  it('cover every published entry point', () => {
    const budgets = [...read('scripts/size-check.mjs').matchAll(/^ {2}'([\w-]+\/[./\w-]*)': /gm)].map((m) => m[1]).sort();
    const entries = readdirSync(join(SDK, 'packages'))
      .filter((dir) => existsSync(join(SDK, 'packages', dir, 'package.json')))
      .flatMap((dir) => {
        const pkg = JSON.parse(read(`packages/${dir}/package.json`)) as { private?: boolean; exports?: Record<string, { import?: { default?: string } }> };
        if (pkg.private) return [];
        return Object.entries(pkg.exports ?? {})
          .filter(([, target]) => typeof target === 'object' && target.import?.default?.endsWith('.js'))
          .map(([key]) => `${dir}/${key}`);
      })
      .sort();
    expect(budgets).toEqual(entries);
  });
});

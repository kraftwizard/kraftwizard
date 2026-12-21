import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
// @ts-expect-error -- a build script, plain JS without types
import { prefixKeyframes, scopeCss } from '../../scripts/scope-css.mjs';
import { createRequire } from 'node:module';

const scope = (css: string) => scopeCss(css, '.kw-root') as string;
const prefixed = (css: string) => prefixKeyframes(css, 'kwwb-') as string;

describe('stylesheet scoping (EMB-15)', () => {
  it('prefixes every selector in a list, and inside @media', () => {
    expect(scope('.a, .b > c { x: 1 }')).toBe('.kw-root .a, .kw-root .b > c { x: 1 }');
    expect(scope('@media (max-width: 600px) { .a { x: 1 } }')).toBe('@media (max-width: 600px) { .kw-root .a { x: 1 } }');
  });

  it('maps :root, html and body to the editor root, and leaves keyframes alone', () => {
    expect(scope(':root { --a: 1 } body { y: 2 }')).toBe('.kw-root { --a: 1 } .kw-root { y: 2 }');
    expect(scope('@keyframes spin { from { a: 1 } to { a: 2 } }')).toBe('@keyframes spin { from { a: 1 } to { a: 2 } }');
  });

  it('keeps comments, and selectors already scoped', () => {
    expect(scope('/* x { } */ .kw-root .a { b: 1 }')).toBe('/* x { } */ .kw-root .a { b: 1 }');
  });

  it('leaves no unscoped rule in the shipped sources', () => {
    const dir = import.meta.dirname;
    for (const f of ['primitives.css', 'builder.css', 'flow.css']) {
      const out = scope(readFileSync(resolve(dir, f), 'utf8'));
      const selectors = out
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, '')
        .match(/(^|})\s*([^{}@]+)\{/g) ?? [];
      for (const s of selectors) {
        const sel = s.replace(/^}\s*/, '').replace(/\{$/, '').trim();
        if (/^(from|to|\d+%)/.test(sel)) continue;
        for (const part of sel.split(',')) expect(part.trim().startsWith('.kw-root'), `${f}: ${part}`).toBe(true);
      }
    }
  });

  it('prefixes every keyframe name, and the animations that use them, so the host’s own can’t clash (G-23)', () => {
    expect(prefixed('@keyframes spin { to { a: 1 } } .a { animation: spin 1s linear infinite; } .b { animation-name: spin, kwwb-flow; }')).toBe(
      '@keyframes kwwb-spin { to { a: 1 } } .a { animation: kwwb-spin 1s linear infinite; } .b { animation-name: kwwb-spin, kwwb-flow; }'
    );
    // Our own and React Flow's: a host that loads React Flow, or the forms components, defines the same names.
    const dir = import.meta.dirname;
    const reactFlow = readFileSync(createRequire(import.meta.url).resolve('@xyflow/react/dist/base.css'), 'utf8');
    const out = prefixed([reactFlow, ...['primitives.css', 'builder.css', 'flow.css'].map((f) => readFileSync(resolve(dir, f), 'utf8'))].join('\n'));
    const names = [...out.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(5);
    for (const n of names) expect(n.startsWith('kwwb-'), n).toBe(true);
    for (const m of out.matchAll(/animation(?:-name)?:\s*([\w-]+)/g)) if (m[1] !== 'none') expect(names, m[1]).toContain(m[1]);
  });

  it('keeps toasts inside the editor, not fixed to the page (G-23)', () => {
    const rule = /\.kw-toasts\s*\{[^}]*\}/.exec(readFileSync(resolve(import.meta.dirname, 'primitives.css'), 'utf8'))![0];
    expect(rule).toMatch(/position:\s*absolute/);
    expect(rule).not.toMatch(/100vw/);
  });
});

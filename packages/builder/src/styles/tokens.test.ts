import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The `--kwfb-*` tokens a host may set are public API (F-W3), listed in the
 * README with their values. The list is checked against what builder.css
 * declares, so a token added, renamed or changed there is a reviewed change
 * to the table too.
 */

const css = readFileSync(join(__dirname, 'builder.css'), 'utf8');
const readme = readFileSync(join(__dirname, '..', '..', 'README.md'), 'utf8');

/** The tokens a block declares, with their values. */
function declared(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf('}', start));
  return new Map([...block.matchAll(/(--kwfb-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

/** The README's token table: token, dark value, light value. */
function documented(): Map<string, [string, string]> {
  const start = readme.indexOf("## Theming the designer's own chrome");
  const section = readme.slice(start, readme.indexOf('\n## ', start + 1));
  const unescape = (cell: string) => cell.trim().replace(/^`|`$/g, '').replace(/\\\|/g, '|');
  return new Map(
    [...section.matchAll(/^\| `(--kwfb-[\w-]+)` \| (.*?) \| (.*?) \| .* \|$/gm)].map((m) => [m[1], [unescape(m[2]), unescape(m[3])]])
  );
}

describe('the README’s --kwfb-* token table', () => {
  it('lists every token the designer declares, and no other, with its values in both themes', () => {
    const dark = declared(':root');
    const light = declared('[data-kwfb-theme="light"]');
    const table = documented();
    expect([...table.keys()].sort()).toEqual([...dark.keys(), '--kwfb-font-family'].sort());
    for (const [token, value] of dark) {
      const [darkCell, lightCell] = table.get(token)!;
      expect(darkCell, token).toBe(value);
      expect(lightCell, token).toBe(light.get(token) ?? 'same');
    }
  });

  it('every token the light theme sets is one the dark theme declares', () => {
    const dark = declared(':root');
    expect([...declared('[data-kwfb-theme="light"]').keys()].filter((token) => !dark.has(token))).toEqual([]);
  });
});

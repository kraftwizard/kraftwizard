/** The code fields' tokenizer (G-38): JavaScript, JSON and `{{ }}` templates, never losing a character. */
import { describe, expect, it } from 'vitest';
import { tokenize, type Segment } from './highlight';

const kinds = (s: string) => tokenize(s).filter(([k]) => k);
const joined = (segs: Segment[]) => segs.map(([, t]) => t).join('');

describe('code highlighting (G-38)', () => {
  it('marks JSON keys, strings, numbers and literals', () => {
    expect(kinds('{ "amount": 12.5, "ok": true, "note": null, "tag": "vip" }')).toEqual([
      ['k', '"amount"'],
      ['n', '12.5'],
      ['k', '"ok"'],
      ['b', 'true'],
      ['k', '"note"'],
      ['b', 'null'],
      ['k', '"tag"'],
      ['s', '"vip"'],
    ]);
  });

  it('marks templates on their own and inside strings', () => {
    expect(kinds('{ "amount": "{{form.amount | number}}", "id": {{run.id}} }')).toEqual([
      ['k', '"amount"'],
      ['s', '"'],
      ['t', '{{form.amount | number}}'],
      ['s', '"'],
      ['k', '"id"'],
      ['t', '{{run.id}}'],
    ]);
  });

  it('marks JavaScript keywords, comments, strings and object keys, but not a ternary', () => {
    const src = "// the total\nconst total = input.amount * 1.2; /* tax */\nreturn ok ? { total: total, label: 'x' } : null;";
    expect(kinds(src)).toEqual([
      ['c', '// the total'],
      ['kw', 'const'],
      ['n', '1.2'],
      ['c', '/* tax */'],
      ['kw', 'return'],
      ['k', 'total'],
      ['k', 'label'],
      ['s', "'x'"],
      ['b', 'null'],
    ]);
    // `ok ?` … `:` — the name before the ternary's colon is no key.
    expect(kinds('a ? b : c').some(([k]) => k === 'k')).toBe(false);
    expect(kinds('switch (x) { case y: break; }').filter(([k]) => k === 'k')).toEqual([]);
  });

  it('gives back exactly the text it was given, finished or not', () => {
    for (const s of ['', 'plain words', '{ "a": "unclosed', 'x = `multi\nline ${y}`', '{{ not closed', '/* open comment', 'a\n\n', '"esc\\"aped" 1e-3 -4', '\t{ "k" : 1 }']) {
      expect(joined(tokenize(s))).toBe(s);
    }
  });

  it('keeps names with digits whole, and a minus with its number', () => {
    expect(kinds('x1 + -2')).toEqual([['n', '-2']]);
  });
});

/**
 * A small tokenizer for `code` settings: JavaScript, and the JSON
 * with `{{ }}` templates that a step's input takes. It marks what the colours
 * need — keys, strings, numbers, literals, keywords, comments and templates —
 * and nothing else: it never parses, so unfinished code still colours as far
 * as it goes. Loaded with the code field's highlighter, never up front.
 */

/** A run of text and its kind: `k` key, `s` string, `n` number, `b` literal, `kw` keyword, `c` comment, `t` a `{{ }}` template, `''` plain. */
export type Segment = [kind: '' | 'k' | 's' | 'n' | 'b' | 'kw' | 'c' | 't', text: string];

const KEYWORDS = new Set(
  'await async break case catch class const continue default delete do else export extends finally for function if import in instanceof let new of return switch this throw try typeof var void while yield'.split(' ')
);
const LITERALS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity']);

// Tried in order at each position. Strings stop at the end of their line when unclosed, as an editor's would.
const TOKEN = /(\{\{[\s\S]*?(?:\}\}|$))|(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\])*`?)|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([A-Za-z_$][\w$]*)/g;
const TEMPLATE = /\{\{[\s\S]*?(?:\}\}|$)/g;

/** `text` as coloured segments; joined back together they give `text` exactly. */
export function tokenize(text: string): Segment[] {
  const out: Segment[] = [];
  const plain = (s: string) => {
    if (!s) return;
    const last = out[out.length - 1];
    if (last && last[0] === '') last[1] += s;
    else out.push(['', s]);
  };
  let at = 0;
  let m: RegExpExecArray | null;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(text))) {
    if (!m[0]) {
      TOKEN.lastIndex++;
      continue;
    }
    plain(text.slice(at, m.index));
    at = m.index + m[0].length;
    const after = text.slice(at).match(/^\s*:/);
    if (m[1]) out.push(['t', m[1]]);
    else if (m[2]) out.push(['c', m[2]]);
    else if (m[3]) withTemplates(out, after && m[3][0] !== '`' ? 'k' : 's', m[3]);
    else if (m[4]) out.push(['n', m[4]]);
    else if (LITERALS.has(m[5])) out.push(['b', m[5]]);
    else if (KEYWORDS.has(m[5])) out.push(['kw', m[5]]);
    // A name before a colon is an object key, unless the colon is a ternary's or a case's.
    else if (after && !/[?]\s*$|\bcase\s+$/.test(text.slice(0, m.index))) out.push(['k', m[5]]);
    else plain(m[5]);
  }
  plain(text.slice(at));
  return out;
}

/** A string, with any `{{ }}` inside it marked as a template: `"{{form.amount}}"` maps a value in. */
function withTemplates(out: Segment[], kind: 'k' | 's', s: string) {
  let at = 0;
  for (const m of s.matchAll(TEMPLATE)) {
    if (m.index! > at) out.push([kind, s.slice(at, m.index)]);
    out.push(['t', m[0]]);
    at = m.index! + m[0].length;
  }
  if (at < s.length) out.push([kind, s.slice(at)]);
}

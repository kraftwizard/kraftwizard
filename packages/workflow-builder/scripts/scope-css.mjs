/**
 * Prefixes every selector in a stylesheet with a root selector, so the
 * editor's CSS never applies outside its own root (EMB-15). Rules inside
 * @media and @supports are prefixed too; @keyframes and @font-face are kept.
 */
export function scopeCss(css, root) {
  let out = '';
  let i = 0;
  const stack = []; // 'rule' | 'keep' | 'group'
  let buf = '';
  while (i < css.length) {
    const ch = css[i];
    if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i + 2);
      out += buf + css.slice(i, end + 2);
      buf = '';
      i = end + 2;
      continue;
    }
    if (ch === '{') {
      const head = buf.trim();
      const inKeep = stack.includes('keep');
      if (inKeep || stack[stack.length - 1] === 'rule') {
        out += buf + '{';
        stack.push(inKeep ? 'keep' : 'rule');
      } else if (head.startsWith('@')) {
        const keep = /^@(keyframes|-webkit-keyframes|font-face|property|counter-style|page)/.test(head);
        out += buf + '{';
        stack.push(keep ? 'keep' : 'group');
      } else {
        const lead = buf.match(/^\s*/)[0];
        out +=
          lead +
          head
            .split(',')
            .map((s) => prefix(s.trim(), root))
            .join(', ') +
          ' {';
        stack.push('rule');
      }
      buf = '';
      i++;
      continue;
    }
    if (ch === '}') {
      out += buf + '}';
      buf = '';
      stack.pop();
      i++;
      continue;
    }
    buf += ch;
    i++;
  }
  return out + buf;
}

function prefix(selector, root) {
  if (!selector) return selector;
  if (selector.startsWith(root)) return selector;
  // `:root`, `html` and `body` mean the editor's root.
  const replaced = selector.replace(/^(:root|html|body)\b/, root);
  if (replaced !== selector) return replaced;
  return `${root} ${selector}`;
}

/**
 * Prefixes every @keyframes name, and the `animation` and `animation-name`
 * values that use it, so a host's own keyframes, or React Flow's and the
 * forms components' loaded by the host, can't replace ours (G-23).
 * Keyframes are global even when every selector is scoped.
 */
export function prefixKeyframes(css, prefix) {
  const names = new Set([...css.matchAll(/@(?:-webkit-)?keyframes\s+([\w-]+)/g)].map((m) => m[1]).filter((n) => !n.startsWith(prefix)));
  if (!names.size) return css;
  const rename = (v) => v.replace(/[\w-]+/g, (w) => (names.has(w) ? prefix + w : w));
  return css
    .replace(/(@(?:-webkit-)?keyframes\s+)([\w-]+)/g, (m, at, n) => (names.has(n) ? at + prefix + n : m))
    .replace(/(animation(?:-name)?\s*:)([^;}]*)/g, (_, prop, value) => prop + rename(value));
}

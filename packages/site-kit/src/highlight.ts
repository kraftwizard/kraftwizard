/**
 * The design kit's highlighter: a few token classes (`kw-hl-*`) that the kit
 * stylesheet colours for light and dark. Small on purpose — samples on this
 * site are short TSX, JSON and shell, and need no grammar engine.
 */

const esc = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function highlightJson(src: string): string {
  return esc(src).replace(
    /(&quot;(?:\\.|[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|-?\b\d+(?:\.\d+)?\b/g,
    (match, str: string | undefined, colon: string | undefined, bool: string | undefined) =>
      str
        ? `<span class="${colon ? 'kw-hl-k' : 'kw-hl-s'}">${str}</span>${colon ?? ''}`
        : bool
          ? `<span class="kw-hl-b">${match}</span>`
          : `<span class="kw-hl-n">${match}</span>`
  );
}

export function highlightCode(src: string): string {
  // Tokenise first, so keywords inside strings and comments stay plain.
  const out: string[] = [];
  const re =
    /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)|\b(import|from|export|default|function|return|const|let|var|async|await|new|if|else|for|of|in|class|extends|type|interface|true|false|null|undefined)\b|(<\/?[A-Z][A-Za-z.]*)/gm;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    out.push(esc(src.slice(last, m.index)));
    const [token, comment, str, keyword] = m;
    const cls = comment ? 'kw-hl-c' : str ? 'kw-hl-s' : keyword ? 'kw-hl-kw' : 'kw-hl-t';
    out.push(`<span class="${cls}">${esc(token)}</span>`);
    last = m.index + token.length;
  }
  out.push(esc(src.slice(last)));
  return out.join('');
}

export function highlightShell(src: string): string {
  return esc(src).replace(/^(\$ |# .*$)/gm, '<span class="kw-hl-c">$1</span>');
}

export type CodeLang = 'tsx' | 'ts' | 'json' | 'bash' | 'shell' | 'css' | 'text';

export function highlight(code: string, lang: CodeLang): string {
  if (lang === 'json') return highlightJson(code);
  if (lang === 'bash' || lang === 'shell') return highlightShell(code);
  if (lang === 'css' || lang === 'text') return esc(code);
  return highlightCode(code);
}

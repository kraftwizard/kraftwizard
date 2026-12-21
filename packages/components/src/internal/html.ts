/** Named entities common in form copy; anything else is left as written. */
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»',
  euro: '€', pound: '£', yen: '¥', cent: '¢', deg: '°', middot: '·',
  bull: '•', times: '×', divide: '÷', para: '¶', sect: '§',
};

function decodeEntity(entity: string, body: string): string {
  if (body[0] !== '#') return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
  const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
  const valid = Number.isInteger(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);
  return valid ? String.fromCodePoint(code) : entity;
}

/**
 * The text of an HTML string, with its markup removed and its entities read.
 *
 * The same algorithm on the server and in the browser, so a server-rendered
 * page hydrates without a mismatch. The browser used `DOMParser` and the
 * server a regex; they disagreed about `&amp;` and about the gap between two
 * paragraphs, and React reported every such field. Tags become a space, so
 * `<p>a</p><p>b</p>` reads "a b"; scripts, styles and comments are dropped
 * whole. The result is text, rendered escaped — never markup.
 */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi, decodeEntity)
    .replace(/\s+/g, ' ')
    .trim();
}

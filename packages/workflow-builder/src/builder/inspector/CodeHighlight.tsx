/**
 * Syntax colours for a `code` setting, loaded the first time one
 * shows. The textarea stays the field: it keeps focus, the caret, selection,
 * undo and everything a screen reader reads. A copy of its text, coloured,
 * lies exactly over it and ignores the pointer; the textarea's own text is
 * made transparent only while the copy is there, so if this never loads the
 * field reads as plain text.
 */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { tokenize } from './highlight';

/** The box and type metrics the copy takes from the textarea, so every line wraps in the same place. */
const COPIED = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'tabSize', 'textIndent', 'direction'] as const;

type Field = React.RefObject<HTMLTextAreaElement | HTMLInputElement | null>;

/** Lays `pre` exactly over the field's text, and keeps it there as the field scrolls or resizes. `paint` hides the field's own text. */
function useOverlay(ref: React.RefObject<HTMLPreElement | null>, field: Field, value: string, paint: boolean) {
  useLayoutEffect(() => {
    const el = field.current;
    const pre = ref.current;
    if (!el || !pre) return;
    const fit = () => {
      const cs = getComputedStyle(el);
      for (const k of COPIED) pre.style[k] = cs[k];
      // Over the textarea's padding box: inside its border, and clear of its scroll bar.
      Object.assign(pre.style, { top: `${el.offsetTop + el.clientTop}px`, left: `${el.offsetLeft + el.clientLeft}px`, width: `${el.clientWidth}px`, height: `${el.clientHeight}px` });
      pre.scrollTop = el.scrollTop;
      pre.scrollLeft = el.scrollLeft;
    };
    fit();
    if (paint) el.setAttribute('data-kw-hl', '');
    el.addEventListener('scroll', fit);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(el);
    return () => {
      if (paint) el.removeAttribute('data-kw-hl');
      el.removeEventListener('scroll', fit);
      ro?.disconnect();
    };
  }, [ref, field, value, paint]);
}

export function CodeHighlight({ value, field }: { value: string; field: Field }) {
  const ref = useRef<HTMLPreElement>(null);
  const parts = useMemo(() => tokenize(value), [value]);
  useOverlay(ref, field, value, true);
  return (
    <pre ref={ref} className="kwwb-code-hl" aria-hidden="true">
      {parts.map(([kind, text], i) => (kind ? <span key={i} className={`kw-hl-${kind}`}>{text}</span> : text))}
      {/* A last empty line has height in the textarea, but not in a <pre> without something on it. */}
      {value.endsWith('\n') ? ' ' : null}
    </pre>
  );
}

/**
 * Wavy underlines under a template's mistakes, from where each one
 * starts to the end of its `{{ }}`. Only the underline shows: the copy's text
 * is transparent and the field's own text stays as it is. The message under
 * the field says the same, with the position, for screen readers.
 */
export function IssueMarks({ value, field, at, single }: { value: string; field: Field; at: number[]; single: boolean }) {
  const ref = useRef<HTMLPreElement>(null);
  useOverlay(ref, field, value, false);
  const parts: React.ReactNode[] = [];
  let pos = 0;
  for (const start of [...new Set(at)].sort((a, b) => a - b)) {
    if (start < pos || start >= value.length) continue;
    const close = value.indexOf('}}', start);
    const end = close < 0 ? value.length : close + 2;
    parts.push(value.slice(pos, start), <mark key={start}>{value.slice(start, end)}</mark>);
    pos = end;
  }
  parts.push(value.slice(pos));
  return (
    <pre ref={ref} className={`kwwb-code-hl kwwb-marks${single ? ' is-line' : ''}`} aria-hidden="true">
      {parts}
    </pre>
  );
}

import { useEffect, useState } from 'react';
import type { CodeHighlight, IssueMarks } from './CodeHighlight';

let chunk: Promise<{ CodeHighlight: typeof CodeHighlight; IssueMarks: typeof IssueMarks }> | null = null;

/**
 * The code field's highlighter, loaded the first time a code field
 * shows; null until then. One that fails to load leaves the field plain, and
 * the next code field tries again.
 */
export function useHighlighter(on: boolean): typeof CodeHighlight | null {
  const [C, setC] = useState<typeof CodeHighlight | null>(null);
  useEffect(() => {
    if (on) (chunk ??= import('./CodeHighlight')).then((m) => setC(() => m.CodeHighlight), () => (chunk = null));
  }, [on]);
  return C;
}

/** The underlines under a template's mistakes, from the same chunk, loaded the first time a template has one. */
export function useIssueMarks(on: boolean): typeof IssueMarks | null {
  const [C, setC] = useState<typeof IssueMarks | null>(null);
  useEffect(() => {
    if (on) (chunk ??= import('./CodeHighlight')).then((m) => setC(() => m.IssueMarks), () => (chunk = null));
  }, [on]);
  return C;
}

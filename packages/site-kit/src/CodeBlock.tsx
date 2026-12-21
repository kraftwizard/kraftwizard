'use client';

import { useState } from 'react';
import { Icon } from './Icon';
import { highlight, type CodeLang } from './highlight';

/**
 * A code sample in the design kit's style, with a copy button. Each site's
 * docs samples test type-checks them against the packages, reading
 * `code={`…`}` — so keep `lang` and `label` before `code`.
 */
export function CodeBlock({
  code,
  lang = 'tsx',
  label,
  copy = true,
}: {
  code: string;
  lang?: CodeLang;
  /** A caption above the code: a file name, "Terminal". */
  label?: string;
  copy?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked: the code is still there to select.
    }
  };
  return (
    <div className="kw-code-wrap">
      {label ? <div className="kw-code-label">{label}</div> : null}
      {/* Focusable, so a sample wider than its box can be scrolled from the keyboard. */}
      <pre className="kw-code" tabIndex={0}>
        <code dangerouslySetInnerHTML={{ __html: highlight(code, lang) }} />
      </pre>
      {copy ? (
        <button type="button" className="kw-btn kw-btn-sm" onClick={onCopy} aria-label={copied ? 'Copied' : 'Copy code'}>
          <Icon name={copied ? 'check' : 'copy'} className="kw-i-sm" />
          {copied ? 'Copied' : 'Copy'}
        </button>
      ) : null}
    </div>
  );
}

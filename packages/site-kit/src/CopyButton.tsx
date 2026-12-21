'use client';

import { useState } from 'react';
import { Icon } from './Icon';

/** The kit's copy button: copies `text`, and says so for a moment. */
export function CopyButton({ text, label, className = 'kw-btn kw-btn-sm kw-btn-ghost kw-btn-icon' }: { text: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      aria-label={copied ? 'Copied' : label}
      title={copied ? 'Copied' : 'Copy'}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          // Clipboard blocked: the command is still there to select.
        }
      }}
    >
      <Icon name={copied ? 'check' : 'copy'} className="kw-i-sm" />
    </button>
  );
}

import { useContext, useId, useMemo, useRef, useState } from 'react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { generateCode, codeFilename, installCommand, type CodeTarget } from '../utils/codegen';
import { cn } from '../utils';
import { BrandingContext } from '../license/LicenseContext';
import { useModal } from './useModal';
import { Layer } from './Layer';
import { useT, type MessageKey } from '../i18n';

/**
 * "View Code" — the answer to *how do I use this in my app*.
 *
 * The button used to download the schema JSON, which the toolbar already
 * offered two other ways. What was missing was the code around it: which
 * packages to install, where registration goes, and a server-side validator
 * that cannot drift from the designed rules.
 */

const TARGETS: Array<{ id: CodeTarget; label: MessageKey; blurb: MessageKey }> = [
  { id: 'react-tsx', label: 'code.reactTs', blurb: 'code.reactTsTip' },
  { id: 'react-jsx', label: 'code.react', blurb: 'code.reactTip' },
  { id: 'zod', label: 'code.zod', blurb: 'code.zodTip' },
  { id: 'json', label: 'code.json', blurb: 'code.jsonTip' },
];

export function CodePanel({
  schema,
  onClose,
}: {
  schema: FormSchema;
  onClose: () => void;
}) {
  const [target, setTarget] = useState<CodeTarget>('react-tsx');
  const [copied, setCopied] = useState(false);
  const t = useT();

  const branded = useContext(BrandingContext);
  const code = useMemo(() => generateCode(schema, target, { branded }), [schema, target, branded]);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onKeyDown = useModal(true, panelRef, onClose);
  const install = useMemo(() => installCommand(schema, target), [schema, target]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access is denied in some embedded contexts. The textarea is
      // selectable, so this is a convenience, not the only route.
    }
  };

  const download = () => {
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = codeFilename(schema, target);
    a.click();
    // After the download has started: revoked at once, some browsers cancelled it.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Layer>
      <div
        ref={panelRef}
        className="fixed inset-0 z-50 flex flex-col bg-black/60 p-4 md:p-8"
        // Focused by a click on its background, so Escape still closes it.
        tabIndex={-1}
        onKeyDown={onKeyDown}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="flex-1 min-h-0 mx-auto w-full max-w-4xl flex flex-col rounded-lg border border-[var(--kwfb-border)] bg-[var(--kwfb-bg-secondary)] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--kwfb-border)]">
            <h2 id={titleId} className="text-sm font-semibold text-[var(--kwfb-text-primary)]">
              {t('code.title')}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('code.close')}
              className="p-1 text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-text-primary)]"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="flex gap-1 px-4 pt-3" role="tablist" aria-label={t('code.formats')}>
            {TARGETS.map((each) => (
              <button
                key={each.id}
                type="button"
                role="tab"
                aria-selected={target === each.id}
                title={t(each.blurb)}
                onClick={() => setTarget(each.id)}
                className={cn(
                  'px-3 py-1.5 text-xs rounded-t border-b-2 transition-colors',
                  target === each.id
                    ? 'border-[var(--kwfb-accent)] text-[var(--kwfb-text-primary)]'
                    : 'border-transparent text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-text-primary)]'
                )}
              >
                {t(each.label)}
              </button>
            ))}
          </div>

          {target !== 'json' && (
            <div className="px-4 pt-3">
              <div className="flex items-center gap-2 rounded border border-[var(--kwfb-border)] bg-[var(--kwfb-bg-primary)] px-3 py-2">
                <span className="text-[10px] uppercase tracking-wide text-[var(--kwfb-text-muted)] shrink-0">
                  {t('code.install')}
                </span>
                {/* Derived from what the schema actually uses — a form with no
                    computed fields is not told to install the expression package. */}
                <code className="text-[11px] font-mono text-[var(--kwfb-text-secondary)] overflow-x-auto whitespace-nowrap">
                  {install}
                </code>
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 p-4">
            <textarea
              readOnly
              value={code}
              onFocus={(e) => e.currentTarget.select()}
              aria-label={t('code.output', { format: t(TARGETS.find((each) => each.id === target)?.label ?? 'code.json') })}
              className="w-full h-full resize-none rounded border border-[var(--kwfb-border)] bg-[var(--kwfb-bg-primary)] p-3 text-[11px] font-mono leading-relaxed text-[var(--kwfb-text-primary)] outline-none focus:border-[var(--kwfb-accent)]"
              spellCheck={false}
            />
          </div>

          <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--kwfb-border)]">
            <p className="text-[10px] text-[var(--kwfb-text-muted)]">
              {t('code.note')}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={download}
                className="px-3 py-1.5 text-xs rounded border border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-text-primary)] hover:bg-[var(--kwfb-bg-hover)]"
              >
                {t('code.download', { file: codeFilename(schema, target) })}
              </button>
              <button
                type="button"
                onClick={() => void copy()}
                className="px-3 py-1.5 text-xs rounded bg-[var(--kwfb-accent)] text-white hover:bg-[var(--kwfb-accent-hover)]"
              >
                {copied ? t('code.copied') : t('code.copy')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Layer>
  );
}

export default CodePanel;

import { useDeferredValue, useId, useMemo, useRef, useState } from 'react';
import type { FormSchema, SchemaIssue } from '@kraftwizard/forms-core';
import { validateSchema } from '@kraftwizard/forms-core';
import { schemaExpressionIssues } from '@kraftwizard/expressions/checks';
import { useBuilderStoreApi } from '../store';
import { useT } from '../i18n';
import { Layer } from './Layer';
import { useModal } from './useModal';

/** What the text holds: a schema to apply, or why it can't be. */
interface Checked {
  schema: FormSchema | null;
  /** Where the text stops being JSON, 1-based. */
  syntax: { line: number; col: number } | null;
  issues: SchemaIssue[];
}

/** The 1-based line and column of a character offset in `text`. */
function positionOf(text: string, offset: number) {
  const before = text.slice(0, offset).split('\n');
  return { line: before.length, col: before[before.length - 1].length + 1 };
}

/**
 * Where JSON text stops being JSON, as an offset: engines don't all say
 * (V8 names the token, not where it is), so the text is read again here.
 */
function breakIn(text: string): number {
  let i = 0;
  const space = () => {
    while (i < text.length && ' \t\n\r'.includes(text[i])) i++;
  };
  const fail = (): never => {
    throw i;
  };
  const literal = (word: string) => (text.startsWith(word, i) ? void (i += word.length) : fail());
  const string = () => {
    i++;
    while (i < text.length && text[i] !== '"') {
      if (text[i] === '\\') i++;
      else if (text.charCodeAt(i) < 0x20) fail();
      i++;
    }
    if (i >= text.length) fail();
    i++;
  };
  const value = (): void => {
    space();
    const ch = text[i];
    if (ch === '{' || ch === '[') {
      const close = ch === '{' ? '}' : ']';
      i++;
      space();
      if (text[i] === close) return void i++;
      for (;;) {
        if (ch === '{') {
          space();
          if (text[i] !== '"') fail();
          string();
          space();
          if (text[i] !== ':') fail();
          i++;
        }
        value();
        space();
        if (text[i] === ',') i++;
        else if (text[i] === close) return void i++;
        else fail();
      }
    }
    if (ch === '"') return string();
    if (ch === 't') return literal('true');
    if (ch === 'f') return literal('false');
    if (ch === 'n') return literal('null');
    const number = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
    if (!number) fail();
    i += number![0].length;
  };
  try {
    value();
    space();
    return i < text.length ? i : text.length;
  } catch (at) {
    return typeof at === 'number' ? at : text.length;
  }
}

/** Parse and check the text, as the user types it. */
function check(text: string): Checked {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { schema: null, syntax: positionOf(text, breakIn(text)), issues: [] };
  }
  // Its formulas too: a typo there saved, and only gave a blank when the form ran.
  const { issues } = validateSchema(parsed, { expressions: schemaExpressionIssues });
  return { schema: parsed as FormSchema, syntax: null, issues };
}

/**
 * The form as JSON, edited in place: `validateSchema`'s problems are listed
 * as the user types, and Apply puts the form on the canvas as one step the
 * user can undo — refused while the text is not JSON or has errors.
 * Warnings (an unregistered type, say) don't stop it. A chunk of its own,
 * loaded the first time it opens.
 */
export function JsonEditor({ onClose }: { onClose: () => void }) {
  const store = useBuilderStoreApi();
  const t = useT();
  const [text, setText] = useState(() => JSON.stringify(store.getState().schema, null, 2));
  // Checked a moment behind the typing, so a large form stays responsive.
  const typed = useDeferredValue(text);
  const checked = useMemo(() => check(typed), [typed]);
  const errors = checked.issues.filter((issue) => issue.severity === 'error');
  const canApply = typed === text && checked.schema !== null && errors.length === 0;

  const panelRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const onKeyDown = useModal(true, panelRef, onClose);
  const id = useId();
  const lines = text.split('\n').length;

  const apply = () => {
    if (!canApply || !checked.schema) return;
    store.getState().replaceSchema(checked.schema);
    onClose();
  };

  return (
    <Layer>
      <div
        ref={panelRef}
        className="kwf-json-editor"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}title`}
      >
        <div className="kwf-json-editor-panel">
          <div className="kwf-json-editor-head">
            <h2 id={`${id}title`}>{t('json.title')}</h2>
            <button type="button" onClick={onClose} aria-label={t('json.close')} className="kwf-cond-remove">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4" aria-hidden="true">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="kwf-json-editor-body">
            <div ref={gutterRef} className="kwf-json-gutter" aria-hidden="true">
              {Array.from({ length: lines }, (_, i) => i + 1).join('\n')}
            </div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onScroll={(e) => {
                if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
              }}
              aria-label={t('json.label')}
              aria-describedby={`${id}problems`}
              aria-invalid={checked.syntax || errors.length ? true : undefined}
              spellCheck={false}
              wrap="off"
              className="kwf-json-text"
            />
          </div>

          <div id={`${id}problems`} role="status" className="kwf-json-problems">
            {checked.syntax ? (
              <p className="kwf-json-error">{t('json.syntax', { line: checked.syntax.line, col: checked.syntax.col })}</p>
            ) : checked.issues.length === 0 ? (
              <p>{t('json.ok')}</p>
            ) : (
              <>
                <p>{t.n('json.problems', checked.issues.length)}</p>
                <ul>
                  {checked.issues.slice(0, 50).map((issue, i) => (
                    <li key={i} className={issue.severity === 'error' ? 'kwf-json-error' : undefined}>
                      <strong>{issue.severity === 'error' ? t('json.error') : t('json.warning')}</strong>{' '}
                      <code>{issue.path || 'schema'}</code> {issue.message}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="kwf-dialog-footer">
            <button type="button" onClick={onClose} className="kwf-dialog-btn">
              {t('dialog.cancel')}
            </button>
            <button
              type="button"
              onClick={apply}
              disabled={!canApply}
              aria-describedby={canApply ? undefined : `${id}problems`}
              className="kwf-dialog-btn kwf-dialog-btn--primary"
            >
              {t('json.apply')}
            </button>
          </div>
        </div>
      </div>
    </Layer>
  );
}

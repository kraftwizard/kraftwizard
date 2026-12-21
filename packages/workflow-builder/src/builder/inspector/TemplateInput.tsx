/**
 * A text input for `{{ }}` templates: typing `{{` offers
 * earlier steps' outputs, variables, run and env values, secret names and
 * functions, and `|` offers pipes — a combobox with a listbox, driven from
 * the keyboard. Under it, the value rendered against test data, or what is
 * wrong with the template.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useIsoLayoutEffect } from '../../ui/layout';
import { templateIssues } from '@kraftwizard/expressions';
import { issueText } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, VAR_MIME } from '../context';
import { applyCompletion, completions, evaluate, FUNCTION_NAMES, tokenAt, typeOf, type Completion } from './data';
import { useStep, type InsertTarget } from './state';
import { useHighlighter, useIssueMarks } from './useHighlighter';

type InputEl = HTMLInputElement | HTMLTextAreaElement;

const FUNCTIONS = new Set(FUNCTION_NAMES);
/** What this workflow's templates may call, when a step named after a function hides it there; otherwise every function. */
function useCallable(): { functions?: readonly string[] } {
  const hidden = useEditor((s) => s.definition.nodes.filter((n) => FUNCTIONS.has(n.id)).map((n) => n.id).join(' '));
  return useMemo(() => (hidden ? { functions: FUNCTION_NAMES.filter((f) => !hidden.split(' ').includes(f)) } : {}), [hidden]);
}

export interface TemplateInputProps {
  value: string;
  onChange(value: string): void;
  onBlur?: () => void;
  multiline?: boolean;
  rows?: number;
  mono?: boolean;
  placeholder?: string;
  disabled?: boolean;
  /** The form renderer's accessibility wiring: id, name, aria-*. */
  inputProps?: Record<string, unknown>;
  ariaLabel?: string;
  className?: string;
  /** Show the rendered value or the template's problems under the input. */
  preview?: boolean;
  /** A `code` setting: coloured as code, by a highlighter loaded with the first one. */
  code?: boolean;
  /** Takes no templates (a `code` setting with `template: false`): no `{{ }}` suggestions, and nothing the variable picker inserts. */
  plain?: boolean;
}

interface AcState {
  items: Completion[];
  idx: number;
  token: string;
}

export function TemplateInput(p: TemplateInputProps) {
  const step = useStep();
  const ref = useRef<InputEl | null>(null);
  const base = useId().replace(/:/g, '');
  const listId = `${base}-ac`;
  const lineId = `${base}-line`;
  const [ac, setAc] = useState<AcState | null>(null);
  const caretAfter = useRef<number | null>(null);
  const latest = useRef(p);
  latest.current = p;
  const Hl = useHighlighter(!!p.code);
  // Mistakes are underlined where they are as you type (MAP-08); the line under the field says what and where.
  const callable = useCallable();
  const issues = useMemo(() => (p.plain || !p.value?.includes('{{') ? [] : templateIssues(p.value, callable)), [p.value, p.plain, callable]);
  const Marks = useIssueMarks(issues.length > 0);

  // The variable picker inserts at the caret of the field focused last.
  const target = useMemo<InsertTarget>(
    () => ({
      insert(token) {
        const el = ref.current;
        const value = latest.current.value ?? '';
        const start = el?.selectionStart ?? value.length;
        const end = el?.selectionEnd ?? start;
        caretAfter.current = start + token.length;
        latest.current.onChange(value.slice(0, start) + token + value.slice(end));
      },
    }),
    []
  );
  useEffect(() => {
    const targets = step.targets;
    if (p.plain) return;
    targets.all.add(target);
    return () => {
      targets.all.delete(target);
      if (targets.last === target) targets.last = null;
    };
  }, [step.targets, target, p.plain]);

  useIsoLayoutEffect(() => {
    const at = caretAfter.current;
    if (at == null || !ref.current) return;
    caretAfter.current = null;
    ref.current.focus();
    ref.current.setSelectionRange(at, at);
  }, [p.value]);

  const suggest = (value: string, caret: number) => {
    const at = tokenAt(value, caret);
    if (!at) return setAc(null);
    setAc({ items: completions(step.completion, at.token, at.kind), idx: 0, token: at.token });
  };

  const accept = (item: Completion) => {
    const el = ref.current;
    const value = p.value ?? '';
    const caret = el?.selectionStart ?? value.length;
    const r = applyCompletion(value, caret, ac?.token ?? '', item);
    caretAfter.current = r.caret;
    setAc(null);
    p.onChange(r.value);
  };

  const onKeyDown = (e: KeyboardEvent<InputEl>) => {
    if (!ac) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = ac.items.length;
      if (n) setAc({ ...ac, idx: (ac.idx + (e.key === 'ArrowDown' ? 1 : n - 1)) % n });
    } else if ((e.key === 'Enter' || e.key === 'Tab') && ac.items[ac.idx]) {
      e.preventDefault();
      accept(ac.items[ac.idx]);
    } else if (e.key === 'Escape') {
      // Close the list without the editor also clearing the selection.
      e.preventDefault();
      e.stopPropagation();
      setAc(null);
    }
  };

  useEffect(() => {
    if (!ac) return;
    document.getElementById(`${listId}-${ac.idx}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [ac, listId]);

  const open = !!ac && !p.disabled;
  const describedBy = [p.inputProps?.['aria-describedby'] as string | undefined, p.preview ? lineId : undefined].filter(Boolean).join(' ') || undefined;
  const common = {
    ...p.inputProps,
    ref: (el: InputEl | null) => {
      ref.current = el;
    },
    value: p.value ?? '',
    placeholder: p.placeholder,
    disabled: p.disabled,
    spellCheck: false,
    autoComplete: 'off',
    'aria-label': p.ariaLabel,
    'aria-describedby': describedBy,
    ...(p.plain
      ? null
      : {
          role: 'combobox',
          'aria-autocomplete': 'list' as const,
          'aria-expanded': open,
          'aria-controls': open ? listId : undefined,
          'aria-activedescendant': open && ac!.items.length ? `${listId}-${ac!.idx}` : undefined,
        }),
    className: p.className ?? 'kwf-input',
    style: p.mono ? { fontFamily: 'var(--kw-font-mono, ui-monospace, monospace)' } : undefined,
    onChange: (e: React.ChangeEvent<InputEl>) => {
      p.onChange(e.target.value);
      if (!p.plain) suggest(e.target.value, e.target.selectionStart ?? e.target.value.length);
    },
    onKeyDown,
    onFocus: () => {
      if (!p.plain) step.targets.last = target;
    },
    onBlur: () => {
      setAc(null);
      p.onBlur?.();
    },
    // A variable dragged from the picker goes in at the caret if this field had it last, else at the end (G-38).
    onDragOver: (e: React.DragEvent) => {
      if (!p.disabled && !p.plain && e.dataTransfer.types.includes(VAR_MIME)) e.preventDefault();
    },
    onDrop: (e: React.DragEvent<InputEl>) => {
      const token = e.dataTransfer.getData(VAR_MIME);
      if (!token || p.disabled || p.plain) return;
      e.preventDefault();
      const end = (p.value ?? '').length;
      if (step.targets.last !== target) e.currentTarget.setSelectionRange(end, end);
      step.targets.last = target;
      target.insert(token);
    },
  };

  return (
    <>
      <div className="kwwb-tfield" style={{ position: 'relative', minWidth: 0 }}>
        {p.multiline ? <textarea {...common} rows={p.rows ?? 4} /> : <input type="text" {...common} />}
        {Hl && p.value ? <Hl value={p.value} field={ref} /> : null}
        {Marks && issues.length ? <Marks value={p.value} field={ref} at={issues.map((i) => i.index)} single={!p.multiline} /> : null}
        {open ? <Suggestions id={listId} state={ac!} onPick={accept} /> : null}
      </div>
      {p.preview ? <MapLine id={lineId} value={p.value ?? ''} /> : null}
    </>
  );
}

function Suggestions({ id, state, onPick }: { id: string; state: AcState; onPick: (c: Completion) => void }) {
  const { t } = useBuilder();
  const groupOf = (c: Completion) => (c.kind === 'pipe' ? t('ac.pipes') : c.kind === 'fn' ? t('ac.functions') : t('ac.steps'));
  const groups: Array<[string, Array<[Completion, number]>]> = [];
  state.items.forEach((c, i) => {
    const g = groupOf(c);
    if (groups.length && groups[groups.length - 1][0] === g) groups[groups.length - 1][1].push([c, i]);
    else groups.push([g, [[c, i]]]);
  });
  return (
    <div
      className="kwwb-pop"
      // `.kwwb-pop` sizes itself against the editor; here the containing block is the input.
      style={{ left: 0, right: 0, top: '100%', marginTop: 4, width: 'auto', maxWidth: 'none', minWidth: 260, maxHeight: 320 }}
      // Keep focus in the input while choosing with the mouse.
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="kwwb-ac" id={id} role="listbox" aria-label={t('insp.insertVar')}>
        {state.items.length ? (
          groups.map(([g, items]) => (
            <div key={g} role="group" aria-label={g}>
              <div className="kwwb-pop-group" aria-hidden="true">
                {g}
              </div>
              {items.map(([c, i]) => (
                <div
                  key={`${c.kind}:${c.label}`}
                  id={`${id}-${i}`}
                  className="kwwb-ac-item"
                  role="option"
                  aria-selected={i === state.idx}
                  onClick={() => onPick(c)}
                >
                  <code>{c.label}</code>
                  <span>{c.doc ?? ''}</span>
                  {c.type ? <em>{t(`type.${c.type}`, null, TYPE_LABELS[c.type])}</em> : null}
                </div>
              ))}
            </div>
          ))
        ) : (
          <div className="kwwb-pop-empty" role="presentation">
            {t('ac.none')}
          </div>
        )}
      </div>
    </div>
  );
}

export const TYPE_LABELS: Record<string, string> = {
  text: 'text',
  number: 'number',
  yesno: 'yes/no',
  list: 'list',
  object: 'object',
  date: 'date',
  empty: 'empty',
};

/** The rendered value, or the template's problems. Nothing for plain text. */
export function MapLine({ id, value }: { id: string; value: string }) {
  const { t } = useBuilder();
  const { scope } = useStep();
  const callable = useCallable();
  const content = useMemo(() => {
    if (!value.includes('{{')) return null;
    const issues = templateIssues(value, callable);
    if (issues.length)
      return {
        errors: issues.map((i) => {
          const lines = value.slice(0, i.index).split('\n');
          return t('map.at', { msg: issueText(t, i), line: lines.length, col: lines[lines.length - 1].length + 1 }, '{msg} (line {line}, column {col})');
        }),
      };
    if (/\{\{[^}]*\bsecrets\./.test(value)) return { shown: t('map.secret'), type: undefined };
    const r = evaluate(value, scope);
    if (r.error) return { errors: [r.error] };
    const v = r.value;
    const s = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? '');
    return { shown: s.length > 120 ? `${s.slice(0, 119)}…` : s || '∅', type: typeOf(v) };
  }, [value, scope, t, callable]);
  return (
    <div className="kwwb-mapline" id={id} aria-live="polite" hidden={!content}>
      {content?.errors?.map((m, i) => (
        <span key={i} className="kwwb-mapline-err">
          <Icon name="alert-circle" className="kw-i-xs" />
          {m}
        </span>
      ))}
      {content && !content.errors ? (
        <span className="kwwb-mapline-val">
          <i>{t('map.preview')}</i>
          {content.shown}
          {content.type ? <em>{t(`type.${content.type}`, null, TYPE_LABELS[content.type])}</em> : null}
        </span>
      ) : null}
    </div>
  );
}

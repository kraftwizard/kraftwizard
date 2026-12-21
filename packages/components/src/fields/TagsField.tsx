import React, { forwardRef, useRef, useState } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { normalizeOptions, useEditable, useT } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { Floating } from '../internal/Floating';
import { CloseIcon } from '../internal/icons';

/** `text` split at any of `separators`. */
const splitOn = (text: string, separators: string[]): string[] =>
  separators.reduce<string[]>((parts, separator) => parts.flatMap((part) => part.split(separator)), [text]);

/**
 * TagsField — free-form tags: type and press Enter or comma, with optional
 * `suggestions` offered as a listbox (arrow keys to choose). Duplicates are
 * ignored and `maxTags` caps the list.
 *
 * The suggestion list used to position itself against whatever ancestor
 * happened to be positioned, and had no listbox semantics or keyboard
 * support.
 */
export const TagsField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<string[]>>(
  function TagsField({ field, value: rawValue, onChange, onBlur, error, disabled, readOnly }, ref) {
    // Tags are text: a stored number, or a `{ value, label }` suggestion,
    // reached `toLowerCase()` and took the form down.
    const value = Array.isArray(rawValue) ? rawValue.map((tag) => String(tag)) : [];
    const { placeholder, maxTags = 10, suggestions = [], delimiters = [','], allowDuplicates = false } = field.props || {};
    // Both were declared and ignored: a comma always committed a tag, and a
    // repeated tag was always dropped.
    const commitKeys = Array.isArray(delimiters) ? delimiters.map(String) : [','];
    const same = (a: string, b: string) => !allowDuplicates && a.toLowerCase() === b.toLowerCase();
    const max = Number(maxTags) || Infinity;
    const { canEdit } = useEditable({ disabled, readOnly });
    const t = useT();

    const [inputValue, setInputValue] = useState('');
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const controlRef = useRef<HTMLDivElement>(null);

    const lower = value.map((v) => v.toLowerCase());
    const pool = normalizeOptions(suggestions).map((option) => ({ tag: String(option.value), label: String(option.label) }));
    const matches = pool
      .filter(
        (s) =>
          (s.label.toLowerCase().includes(inputValue.trim().toLowerCase()) || s.tag.toLowerCase().includes(inputValue.trim().toLowerCase())) &&
          !lower.includes(s.tag.toLowerCase())
      )
      .slice(0, 8);
    const full = value.length >= max;

    /** Add each of `tags` that is new, up to the limit. */
    const addTags = (tags: string[]) => {
      if (!canEdit) return;
      const next = [...value];
      for (const tag of tags.map((t) => t.trim())) {
        if (tag && next.length < max && !next.some((v) => same(v, tag))) next.push(tag);
      }
      if (next.length !== value.length) onChange(next);
      setInputValue('');
      setActive(-1);
    };
    const addTag = (tag: string) => addTags([tag]);
    const removeTag = (index: number) => {
      if (canEdit) onChange(value.filter((_, i) => i !== index));
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      // While an input method is composing, Enter confirms the composition,
      // not a tag: it committed half a word.
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      const showing = open && matches.length > 0;
      if (e.key === 'ArrowDown' && showing) {
        e.preventDefault();
        setActive((a) => (a + 1) % matches.length);
      } else if (e.key === 'ArrowUp' && showing) {
        e.preventDefault();
        setActive((a) => (a <= 0 ? matches.length - 1 : a - 1));
      } else if (e.key === 'Enter' || commitKeys.includes(e.key)) {
        e.preventDefault();
        addTag(showing && active >= 0 ? matches[active].tag : inputValue);
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      } else if (e.key === 'Backspace' && !inputValue && value.length > 0) {
        removeTag(value.length - 1);
      }
    };

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => {
          const listboxId = `${a11y.inputId}-suggestions`;
          const showing = open && canEdit && matches.length > 0;
          return (
            <div className="relative">
              <div
                ref={controlRef}
                onClick={() => inputRef.current?.focus()}
                className={cn(
                  // The input inside draws no outline, so the box shows focus.
                  'kwf-input flex flex-wrap items-center gap-1.5 min-h-[42px] cursor-text focus-within:border-kwf-primary focus-within:ring-1 focus-within:ring-kwf-primary',
                  error && 'kwf-input-error',
                  disabled && 'opacity-50 cursor-not-allowed'
                )}
              >
                {value.map((tag, index) => (
                  <span key={`${tag}-${index}`} className="kwf-tag inline-flex items-center gap-1 px-2 py-0.5 bg-kwf-primary/10 text-kwf-primary text-sm rounded">
                    {tag}
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeTag(index);
                        }}
                        className="kwf-icon-btn hover:text-kwf-error-text transition-colors"
                        aria-label={`${t('ui.remove', 'Remove')} ${tag}`}
                      >
                        <CloseIcon className="w-3 h-3" />
                      </button>
                    ) : null}
                  </span>
                ))}
                <input
                  ref={(el) => {
                    inputRef.current = el;
                    if (typeof ref === 'function') ref(el);
                    else if (ref) ref.current = el;
                  }}
                  type="text"
                  {...a11y.inputProps}
                  value={inputValue}
                  // A pasted list is several tags: "a, b, c" became one.
                  onPaste={(e) => {
                    const text = e.clipboardData.getData('text');
                    const parts = text.split('\n').flatMap((line) => splitOn(line, commitKeys));
                    if (parts.length < 2) return;
                    e.preventDefault();
                    addTags(parts);
                  }}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    setOpen(true);
                    setActive(-1);
                  }}
                  onKeyDown={handleKeyDown}
                  onFocus={() => setOpen(true)}
                  onBlur={() => {
                    setOpen(false);
                    onBlur?.();
                  }}
                  placeholder={value.length === 0 ? placeholder ?? t('ui.typeTag', 'Type and press Enter…') : ''}
                  disabled={disabled || full}
                  role="combobox"
                  autoComplete="off"
                  aria-autocomplete="list"
                  aria-expanded={showing}
                  aria-controls={listboxId}
                  aria-activedescendant={showing && active >= 0 ? `${listboxId}-${active}` : undefined}
                  className="flex-1 min-w-[100px] border-none outline-none bg-transparent text-kwf-text placeholder:text-kwf-text-placeholder"
                />
              </div>
              {showing ? (
                <Floating anchor={controlRef} preferredHeight={192}>
                  <ul
                    id={listboxId}
                    role="listbox"
                    aria-labelledby={a11y.labelId}
                    className="max-h-48 overflow-auto bg-kwf-background border border-kwf-border rounded-kwf shadow-kwf-lg"
                  >
                    {matches.map(({ tag, label }, index) => (
                      <li
                        key={tag}
                        id={`${listboxId}-${index}`}
                        role="option"
                        aria-selected={active === index}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => addTag(tag)}
                        onMouseEnter={() => setActive(index)}
                        className={cn(
                          'px-3 py-2 text-sm cursor-pointer transition-colors',
                          active === index ? 'bg-kwf-primary-solid text-kwf-on-primary' : 'text-kwf-text hover:bg-kwf-surface'
                        )}
                      >
                        {label}
                      </li>
                    ))}
                  </ul>
                </Floating>
              ) : null}
              {Number.isFinite(max) ? (
                <p className="kwf-char-counter" aria-live="polite">
                  {value.length} / {max}
                </p>
              ) : null}
            </div>
          );
        }}
      </FieldWrapper>
    );
  }
);

export default TagsField;

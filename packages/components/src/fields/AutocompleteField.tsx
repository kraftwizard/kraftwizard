import React, { forwardRef, useEffect, useRef, useState } from 'react';
import type { FieldComponentProps, FieldOption } from '@kraftwizard/forms-core';
import {
  findOption,
  sameOptionValue,
  useEditable,
  useRemoteOptions,
  useT,
  type RemoteOptionsMapping,
} from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { ChevronDownIcon } from '../internal/icons';
import { Floating } from '../internal/Floating';

/**
 * AutocompleteField — a text input that suggests options as you type
 * (ARIA combobox with a listbox popup).
 *
 * - The value is the chosen option's own value, typed as declared.
 * - `allowCustomValue` (default `true`) decides whether text that matches no
 *   option is kept as the value. With it off, leaving the field restores the
 *   last chosen option — a backend can then rely on the value being one of
 *   the options; before, it could never tell a choice from free text.
 */
export const AutocompleteField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<unknown>>(
  function AutocompleteField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { placeholder, options, optionsUrl, optionsMapping, allowCustomValue = true } = field.props || {};
    const { options: resolved, loading } = useRemoteOptions(options, optionsUrl, optionsMapping as RemoteOptionsMapping);
    const { canEdit } = useEditable({ disabled, readOnly });
    const t = useT();

    const labelFor = (v: unknown) =>
      v === null || v === undefined || v === '' ? '' : findOption(resolved, v)?.label ?? String(v);

    const [inputValue, setInputValue] = useState(() => labelFor(value));
    const [isOpen, setIsOpen] = useState(false);
    const [highlighted, setHighlighted] = useState(-1);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    // Follow outside changes to the value (a reset, an action, remote options
    // arriving) without clobbering what the user is typing.
    const lastValue = useRef(value);
    useEffect(() => {
      if (!sameOptionValue(lastValue.current, value) || labelFor(value) !== inputValue) {
        if (document.activeElement !== wrapperRef.current?.querySelector('input')) {
          setInputValue(labelFor(value));
        }
      }
      lastValue.current = value;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, resolved]);

    const query = inputValue.trim().toLowerCase();
    const filtered = resolved.filter((opt) => !query || opt.label.toLowerCase().includes(query));

    useEffect(() => {
      const onDown = (e: MouseEvent) => {
        const target = e.target as Node;
        // The list floats outside the field (FLD-23); a press on it is inside.
        if (wrapperRef.current?.contains(target) || listRef.current?.contains(target)) return;
        setIsOpen(false);
      };
      document.addEventListener('mousedown', onDown);
      return () => document.removeEventListener('mousedown', onDown);
    }, []);

    const select = (option: FieldOption) => {
      if (option.disabled || !canEdit) return;
      setInputValue(option.label);
      onChange(option.value);
      setIsOpen(false);
      setHighlighted(-1);
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const next = e.target.value;
      setInputValue(next);
      setIsOpen(true);
      setHighlighted(-1);
      // A disabled option is not a choice, even typed out in full.
      const exact = resolved.find((opt) => !opt.disabled && opt.label.toLowerCase() === next.trim().toLowerCase());
      if (exact) onChange(exact.value);
      else if (allowCustomValue) onChange(next === '' ? '' : next);
      else if (next === '') onChange('');
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      // Focus leaving the field closes the list. Only a mouse press outside
      // did, so a keyboard user tabbed on with the list still open over the
      // next field and `aria-expanded` still true.
      if (!wrapperRef.current?.contains(e.relatedTarget as Node)) setIsOpen(false);
      // Restricted to the list: discard unmatched text.
      if (!allowCustomValue && inputValue !== labelFor(value)) setInputValue(labelFor(value));
      onBlur?.();
    };

    const move = (delta: number) => {
      if (!filtered.length) return;
      // From no highlight, up starts at the last option: it began from -1,
      // so the first step up landed on the second-to-last.
      let next = highlighted < 0 && delta < 0 ? filtered.length : highlighted;
      for (let i = 0; i < filtered.length; i++) {
        next = (next + delta + filtered.length) % filtered.length;
        if (!filtered[next].disabled) break;
      }
      setHighlighted(next);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (!canEdit) return;
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          if (!isOpen) setIsOpen(true);
          move(1);
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (!isOpen) setIsOpen(true);
          move(-1);
          break;
        case 'Enter':
          if (isOpen && highlighted >= 0 && filtered[highlighted]) {
            e.preventDefault();
            select(filtered[highlighted]);
          }
          break;
        case 'Escape':
          if (isOpen) {
            e.preventDefault();
            setIsOpen(false);
          }
          break;
      }
    };

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="relative">
        {(a11y) => {
          const listboxId = `${a11y.inputId}-listbox`;
          const optionId = (i: number) => `${a11y.inputId}-opt-${i}`;
          const showList = isOpen && canEdit && (filtered.length > 0 || loading);
          return (
            <div ref={wrapperRef} className="relative">
              <input
                ref={ref}
                type="text"
                {...a11y.inputProps}
                value={inputValue}
                onChange={handleInputChange}
                onFocus={() => canEdit && setIsOpen(true)}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                role="combobox"
                autoComplete="off"
                aria-haspopup="listbox"
                aria-autocomplete="list"
                aria-expanded={showList}
                aria-controls={listboxId}
                aria-activedescendant={showList && highlighted >= 0 ? optionId(highlighted) : undefined}
                className={cn('kwf-input pe-10', error && 'kwf-input-error')}
              />
              <button
                type="button"
                tabIndex={-1}
                disabled={!canEdit}
                onClick={() => setIsOpen(!isOpen)}
                aria-label={isOpen ? t('ui.hideSuggestions', 'Close suggestions') : t('ui.showSuggestions', 'Show suggestions')}
                className="kwf-icon-btn absolute end-2 top-1/2 -translate-y-1/2 text-kwf-text-secondary disabled:opacity-50"
              >
                <ChevronDownIcon className={cn('w-4 h-4 transition-transform', isOpen && 'rotate-180')} />
              </button>
              {showList ? (
                <Floating ref={listRef} anchor={wrapperRef}>
                  <ul
                    id={listboxId}
                    role="listbox"
                    aria-labelledby={a11y.labelId}
                    className="max-h-60 overflow-auto bg-kwf-background border border-kwf-border rounded-kwf shadow-kwf-lg"
                  >
                    {loading ? (
                      <li role="option" aria-disabled="true" aria-selected="false" className="px-3 py-2 text-sm text-kwf-text-secondary">
                        {t('ui.loadingOptions', 'Loading options…')}
                      </li>
                    ) : (
                      filtered.map((option, index) => (
                        <li
                          key={index}
                          id={optionId(index)}
                          role="option"
                          aria-selected={sameOptionValue(option.value, value)}
                          aria-disabled={option.disabled || undefined}
                          // Keep focus in the input when choosing with a mouse.
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => select(option)}
                          onMouseEnter={() => setHighlighted(index)}
                          className={cn(
                            'px-3 py-2 text-sm cursor-pointer transition-colors',
                            highlighted === index ? 'bg-kwf-primary-solid text-kwf-on-primary' : 'text-kwf-text hover:bg-kwf-surface',
                            option.disabled && 'opacity-50 cursor-not-allowed'
                          )}
                        >
                          {option.label}
                        </li>
                      ))
                    )}
                  </ul>
                </Floating>
              ) : null}
            </div>
          );
        }}
      </FieldWrapper>
    );
  }
);

export default AutocompleteField;

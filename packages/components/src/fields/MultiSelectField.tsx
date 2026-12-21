import React, { useState, useRef, useEffect } from 'react';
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
import { Floating } from '../internal/Floating';
import { ChevronDownIcon, CloseIcon } from '../internal/icons';

/**
 * MultiSelectField — choose several options from a dropdown, shown as chips.
 *
 * An ARIA combobox controlling a multi-select listbox: arrow keys move
 * through the options, Enter or Space toggles one, Escape closes, Backspace
 * removes the last chip. It used to be a stack of clickable `div`s with the
 * selection drawn as "☑"/"☐" characters — invisible to a screen reader and
 * unusable from a keyboard.
 *
 * Values keep their type (numbers stay numbers), and read-only is enforced.
 */
export function MultiSelectField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
}: FieldComponentProps<unknown[], 'multiselect'>) {
  const {
    placeholder,
    options,
    optionsUrl,
    optionsMapping,
    searchable = true,
    clearable = true,
    maxSelections,
    showSelectAll = false,
    chipVariant = 'default',
  } = field.props ?? {};
  const { options: resolved, loading } = useRemoteOptions(options, optionsUrl, optionsMapping as RemoteOptionsMapping);
  const { canEdit, editableProps } = useEditable({ disabled, readOnly });
  const t = useT();

  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  // The list floats outside the field (FLD-23): presses and focus in it are inside.
  const dropdownRef = useRef<HTMLDivElement>(null);
  const controlRef = useRef<HTMLDivElement>(null);
  const within = (node: Node | null) =>
    Boolean(node && (containerRef.current?.contains(node) || dropdownRef.current?.contains(node)));
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = Array.isArray(value) ? value : [];
  const isSelected = (v: unknown) => selected.some((s) => sameOptionValue(s, v));
  const max = typeof maxSelections === 'number' && maxSelections > 0 ? maxSelections : undefined;

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (!within(event.target as Node)) {
        setIsOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const query = search.trim().toLowerCase();
  const filtered = resolved.filter((opt) => !query || opt.label.toLowerCase().includes(query));

  const toggle = (opt: FieldOption) => {
    if (!canEdit || opt.disabled) return;
    if (isSelected(opt.value)) onChange(selected.filter((v) => !sameOptionValue(v, opt.value)));
    else if (!max || selected.length < max) onChange([...selected, opt.value]);
  };
  const remove = (v: unknown) => canEdit && onChange(selected.filter((s) => !sameOptionValue(s, v)));
  // Adds to what was picked, up to `max`: it replaced the selection, so with
  // a limit the user's picks gave way to the first options, and a locked
  // (disabled) pre-selected option was dropped. Clearing keeps those too.
  const selectAll = () => {
    if (!canEdit) return;
    const added = resolved.filter((o) => !o.disabled && !isSelected(o.value)).map((o) => o.value);
    const room = max ? Math.max(0, max - selected.length) : added.length;
    onChange([...selected, ...added.slice(0, room)]);
  };
  const clearAll = () => {
    if (!canEdit) return;
    onChange(selected.filter((v) => resolved.some((o) => o.disabled && sameOptionValue(o.value, v))));
  };
  const labelOf = (v: unknown) => findOption(resolved, v)?.label ?? String(v);

  const open = () => {
    if (!canEdit) return;
    setIsOpen(true);
  };

  const move = (delta: number) => {
    if (!filtered.length) return;
    let next = active;
    for (let i = 0; i < filtered.length; i++) {
      next = (next + delta + filtered.length) % filtered.length;
      if (!filtered[next].disabled) break;
    }
    setActive(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!canEdit) return;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        open();
        move(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        open();
        move(-1);
        break;
      case 'Enter':
        if (isOpen && active >= 0 && filtered[active]) {
          e.preventDefault();
          toggle(filtered[active]);
        } else if (!isOpen) {
          e.preventDefault();
          open();
        }
        break;
      case ' ':
        // Space types into the search box; it toggles only without one.
        if (!searchable && isOpen && active >= 0 && filtered[active]) {
          e.preventDefault();
          toggle(filtered[active]);
        } else if (!searchable && !isOpen) {
          e.preventDefault();
          open();
        }
        break;
      case 'Escape':
        if (isOpen) {
          e.preventDefault();
          setIsOpen(false);
          setSearch('');
        }
        break;
      case 'Backspace':
        if (!search && selected.length > 0) onChange(selected.slice(0, -1));
        break;
    }
  };

  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="kwf-multiselect-field">
      {(a11y) => {
        const listboxId = `${a11y.inputId}-listbox`;
        const optionId = (i: number) => `${a11y.inputId}-opt-${i}`;
        const comboProps = {
          role: 'combobox',
          'aria-expanded': isOpen,
          'aria-controls': listboxId,
          'aria-haspopup': 'listbox' as const,
          'aria-activedescendant': isOpen && active >= 0 ? optionId(active) : undefined,
          'aria-labelledby': a11y.labelId,
          'aria-invalid': a11y.inputProps['aria-invalid'],
          'aria-required': a11y.inputProps['aria-required'],
          'aria-errormessage': a11y.inputProps['aria-errormessage'],
          'aria-describedby': a11y.inputProps['aria-describedby'],
          ...editableProps,
          onKeyDown: handleKeyDown,
        };
        const emptyText = placeholder ?? t('ui.select', 'Select…');
        return (
          <div ref={containerRef} className="relative" onBlur={(e) => {
            // Focus leaving the field closes the list, as a mouse press
            // outside did; tabbing away left it open over the next field.
            if (within(e.relatedTarget as Node)) return;
            setIsOpen(false);
            onBlur?.();
          }}>
            <div
              ref={controlRef}
              className={cn('kwf-multiselect-control', isOpen && 'kwf-multiselect-focused', disabled && 'kwf-disabled', error && 'kwf-error')}
              onClick={() => {
                open();
                inputRef.current?.focus();
              }}
            >
              <div className="kwf-multiselect-values">
                {selected.map((v, i) => (
                  <span key={i} className={cn('kwf-multiselect-chip', `kwf-chip-${chipVariant}`)}>
                    {labelOf(v)}
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          remove(v);
                        }}
                        className="kwf-multiselect-chip-remove"
                        aria-label={`${t('ui.remove', 'Remove')} ${labelOf(v)}`}
                      >
                        <CloseIcon className="w-3 h-3" />
                      </button>
                    ) : null}
                  </span>
                ))}
                {searchable ? (
                  <input
                    ref={inputRef}
                    id={a11y.inputId}
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setActive(-1);
                      open();
                    }}
                    onFocus={open}
                    disabled={disabled}
                    readOnly={readOnly}
                    autoComplete="off"
                    aria-autocomplete="list"
                    placeholder={selected.length === 0 ? emptyText : ''}
                    className="kwf-multiselect-input"
                    {...comboProps}
                  />
                ) : (
                  <div
                    id={a11y.inputId}
                    tabIndex={disabled ? -1 : 0}
                    className="kwf-multiselect-input outline-none"
                    {...comboProps}
                  >
                    {selected.length === 0 ? <span className="kwf-multiselect-placeholder">{emptyText}</span> : null}
                  </div>
                )}
              </div>
              <div className="kwf-multiselect-actions">
                {clearable && selected.length > 0 && canEdit ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChange([]);
                    }}
                    className="kwf-multiselect-clear"
                    aria-label={t('ui.clearAll', 'Clear all')}
                  >
                    <CloseIcon className="w-3.5 h-3.5" />
                  </button>
                ) : null}
                <ChevronDownIcon className={cn('kwf-multiselect-arrow w-4 h-4', isOpen && 'kwf-open')} />
              </div>
            </div>

            {isOpen ? (
              // Its focus events reach the container's onBlur through the portal.
              <Floating ref={dropdownRef} anchor={controlRef}>
                <div className="kwf-multiselect-dropdown">
                  {showSelectAll && resolved.length > 0 ? (
                    <div className="kwf-multiselect-select-all">
                      <button type="button" onClick={selectAll} className="kwf-multiselect-select-all-btn">
                        {t('ui.selectAll', 'Select all')}
                      </button>
                      <button type="button" onClick={clearAll} className="kwf-multiselect-clear-all-btn">
                        {t('ui.clearAll', 'Clear all')}
                      </button>
                    </div>
                  ) : null}
                  <ul
                    id={listboxId}
                    role="listbox"
                    aria-multiselectable="true"
                    aria-labelledby={a11y.labelId}
                    className="kwf-multiselect-options"
                  >
                    {loading ? (
                      <li className="kwf-multiselect-empty" role="presentation">
                        {t('ui.loadingOptions', 'Loading options…')}
                      </li>
                    ) : null}
                    {filtered.map((opt, index) => {
                      const on = isSelected(opt.value);
                      const blocked = !on && Boolean(max) && selected.length >= (max ?? 0);
                      return (
                        <li
                          key={index}
                          id={optionId(index)}
                          role="option"
                          aria-selected={on}
                          aria-disabled={opt.disabled || blocked || undefined}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => toggle(opt)}
                          onMouseEnter={() => setActive(index)}
                          className={cn(
                            'kwf-multiselect-option',
                            on && 'kwf-selected',
                            active === index && 'kwf-active',
                            (opt.disabled || blocked) && 'kwf-disabled'
                          )}
                        >
                          <span className={cn('kwf-multiselect-option-checkbox', on && 'kwf-on')} aria-hidden="true">
                            {on ? (
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="w-3 h-3">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            ) : null}
                          </span>
                          <span className="kwf-multiselect-option-label">{opt.label}</span>
                        </li>
                      );
                    })}
                    {!loading && filtered.length === 0 ? (
                      <li className="kwf-multiselect-empty" role="presentation">
                        {t('common.noResults', 'No results found')}
                      </li>
                    ) : null}
                  </ul>
                  {max ? (
                    <div className="kwf-multiselect-footer" aria-live="polite">
                      {selected.length} / {max}
                    </div>
                  ) : null}
                </div>
              </Floating>
            ) : null}
          </div>
        );
      }}
    </FieldWrapper>
  );
}

export default MultiSelectField;

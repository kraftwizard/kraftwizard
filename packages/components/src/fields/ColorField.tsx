import React, { useState, useRef, useEffect } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useEditable, useT } from '@kraftwizard/forms-core';
import { FieldWrapper } from '../internal/FieldWrapper';
import { Floating } from '../internal/Floating';
import { cn } from '../utils';

const DEFAULT_PRESET_COLORS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
  '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
  '#F8B500', '#00CED1', '#FF69B4', '#32CD32', '#FF4500',
  '#000000', '#333333', '#666666', '#999999', '#CCCCCC',
  '#FFFFFF',
];

const HEX_RE = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

/** Expand `#abc` to `#aabbcc` and parse to channel values. */
function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  if (!HEX_RE.test(hex)) return null;
  const raw = hex.slice(1);
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function rgbToHsl({ r, g, b }: { r: number; g: number; b: number }) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) return { h: 0, s: 0, l };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;

  return { h, s, l };
}

/**
 * Emit a hex colour in the notation the schema asked for. The picker always
 * works in hex internally, since `<input type="color">` only speaks hex.
 */
function formatColor(hex: string, format: 'hex' | 'rgb' | 'hsl'): string {
  if (format === 'hex') return hex;
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  if (format === 'rgb') return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
  const { h, s, l } = rgbToHsl(rgb);
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

const toHexByte = (n: number) => Math.round(Math.min(Math.max(n, 0), 255)).toString(16).padStart(2, '0');

/** HSL (hue in degrees, saturation and lightness 0–100) as hex. */
function hslToHex(h: number, s: number, l: number): string {
  const sn = Math.min(Math.max(s, 0), 100) / 100;
  const ln = Math.min(Math.max(l, 0), 100) / 100;
  const k = (n: number) => (n + (((h % 360) + 360) % 360) / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return `#${[f(0), f(8), f(4)].map((c) => toHexByte(c * 255)).join('')}`;
}

/**
 * A colour in any notation the field accepts — `#abc`, `#aabbcc`,
 * `rgb(…)`, `hsl(…)`, with commas or spaces — as hex, or `null`. There was
 * no `hsl` parser, so an hsl value showed a black swatch, and typed `rgb` or
 * `hsl` was never saved.
 */
function parseColor(value: unknown): string | null {
  // Only text is a colour; a number or object from JSON is none.
  const text = typeof value === 'string' ? value.trim() : '';
  if (HEX_RE.test(text)) return text;
  const fn = /^(rgba?|hsla?)\(\s*([-\d.]+)(?:deg)?\s*[,\s]\s*([-\d.]+)(%?)\s*[,\s]\s*([-\d.]+)(%?)\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/i.exec(text);
  if (!fn) return null;
  const [, kind, a, b, bPct, c, cPct] = fn;
  const [x, y, z] = [a, b, c].map(Number);
  if ([x, y, z].some((n) => Number.isNaN(n))) return null;
  if (kind.toLowerCase().startsWith('hsl')) return hslToHex(x, y, z);
  const channel = (n: number, pct: string) => (pct ? (n / 100) * 255 : n);
  return `#${[toHexByte(x), toHexByte(channel(y, bPct)), toHexByte(channel(z, cPct))].join('')}`;
}

/**
 * ColorField - Color picker with presets and custom input.
 *
 * Options come from `field.props` (see `ColorProps` in @kraftwizard/forms-core).
 */
export function ColorField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
}: FieldComponentProps<string, 'color'>) {
  const {
    showInput = true,
    presetColors = DEFAULT_PRESET_COLORS,
    format = 'hex',
    placeholder,
  } = field.props ?? {};
  const { canEdit } = useEditable({ disabled, readOnly });
  const t = useT();

  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState(value ?? '');
  const containerRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  // The picker floats outside the field (FLD-23): a press on it is inside.
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInputValue(value ?? '');
  }, [value]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!containerRef.current?.contains(target) && !pickerRef.current?.contains(target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const commit = (hex: string) => {
    if (!canEdit) return;
    setInputValue(hex);
    onChange(formatColor(hex, format));
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEdit) return;
    const next = e.target.value;
    setInputValue(next);
    // Saved once the text reads as a colour, in the field's own notation;
    // cleared, it is no colour.
    const hex = parseColor(next);
    if (hex) onChange(formatColor(hex, format));
    else if (next.trim() === '') onChange('');
  };

  // No colour yet shows an empty swatch: the default was black, so a
  // required colour could never be missing.
  const parsed = parseColor(inputValue);
  const swatchHex = parsed ?? '#000000';

  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="kwf-color-field">
      {(a11y) => (
        <div
          ref={containerRef}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && isOpen) {
              e.stopPropagation();
              setIsOpen(false);
            }
          }}
        >
          {/* The swatch button and the text input are siblings. They were
              previously nested (input inside button), which is invalid HTML
              and made typing toggle the dropdown. */}
          <div ref={anchorRef} className="kwf-color-input-wrapper">
            <button
              type="button"
              className={cn('kwf-color-swatch-btn', disabled && 'kwf-disabled', error && 'kwf-error')}
              onClick={() => canEdit && setIsOpen(!isOpen)}
              disabled={disabled}
              // A button takes no aria-readonly; read-only, it does nothing.
              aria-disabled={!canEdit || undefined}
              aria-haspopup="dialog"
              aria-expanded={isOpen}
              // Without the text input the swatch is the field's control, so
              // the label names it; it named nothing.
              {...(showInput
                ? { 'aria-label': t('ui.chooseColour', `Choose colour. Current value ${inputValue || 'none'}`, { value: inputValue || t('ui.noColour', 'none') }) }
                : {
                    id: a11y.inputId,
                    'aria-labelledby': `${a11y.labelId} ${a11y.inputId}-value`,
                    'aria-invalid': a11y.inputProps['aria-invalid'],
                    'aria-describedby': a11y.inputProps['aria-describedby'],
                  })}
            >
              <span className="kwf-color-swatch" style={{ backgroundColor: parsed ?? 'transparent' }} />
              {showInput ? null : (
                <span id={`${a11y.inputId}-value`} className="kwf-sr-only">
                  {inputValue || t('ui.noColour', 'none')}
                </span>
              )}
            </button>

            {showInput && (
              <input
                {...a11y.inputProps}
                type="text"
                value={inputValue}
                onChange={handleTextChange}
                onBlur={onBlur}
                className="kwf-color-text-input"
                placeholder={(placeholder as string | undefined) ?? '#000000'}
                spellCheck={false}
              />
            )}
          </div>

          {isOpen && (
            <Floating ref={pickerRef} anchor={anchorRef} matchWidth={false} preferredHeight={200}>
              <div className="kwf-color-dropdown" role="dialog" aria-label={t('ui.colourPicker', 'Colour picker')}>
                <div className="kwf-color-presets">
                  {presetColors.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className={cn(
                        'kwf-color-preset',
                        swatchHex.toLowerCase() === color.toLowerCase() && 'kwf-color-preset-active'
                      )}
                      style={{ backgroundColor: color }}
                      onClick={() => commit(color)}
                      title={color}
                      aria-label={color}
                      aria-pressed={swatchHex.toLowerCase() === color.toLowerCase()}
                    />
                  ))}
                </div>
                <div className="kwf-color-custom">
                  <input
                    type="color"
                    value={swatchHex}
                    onChange={(e) => commit(e.target.value)}
                    className="kwf-color-picker-large"
                    aria-label={t('ui.customColour', 'Custom colour')}
                  />
                </div>
              </div>
            </Floating>
          )}
        </div>
      )}
    </FieldWrapper>
  );
}

export default ColorField;

import { forwardRef, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useT } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

/**
 * The most bytes a QR code holds at each error-correction level (version 40,
 * byte mode). Digits and capitals pack tighter, so this errs short.
 */
const CAPACITY = { L: 2953, M: 2331, Q: 1663, H: 1273 } as const;

/** The UTF-8 length of `text`: what the encoder counts. */
const byteLength = (text: string) => new TextEncoder().encode(text).length;

/**
 * QRCodeField — type text or a URL and see its QR code, with a PNG download.
 *
 * Options: `size` (pixels), `level` (error correction L/M/Q/H), `fgColor`,
 * `bgColor`, `includeMargin`. The empty-state placeholder follows the theme
 * (it was hard-coded light grey, glaring in a dark theme).
 *
 * A value longer than the code can hold is explained in place of the code.
 * The encoder throws on it during render, so pasting a long vCard or URL
 * took the whole form down — and, behind an error boundary, still replaced
 * this field, input and all, with nowhere to shorten the value.
 */
export const QRCodeField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<string, 'qrcode'>>(
  function QRCodeField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const displayRef = useRef<HTMLDivElement>(null);
    const t = useT();
    const {
      placeholder = t('ui.qrText', 'Enter text or URL…'),
      size = 128,
      bgColor = '#ffffff',
      fgColor = '#000000',
      level = 'M',
      includeMargin = true,
      downloadable = true,
    } = field.props || {};
    const px = Math.min(Math.max(Number(size) || 128, 64), 512);
    const qrValue = typeof value === 'string' ? value : '';
    const qrLevel = (['L', 'M', 'Q', 'H'].includes(level as string) ? level : 'M') as keyof typeof CAPACITY;
    const bytes = qrValue ? byteLength(qrValue) : 0;
    const tooLong = bytes > CAPACITY[qrLevel];

    const download = () => {
      const svg = displayRef.current?.querySelector('svg');
      if (!svg) return;
      const data = new XMLSerializer().serializeToString(svg);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        canvas.getContext('2d')?.drawImage(img, 0, 0);
        const link = document.createElement('a');
        link.download = `qrcode-${Date.now()}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      };
      // `btoa` only takes Latin-1; encode first so any text survives.
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(data)}`;
    };

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="kwf-qrcode-field">
        {(a11y) => (
          <div className="kwf-qrcode-container">
            <div ref={displayRef} className="kwf-qrcode-display">
              {tooLong ? (
                <div className="kwf-qrcode-placeholder kwf-qrcode-too-long" style={{ width: px, minHeight: px }} role="status">
                  Too long for a QR code: {bytes.toLocaleString()} of {CAPACITY[qrLevel].toLocaleString()} bytes.
                </div>
              ) : qrValue ? (
                <QRCodeSVG
                  value={qrValue}
                  size={px}
                  bgColor={bgColor as string}
                  fgColor={fgColor as string}
                  level={qrLevel}
                  includeMargin={Boolean(includeMargin)}
                  className={cn('kwf-qrcode-svg', error && 'kwf-error')}
                  role="img"
                  aria-label={`QR code: ${qrValue}`}
                />
              ) : (
                <div className="kwf-qrcode-placeholder" style={{ width: px, height: px }} aria-hidden="true">
                  QR
                </div>
              )}
            </div>
            <div className="kwf-qrcode-input-wrapper">
              <input
                ref={ref}
                type="text"
                {...a11y.inputProps}
                value={qrValue}
                onChange={(e) => onChange(e.target.value)}
                onBlur={onBlur}
                placeholder={placeholder as string}
                className={cn('kwf-input', error && 'kwf-input-error')}
              />
              {downloadable && qrValue && !tooLong ? (
                <button type="button" onClick={download} className="kwf-qrcode-download-btn" aria-label={t('ui.downloadQr', 'Download QR code')}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
                  </svg>
                </button>
              ) : null}
            </div>
          </div>
        )}
      </FieldWrapper>
    );
  }
);

export default QRCodeField;

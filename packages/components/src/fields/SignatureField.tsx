import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useIsomorphicLayoutEffect } from '../internal/useIsomorphicLayoutEffect';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useEditable, useT } from '@kraftwizard/forms-core';
import { FieldWrapper } from '../internal/FieldWrapper';
import { cn } from '../utils';

/**
 * SignatureField - Canvas-based signature capture.
 *
 * A canvas cannot be operated by keyboard, so `props.allowTypedSignature`
 * (on by default) offers a text alternative that renders the typed name into
 * the same data URL. Without it the field is unusable without a pointer.
 *
 * The bitmap matches the screen's pixel density (up to 3×) and drawing is in
 * CSS pixels through a transform: at one bitmap pixel per CSS pixel, strokes
 * on a phone or a Retina screen were drawn at half or a third of the
 * resolution and blown up. A stored value from any screen is drawn into the
 * same logical area.
 */
const densityOf = () => Math.min(Math.max(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, 1), 3);

export function SignatureField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
}: FieldComponentProps<string, 'signature'>) {
  // Read-only was ignored: a signed, read-only form could be drawn over or
  // cleared.
  const { canEdit, editableProps } = useEditable({ disabled, readOnly });
  const t = useT();
  const {
    canvasWidth = 400,
    canvasHeight = 150,
    penColor,
    penWidth = 2,
    backgroundColor,
    allowTypedSignature = true,
  } = field.props ?? {};

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const lastPos = useRef({ x: 0, y: 0 });
  const [typed, setTyped] = useState('');
  // Whether the pen has drawn anything this press. A press that never moved
  // used to save the blank canvas: a tap passed `required` as a signature.
  const inked = useRef(false);
  // The value this field last produced, so a value from anywhere else — a
  // reset, a repeater row moving, a draft loaded late — is drawn, and the
  // field's own strokes are not redrawn over themselves.
  const lastEmitted = useRef<unknown>(undefined);
  // Bitmap pixels per CSS pixel. 1 for the server render, so the markup the
  // browser hydrates matches; set from the screen before the first paint.
  const [ratio, setRatio] = useState(1);
  useIsomorphicLayoutEffect(() => setRatio(densityOf()), []);
  // The ratio the canvas was last drawn at: resizing the bitmap clears it.
  const drawnAt = useRef<number | undefined>(undefined);

  /** The canvas's context, drawing in CSS pixels. Resizing resets the transform. */
  const context = (canvas: HTMLCanvasElement | null) => {
    const ctx = canvas?.getContext('2d');
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    return ctx ?? null;
  };

  const emit = (next: string) => {
    lastEmitted.current = next;
    onChange(next);
  };

  /**
   * Paper and ink. Explicit props win; otherwise the theme's
   * `--kwf-signature-paper` / `--kwf-signature-ink`, defaulting to white and
   * black. The defaults stay light on purpose even in a dark theme: the value
   * is a PNG that gets printed and filed, and pale ink on a transparent or
   * dark ground disappears on paper.
   */
  const colors = (canvas: HTMLCanvasElement) => {
    const css = getComputedStyle(canvas);
    return {
      paper: backgroundColor ?? (css.getPropertyValue('--kwf-signature-paper').trim() || '#ffffff'),
      ink: penColor ?? (css.getPropertyValue('--kwf-signature-ink').trim() || '#000000'),
    };
  };

  const resetCanvas = useCallback(
    (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
      ctx.fillStyle = colors(canvas).paper;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [backgroundColor, canvasWidth, canvasHeight]
  );

  // Draw the value whenever it is not one this field just produced. It was
  // drawn on mount only: a form reset left the old ink on screen, a repeater
  // row showed another row's signature after a delete, and a value that
  // arrived after mount never appeared.
  useEffect(() => {
    if (value === lastEmitted.current && drawnAt.current === ratio) return;
    lastEmitted.current = value;
    drawnAt.current = ratio;
    const canvas = canvasRef.current;
    const ctx = context(canvas);
    if (!canvas || !ctx) return;

    resetCanvas(ctx, canvas);
    if (!value) setTyped('');

    if (value && typeof value === 'string' && value.startsWith('data:image')) {
      const img = new Image();
      // Into the logical area, whatever density the image was saved at.
      img.onload = () => ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);
      img.src = value;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, resetCanvas, ratio]);

  const posFromEvent = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    // In CSS pixels of the drawing, which may be shown smaller than its size.
    return {
      x: (clientX - rect.left) * (canvasWidth / rect.width),
      y: (clientY - rect.top) * (canvasHeight / rect.height),
    };
  };

  const startDrawing = (pos: { x: number; y: number }) => {
    if (!canEdit) return;
    setIsDrawing(true);
    inked.current = false;
    lastPos.current = pos;
  };

  const draw = (pos: { x: number; y: number }) => {
    if (!isDrawing || !canEdit) return;
    const ctx = context(canvasRef.current);
    if (!ctx) return;

    ctx.beginPath();
    ctx.strokeStyle = colors(canvasRef.current!).ink;
    ctx.lineWidth = penWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.moveTo(lastPos.current.x, lastPos.current.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    inked.current = true;

    lastPos.current = pos;
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas && inked.current) emit(canvas.toDataURL('image/png'));
    onBlur?.();
  };

  const clearSignature = () => {
    if (!canEdit) return;
    const canvas = canvasRef.current;
    const ctx = context(canvas);
    if (!canvas || !ctx) return;
    resetCanvas(ctx, canvas);
    setTyped('');
    emit('');
  };

  /** Render a typed name onto the canvas so both paths produce one value. */
  const commitTyped = (name: string) => {
    if (!canEdit) return;
    setTyped(name);
    const canvas = canvasRef.current;
    const ctx = context(canvas);
    if (!canvas || !ctx) return;

    resetCanvas(ctx, canvas);
    if (!name.trim()) {
      emit('');
      return;
    }
    ctx.fillStyle = colors(canvas).ink;
    ctx.font = `italic ${Math.round(canvasHeight / 3)}px "Segoe Script", "Brush Script MT", cursive`;
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 16, canvasHeight / 2);
    emit(canvas.toDataURL('image/png'));
  };

  return (
    <FieldWrapper
      field={field}
      error={error}
      disabled={disabled}
      readOnly={readOnly}
      className="kwf-signature-field"
      asGroup
    >
      {(a11y) => (
        <div
          role="group"
          aria-labelledby={`${a11y.inputId}-label`}
          aria-invalid={a11y.inputProps['aria-invalid']}
          aria-errormessage={a11y.inputProps['aria-errormessage']}
          aria-describedby={a11y.inputProps['aria-describedby']}
          // No aria-readonly here: a group or a table does not take it.
          aria-disabled={editableProps['aria-disabled']}
        >
          <div className="kwf-signature-canvas-wrapper">
            <canvas
              ref={canvasRef}
              width={Math.round(canvasWidth * ratio)}
              height={Math.round(canvasHeight * ratio)}
              className={cn(
                'kwf-signature-canvas',
                !canEdit && 'kwf-disabled',
                error && 'kwf-error'
              )}
              // Natural size, shrinking only when the column is narrower. It
              // used to stretch to the full column: a 400×150 bitmap drawn
              // 700px wide was blurry and 260px tall.
              style={{
                width: '100%',
                maxWidth: canvasWidth,
                aspectRatio: `${canvasWidth} / ${canvasHeight}`,
                touchAction: 'none',
              }}
              aria-label={t('ui.signatureArea', 'Signature drawing area. Use the text field below to sign with a keyboard.')}
              // Pointer Events: mouse, touch and pen through one path, the
              // pointer captured so a stroke leaving the canvas still ends.
              onPointerDown={(e: React.PointerEvent<HTMLCanvasElement>) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                startDrawing(posFromEvent(e.clientX, e.clientY));
              }}
              onPointerMove={(e) => draw(posFromEvent(e.clientX, e.clientY))}
              onPointerUp={stopDrawing}
              onPointerCancel={stopDrawing}
            />
          </div>

          {allowTypedSignature && (
            <div className="kwf-signature-typed">
              <label htmlFor={`${a11y.inputId}-typed`} className="kwf-helper-text">
                {t('signature.typeName', 'Or type your name')}
              </label>
              <input
                id={`${a11y.inputId}-typed`}
                name={a11y.inputProps.name}
                type="text"
                value={typed}
                onChange={(e) => commitTyped(e.target.value)}
                onBlur={onBlur}
                disabled={disabled}
                readOnly={readOnly}
                className="kwf-input"
                autoComplete="name"
              />
            </div>
          )}

          <div className="kwf-signature-actions">
            <button
              type="button"
              onClick={clearSignature}
              disabled={!canEdit}
              className="kwf-signature-clear-btn"
            >
              {t('ui.clear', 'Clear')}
            </button>
          </div>
        </div>
      )}
    </FieldWrapper>
  );
}

export default SignatureField;

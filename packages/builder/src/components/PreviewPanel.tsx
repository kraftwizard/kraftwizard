import React, { useContext, useEffect, useId, useRef, useState } from 'react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { KraftFormProvider, FormRenderer, getTextDirection, hasExpressionEvaluator, setExpressionEvaluator, useKraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { cn } from '../utils';
import { deviceDimensions, useBuilderState } from '../store';
import { useModal } from './useModal';
import { HostUiContext } from '../hostUi';
import { Layer } from './Layer';
import { useT } from '../i18n';

/**
 * PreviewPanel - Interactive preview inside the builder.
 *
 * This file used to be ~1,360 lines: a second, independent renderer with its
 * own condition evaluator, its own validator, its own row-grouping, and a
 * ~900-line `switch (field.type)`. It has been replaced by the real
 * `KraftFormProvider` + `FormRenderer` from `@kraftwizard/forms-core`, which is the
 * whole point — the preview is now a literal instance of the published
 * library, so what a user sees here is what their users get.
 *
 * Only the preview *chrome* lives here now: the overlay, the device frame,
 * and the footer actions.
 */

// The renderer resolves field types through the registry, so the built-in
// components must be registered before a preview renders. Idempotent.
registerAllComponents();

export interface PreviewPanelProps {
  schema: FormSchema;
  onClose: () => void;
  /** Light or dark for the form; left unset it follows the device. */
  colorScheme?: 'light' | 'dark';
}

const DEVICES = [
  { key: 'desktop', label: 'device.desktop' },
  { key: 'tablet', label: 'device.tablet' },
  { key: 'mobile', label: 'device.mobile' },
] as const;

const DEVICE_ICONS: Record<string, React.ReactNode> = {
  desktop: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  tablet: (
    <>
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <path d="M12 18h.01" />
    </>
  ),
  mobile: (
    <>
      <rect x="5" y="2" width="14" height="20" rx="2" />
      <path d="M12 18h.01" />
    </>
  ),
};

/**
 * Footer actions. Rendered inside the provider so it can drive the real store
 * rather than keeping a parallel copy of the form state.
 */
function PreviewFooter({
  schema,
  compact,
}: {
  schema: FormSchema;
  compact: boolean;
}) {
  const { submit, reset, isSubmitting, values } = useKraftForm();
  const [exportFailed, setExportFailed] = useState(false);
  const t = useT();

  return (
    <div
      className={cn(
        'shrink-0 flex justify-between items-center gap-2 border-t border-kwf-border',
        compact ? 'p-3' : 'p-4'
      )}
    >
      <button
        type="button"
        onClick={async () => {
          setExportFailed(false);
          // Loaded on demand — jsPDF is ~350 kB and most previews never export.
          // A chunk that fails to load (the network dropped, a deploy replaced
          // it) used to reject unhandled, and the button did nothing.
          let exporter: typeof import('../utils/pdfExport');
          try {
            exporter = await import('../utils/pdfExport');
          } catch {
            setExportFailed(true);
            return;
          }
          // What was entered in the preview, not the empty form.
          exporter.downloadFormAsPDF(schema, {
            title: schema.title || t('pdf.untitled'),
            includeDescription: true,
            values,
          });
        }}
        className={cn(
          'kwf-button kwf-button-secondary flex items-center gap-2',
          compact && 'text-sm px-3 py-1.5'
        )}
        title={t('preview.exportTip')}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="w-4 h-4"
          aria-hidden="true"
        >
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
        <span>{t('preview.export')}</span>
      </button>
      {exportFailed ? (
        <p role="alert" className="text-xs text-kwf-error-text">
          {t('pdf.failed')}
        </p>
      ) : null}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => reset()}
          className={cn('kwf-button kwf-button-secondary', compact && 'text-sm px-3 py-1.5')}
        >
          {t('preview.reset')}
        </button>
        <button
          type="button"
          onClick={() => void submit()}
          disabled={isSubmitting}
          className={cn('kwf-button kwf-button-primary', compact && 'text-sm px-3 py-1.5')}
        >
          {isSubmitting ? t('preview.submitting') : t('preview.submit')}
        </button>
      </div>
    </div>
  );
}

/**
 * Computed fields need an evaluator, which core doesn't carry: without one
 * they sat empty in Preview, as if the formula were wrong. Loaded when
 * Preview opens, unless the host installed its own. True once it's there, so
 * the form is rebuilt with it.
 */
function useExpressionEvaluator(): boolean {
  const [ready, setReady] = useState(hasExpressionEvaluator);
  useEffect(() => {
    if (ready) return;
    let live = true;
    void import('@kraftwizard/expressions').then(({ evaluateExpression }) => {
      if (!hasExpressionEvaluator()) setExpressionEvaluator(evaluateExpression);
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, [ready]);
  return ready;
}

export function PreviewPanel({ schema, onClose, colorScheme }: PreviewPanelProps) {
  const hostScheme = useContext(HostUiContext).colorScheme;
  const scheme = colorScheme ?? hostScheme;
  const { deviceView, setDeviceView } = useBuilderState('deviceView', 'setDeviceView');
  const evaluator = useExpressionEvaluator();
  const [submission, setSubmission] = useState<Record<string, unknown> | null>(null);
  const t = useT();
  const pressEsc = t('preview.pressEsc').split('{key}');

  const currentDevice = deviceDimensions[deviceView];
  const compact = deviceView === 'mobile';

  // A modal: it covers the designer, so focus goes in, stays in, and
  // returns to the Preview button. It had no dialog role, no focus move and
  // no way back.
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onKeyDown = useModal(true, panelRef, onClose);

  const previewStyle: React.CSSProperties =
    deviceView === 'desktop'
      ? { width: '100%', maxWidth: `${currentDevice.width}px` }
      : { width: `${currentDevice.width}px` };

  return (
    <Layer>
      <div ref={panelRef} className="kwf-builder-preview" tabIndex={-1} onKeyDown={onKeyDown} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        {/* Preview Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[var(--kwfb-bg-primary)] border-b border-[var(--kwfb-border)]">
          <div className="flex items-center gap-4">
            <h2 id={titleId} className="text-base font-semibold text-[var(--kwfb-text-primary)]">{t('preview.title')}</h2>
            <span className="text-xs text-[var(--kwfb-text-muted)] bg-[var(--kwfb-bg-secondary)] px-2 py-1 rounded">
              {t('preview.device', { device: t(DEVICES.find((d) => d.key === deviceView)?.label ?? 'device.desktop'), width: currentDevice.width })}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div
              // `border` sets no style without a reset: the outline wasn't drawn.
              className="flex items-center gap-1 border border-solid border-[var(--kwfb-border)] rounded p-0.5 bg-[var(--kwfb-bg-secondary)]"
              role="group"
              aria-label={t('preview.devices')}
            >
              {DEVICES.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDeviceView(key)}
                  aria-pressed={deviceView === key}
                  className={cn(
                    // No border and no background but its own: the browser's
                    // grey, raised button showed through.
                    'p-1.5 rounded border-0 transition-colors',
                    deviceView === key
                      ? 'bg-[var(--kwfb-accent)] text-white'
                      : 'bg-transparent text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-text-primary)] hover:bg-[var(--kwfb-bg-hover)]'
                  )}
                  title={t('preview.deviceTip', { device: t(label) })}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="w-4 h-4"
                    aria-hidden="true"
                  >
                    {DEVICE_ICONS[key]}
                  </svg>
                  <span className="sr-only">{t('preview.deviceButton', { device: t(label) })}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={t('preview.close')}
              className="p-2 border-0 bg-transparent hover:bg-[var(--kwfb-bg-hover)] rounded transition-colors text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-text-primary)]"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="w-5 h-5"
                aria-hidden="true"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Preview Content Area */}
        <div
          className="flex-1 min-h-0 overflow-auto p-8 flex justify-center items-start"
          // The form's own direction, whichever way the designer reads.
          dir={schema.settings?.direction ?? getTextDirection(schema.settings?.locale ?? 'en')}
        >
          {/*
            The provider wraps the device frame rather than sitting inside it.

            `KraftFormProvider` renders its own `.kwf-root` element (it carries
            `data-kwf-theme` and the theme's custom properties). Placing it between
            the frame and the scrolling body broke the flex chain: the scroller
            stopped being a flex item of the frame, so its height was unbounded,
            `overflow: auto` never engaged, and a long form rendered *outside* the
            rounded frame on top of the dimmed builder.
          */}
          <KraftFormProvider
            key={`${schema.id}@${schema.version}#${evaluator}`}
            schema={schema}
            handlers={{ onSubmit: (values) => setSubmission(values) }}
            colorScheme={scheme}
            rootClassName="flex min-h-0 w-full justify-center"
          >
            <div
              className={cn(
                'bg-kwf-background border border-kwf-border rounded-lg flex flex-col transition-all duration-300 shadow-2xl overflow-hidden',
                compact && 'rounded-3xl',
                deviceView === 'tablet' && 'rounded-2xl'
              )}
              style={{
                ...previewStyle,
                // Desktop previews a real page: the frame grows with the form
                // and the stage around it scrolls. A device frame previews a
                // fixed viewport, so it caps at the device height and scrolls
                // inside itself — which is what a phone actually does.
                maxHeight: deviceView === 'desktop' ? 'none' : `${currentDevice.height}px`,
                minHeight: deviceView === 'desktop' ? 'auto' : '400px',
              }}
            >
            {/* Form Header */}
            <div className={cn('shrink-0 p-4 border-b border-kwf-border', compact && 'p-3')}>
              <h3
                className={cn(
                  'font-semibold text-kwf-text',
                  compact ? 'text-base' : 'text-lg'
                )}
              >
                {schema.title || t('preview.title')}
              </h3>
              {schema.description && (
                <p
                  className={cn(
                    'text-kwf-text-secondary mt-1',
                    compact ? 'text-xs' : 'text-sm'
                  )}
                >
                  {schema.description}
                </p>
              )}
            </div>

            {/*
              The published renderer, driven by the published store. Conditional
              logic, validation, default values and row layout all come from
              @kraftwizard/forms-core rather than being reimplemented here.
              `key` remounts the provider when the schema identity changes.
            */}
              {/* `min-h-0` is required: a flex item's default `min-height: auto`
                  refuses to shrink below its content, which silently defeats
                  `overflow: auto` on a scrolling child. */}
              <div className={cn('flex-1 min-h-0 overflow-auto', compact ? 'p-3' : 'p-6')}>
                <FormRenderer className={cn('kwf-form space-y-4', compact && 'space-y-3')} />

                {submission && (
                  <div className="mt-4 rounded border border-kwf-success bg-[var(--kwf-success-light,#e8f5e9)] p-3">
                    <p className="text-sm font-medium text-kwf-text">{t('preview.submitted')}</p>
                    <pre className="mt-2 overflow-auto text-xs text-kwf-text-secondary">
                      {JSON.stringify(submission, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              <PreviewFooter schema={schema} compact={compact} />
            </div>
          </KraftFormProvider>
        </div>

        {/* Preview Footer Info */}
        <div className="px-4 py-2 bg-[var(--kwfb-bg-primary)] border-t border-[var(--kwfb-border)] flex items-center justify-between">
          <span className="text-xs text-[var(--kwfb-text-muted)]">
            {t.n('preview.fields', schema.fields.length)}
          </span>
          <div className="flex items-center gap-4 text-xs text-[var(--kwfb-text-muted)]">
            <span>
              {pressEsc[0]}
              <kbd className="px-1.5 py-0.5 bg-[var(--kwfb-bg-secondary)] rounded text-[var(--kwfb-text-secondary)]">
                {t('preview.esc')}
              </kbd>
              {pressEsc[1]}
            </span>
          </div>
        </div>
      </div>
    </Layer>
  );
}

export default PreviewPanel;

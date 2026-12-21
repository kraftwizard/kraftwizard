import { useContext, useEffect, useId, useRef, useState } from 'react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { getAvailableLocales } from '@kraftwizard/forms-core';
import { useBuilderStore, useBuilderStoreApi, useBuilderState } from '../store';
import { cn } from '../utils';
import { ConfirmDialog, Dialog } from './Dialog';
import { BrandingContext } from '../license/LicenseContext';
import { languageOf, useT, type Translate } from '../i18n';
import { HostUiContext } from '../hostUi';

/**
 * The builder's action bar.
 *
 * ### Responsive behaviour
 *
 * The bar is laid out against the *builder's* width (supplied by FormBuilder,
 * which measures its own root), not the viewport, because the builder is
 * embedded in other people's pages. At 768px the old bar needed 883px: its
 * labelled buttons wrapped onto three lines inside a 40px bar and the code
 * view and language picker were pushed off-screen, unreachable.
 *
 * - `wide`    — everything, with labels.
 * - `compact` — secondary actions become icon-only (still named for screen
 *               readers and on hover).
 * - `narrow`  — secondary actions move into a "More" menu.
 *
 * Colour accents come from `.kwf-toolbar-*` classes in builder.css rather than
 * Tailwind literals, so they follow the theme.
 */
export type ToolbarLayout = 'wide' | 'compact' | 'narrow';

export interface ToolbarProps {
  className?: string;
  /** Called when the user saves. Without it, Save just flushes the local draft. */
  /** May return a promise: the toolbar says "Saving…", then "Saved" or that it failed. */
  onSave?: (schema: FormSchema) => void | Promise<unknown>;
  /** Open the generated-code panel. */
  onViewCode?: () => void;
  /** Open the JSON editor; without it the toolbar offers none. */
  onEditJson?: () => void;
  /** Toggle the palette drawer. */
  onToggleLeftDrawer?: () => void;
  /** Toggle the inspector drawer. */
  onToggleRightDrawer?: () => void;
  layout?: ToolbarLayout;
  leftDrawerOpen?: boolean;
  rightDrawerOpen?: boolean;
}

const ICONS = {
  drawerL: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  download: (
    <>
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </>
  ),
  save: (
    <>
      <path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </>
  ),
  undo: (
    <>
      <path d="M3 7v6h6" />
      <path d="M21 17a9 9 0 00-9-9 9 9 0 00-6 2.3L3 13" />
    </>
  ),
  redo: (
    <>
      <path d="M21 7v6h-6" />
      <path d="M3 17a9 9 0 019-9 9 9 0 016 2.3l3 2.7" />
    </>
  ),
  pdf: (
    <>
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </>
  ),
  drawerR: (
    <>
      <path d="M4 6h10M4 12h16M4 18h7" />
      <circle cx="18" cy="6" r="2" />
    </>
  ),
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
  braces: <path d="M8 3H7a2 2 0 00-2 2v5a2 2 0 01-2 2 2 2 0 012 2v5a2 2 0 002 2h1M16 3h1a2 2 0 012 2v5a2 2 0 002 2 2 2 0 00-2 2v5a2 2 0 01-2 2h-1" />,
  code: (
    <>
      <polyline points="16 18 22 12 16 6" />
      <polyline points="8 6 2 12 8 18" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </>
  ),
  paste: (
    <>
      <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
      <rect x="8" y="2" width="8" height="4" rx="1" />
    </>
  ),
  clear: (
    <>
      <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </>
  ),
  preview: <polygon points="5 3 19 12 5 21 5 3" />,
} as const;

type IconName = keyof typeof ICONS;

function Icon({ name, className = 'w-4 h-4' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}

/**
 * The form languages to offer: those core has registered (`registerLocale`),
 * each by its language where only one locale has it (`en`, as the picker
 * always wrote), else by its whole tag. It offered EN, ES and FR whatever
 * the host had registered. A form already in a language the list lacks
 * keeps it, offered as written.
 */
function formLocales(declared: string): { options: Array<{ value: string; label: string; name: string }>; value: string } {
  const registered = getAvailableLocales();
  const count = new Map<string, number>();
  for (const { code } of registered) count.set(languageOf(code), (count.get(languageOf(code)) ?? 0) + 1);
  const options = registered.map(({ code, name }) => {
    const value = count.get(languageOf(code)) === 1 ? languageOf(code) : code;
    return { value, label: value.toUpperCase(), name };
  });
  const value =
    options.find((o) => o.value === declared)?.value ??
    options.find((o) => o.value.toLowerCase() === declared.toLowerCase())?.value ??
    options.find((o) => o.value === languageOf(declared))?.value;
  if (value) return { options, value };
  return { options: [...options, { value: declared, label: declared.toUpperCase(), name: declared }], value: declared };
}

const DEVICES = [
  { view: 'desktop', label: 'tb.desktop', icon: 'desktop' },
  { view: 'tablet', label: 'tb.tablet', icon: 'tablet' },
  { view: 'mobile', label: 'tb.mobile', icon: 'mobile' },
] as const;

export function Toolbar({
  className,
  onSave,
  onViewCode,
  onEditJson,
  onToggleLeftDrawer,
  onToggleRightDrawer,
  layout = 'wide',
  leftDrawerOpen = false,
  rightDrawerOpen = false,
}: ToolbarProps) {
  // The few parts of the form the toolbar shows; the whole form is read when
  // a button needs it. Subscribed to all of it, the toolbar re-rendered on
  // every keystroke anywhere in the designer.
  const store = useBuilderStoreApi();
  const branded = useContext(BrandingContext);
  const hostSlot = useContext(HostUiContext).slots?.toolbar;
  const version = useBuilderStore((s) => s.schema.version);
  const declaredLocale = useBuilderStore((s) => s.schema.settings?.locale);
  const fieldCount = useBuilderStore((s) => s.schema.fields.length);
  const {
    undo,
    redo,
    canUndo,
    canRedo,
    clearCanvas,
    importSchema,
    exportSchema,
    openPreviewPanel,
    deviceView,
    setDeviceView,
    updateSchema,
    flushDraft,
  } = useBuilderState('undo', 'redo', 'canUndo', 'canRedo', 'clearCanvas', 'importSchema', 'exportSchema', 'openPreviewPanel', 'deviceView', 'setDeviceView', 'updateSchema', 'flushDraft');

  const t = useT();
  const [jsonDialog, setJsonDialog] = useState<null | 'import' | 'export'>(null);
  // Ids of this designer's own: two on a page shared `kwf-json-text`.
  const jsonId = useId();
  const [jsonValue, setJsonValue] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(statusTimer.current), []);

  /** A short-lived message in the status slot, announced politely. */
  const flash = (message: string) => {
    setStatus(message);
    clearTimeout(statusTimer.current);
    statusTimer.current = setTimeout(() => setStatus(null), 2000);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(exportSchema());
      flash(t('tb.jsonCopied'));
    } catch {
      // Clipboard access can be refused (permissions, insecure origin). Fall
      // back to showing the JSON so it can still be copied by hand.
      setJsonValue(exportSchema());
      setJsonDialog('export');
    }
  };

  const openImport = () => {
    setJsonValue('');
    setImportError(null);
    setJsonDialog('import');
  };

  const handleImport = () => {
    try {
      importSchema(jsonValue);
      setJsonDialog(null);
      flash(t('tb.imported'));
    } catch (error) {
      // Shown in the dialog, beside the input it refers to — not in an alert().
      setImportError(importProblem(error, t, branded));
    }
  };

  const openExport = () => {
    setJsonValue(exportSchema());
    setJsonDialog('export');
  };

  const [saving, setSaving] = useState(false);

  /**
   * Save through the host, saying how it went. "Saved" was shown the moment
   * `onSave` was called, so a save that failed — a rejected promise, a throw
   * — still read as saved. Without `onSave` the draft is written now rather
   * than after its debounce, and only claimed when it was.
   */
  const handleSave = async () => {
    if (saving) return;
    if (onSave) {
      setSaving(true);
      clearTimeout(statusTimer.current);
      setStatus(t('tb.saving'));
      // The form as it is now is what gets saved; an edit made while the
      // save runs is not in it, and stays unsaved. "Saved" used to cover it.
      const { schema, revision } = store.getState();
      try {
        await onSave(schema);
        store.getState().markSaved(revision, schema);
        if (store.getState().revision === revision) flash(t('tb.saved'));
        else {
          clearTimeout(statusTimer.current);
          setStatus(t('tb.savedNewer'));
        }
      } catch {
        // Kept on screen until the next action: a failure must not vanish.
        clearTimeout(statusTimer.current);
        setStatus(t('tb.saveFailed'));
      } finally {
        setSaving(false);
      }
      return;
    }
    const { revision } = store.getState();
    if (flushDraft()) {
      store.getState().markSaved(revision);
      flash(t('tb.draftSaved'));
    } else flash(t('tb.draftFailed'));
  };

  // Cmd/Ctrl+S in the designer asks for a save, as this button does.
  const saveRequests = useBuilderStore((s) => s.saveRequests);
  const handledRequests = useRef(saveRequests);
  useEffect(() => {
    if (saveRequests === handledRequests.current) return;
    handledRequests.current = saveRequests;
    void handleSave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveRequests]);

  const handleDownloadJson = () => {
    const blob = new Blob([exportSchema()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${store.getState().schema.id || 'form'}.json`;
    link.click();
    // After the download has started: revoked at once, some browsers cancelled it.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // jsPDF is ~350 kB and most sessions never export. A dynamic import keeps it
  // out of the builder's initial chunk and loads it on the first click.
  const handleExportPDF = async () => {
    let exporter: typeof import('../utils/pdfExport');
    try {
      exporter = await import('../utils/pdfExport');
    } catch {
      // A chunk that fails to load used to reject unhandled: nothing happened.
      flash(t('pdf.failed'));
      return;
    }
    const { schema } = store.getState();
    exporter.downloadFormAsPDF(schema, { title: schema.title || t('pdf.untitled'), includeDescription: true });
  };

  // The form's declared locale. Writing it to the schema means it travels with
  // the form; the renderer reads `settings.locale` when no locale prop is set.
  const languages = formLocales(declaredLocale ?? 'en');
  const setLocale = (value: string) =>
    updateSchema({ settings: { ...store.getState().schema.settings, locale: value } });

  const iconOnly = layout !== 'wide';
  const showLeftToggle = layout !== 'wide';
  const showRightToggle = layout === 'narrow';

  /**
   * A secondary action: labelled when there is room, icon-only when not. A
   * render function, not a component — a component declared in render is a
   * new type every render, so React would remount the buttons each time.
   */
  const renderAction = ({
    icon,
    label,
    onClick,
    tone,
  }: {
    icon: IconName;
    label: string;
    onClick: () => void;
    tone?: 'danger';
  }) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      className={cn('kwf-builder-toolbar-btn', iconOnly && 'kwf-toolbar-icon-btn', tone === 'danger' && 'kwf-toolbar-danger')}
      aria-label={iconOnly ? label : undefined}
      title={label}
    >
      <Icon name={icon} />
      {!iconOnly && <span>{label}</span>}
    </button>
  );

  const secondary = [
    { icon: 'pdf' as const, label: t('tb.exportPdf'), onClick: () => void handleExportPDF() },
    { icon: 'copy' as const, label: t('tb.copyJson'), onClick: () => void handleCopyJson() },
    { icon: 'paste' as const, label: t('tb.importJson'), onClick: openImport },
    { icon: 'code' as const, label: t('tb.viewCode'), onClick: onViewCode ?? openExport },
    ...(onEditJson ? [{ icon: 'braces' as const, label: t('tb.editJson'), onClick: onEditJson }] : []),
    { icon: 'clear' as const, label: t('tb.clear'), onClick: () => setConfirmClear(true), tone: 'danger' as const },
  ];

  return (
    <div className={cn('kwf-builder-toolbar', `kwf-builder-toolbar--${layout}`, className)}>
      <div className="kwf-builder-toolbar-group">
        {showLeftToggle && (
          <button
            type="button"
            onClick={onToggleLeftDrawer}
            className="kwf-builder-toolbar-btn kwf-toolbar-icon-btn"
            aria-label={t('tb.componentsPanel')}
            aria-expanded={leftDrawerOpen}
            title={t('tb.componentsPanel')}
          >
            <Icon name="drawerL" />
          </button>
        )}
        <button
          type="button"
          onClick={handleDownloadJson}
          className="kwf-builder-toolbar-btn kwf-toolbar-icon-btn"
          aria-label={t('tb.download')}
          title={t('tb.downloadTip')}
        >
          <Icon name="download" />
        </button>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="kwf-builder-toolbar-btn kwf-toolbar-icon-btn"
          aria-label={onSave ? t('tb.save') : t('tb.saveDraft')}
          title={onSave ? t('tb.save') : t('tb.saveDraftTip')}
        >
          <Icon name="save" />
        </button>
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          className="kwf-builder-toolbar-btn kwf-toolbar-icon-btn"
          aria-label={t('tb.undo')}
          title={t('tb.undoTip')}
        >
          <Icon name="undo" />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          className="kwf-builder-toolbar-btn kwf-toolbar-icon-btn"
          aria-label={t('tb.redo')}
          title={t('tb.redoTip')}
        >
          <Icon name="redo" />
        </button>
        <span className="kwf-toolbar-status" role="status" aria-live="polite">
          {status ?? (layout === 'narrow' ? '' : t('tb.version', { version }))}
        </span>
      </div>

      <button type="button" onClick={openPreviewPanel} className="kwf-builder-toolbar-btn primary">
        <Icon name="preview" />
        <span>{t('tb.preview')}</span>
      </button>

      <div className="kwf-builder-toolbar-group">
        {layout === 'narrow' ? (
          <MoreMenu
            items={[
              ...secondary,
              ...DEVICES.map((d) => ({
                icon: d.icon,
                label: t(d.label),
                onClick: () => setDeviceView(d.view),
                checked: deviceView === d.view,
              })),
            ]}
          />
        ) : (
          <>
            {secondary.map(renderAction)}
            <div className="kwf-toolbar-segmented" role="group" aria-label={t('tb.canvasWidth')}>
              {DEVICES.map((d) => (
                <button
                  key={d.view}
                  type="button"
                  onClick={() => setDeviceView(d.view)}
                  aria-pressed={deviceView === d.view}
                  aria-label={t(d.label)}
                  title={t(d.label)}
                  className={cn('kwf-toolbar-segment', deviceView === d.view && 'active')}
                >
                  <Icon name={d.icon} />
                </button>
              ))}
            </div>
            <select
              value={languages.value}
              onChange={(e) => setLocale(e.target.value)}
              className="kwf-toolbar-select"
              aria-label={t('tb.formLanguage')}
              title={t('tb.formLanguage')}
            >
              {languages.options.map((l) => (
                <option key={l.value} value={l.value} title={l.name}>
                  {l.label}
                </option>
              ))}
            </select>
          </>
        )}
        {hostSlot ? <div className="kwf-toolbar-slot">{hostSlot}</div> : null}
        {showRightToggle && (
          <button
            type="button"
            onClick={onToggleRightDrawer}
            className="kwf-builder-toolbar-btn kwf-toolbar-icon-btn"
            aria-label={t('tb.propertiesPanel')}
            aria-expanded={rightDrawerOpen}
            title={t('tb.propertiesPanel')}
          >
            <Icon name="drawerR" />
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirmClear}
        title={t('tb.clearTitle')}
        confirmLabel={t('tb.clear')}
        destructive
        onConfirm={() => {
          clearCanvas();
          setConfirmClear(false);
          flash(t('tb.cleared'));
        }}
        onCancel={() => setConfirmClear(false)}
      >
        {t.n('tb.clearText', fieldCount)}
      </ConfirmDialog>

      <Dialog
        open={jsonDialog !== null}
        onClose={() => setJsonDialog(null)}
        title={jsonDialog === 'import' ? t('tb.importTitle') : t('tb.jsonTitle')}
        className="max-w-2xl"
        footer={
          <>
            <button type="button" onClick={() => setJsonDialog(null)} className="kwf-dialog-btn">
              {t('dialog.cancel')}
            </button>
            {jsonDialog === 'import' ? (
              <button
                type="button"
                onClick={handleImport}
                className="kwf-dialog-btn kwf-dialog-btn--primary"
                disabled={!jsonValue.trim()}
              >
                {t('tb.import')}
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(jsonValue);
                    setJsonDialog(null);
                    flash(t('tb.jsonCopied'));
                  } catch {
                    // Leave the dialog open; the text is selectable.
                  }
                }}
                className="kwf-dialog-btn kwf-dialog-btn--primary"
              >
                {t('tb.copyClipboard')}
              </button>
            )}
          </>
        }
      >
        <label htmlFor={`${jsonId}text`} className="sr-only">
          {jsonDialog === 'import' ? t('tb.jsonToImport') : t('tb.json')}
        </label>
        <textarea
          id={`${jsonId}text`}
          value={jsonValue}
          onChange={(e) => {
            setJsonValue(e.target.value);
            setImportError(null);
          }}
          readOnly={jsonDialog !== 'import'}
          aria-invalid={importError ? true : undefined}
          aria-describedby={importError ? `${jsonId}error` : undefined}
          className="kwf-dialog-textarea"
          placeholder={jsonDialog === 'import' ? (branded ? t('tb.pasteBranded') : t('tb.paste')) : ''}
          spellCheck={false}
        />
        {importError && (
          <p id={`${jsonId}error`} role="alert" className="kwf-dialog-error">
            {importError}
          </p>
        )}
      </Dialog>
    </div>
  );
}

interface MenuItem {
  icon: IconName;
  label: string;
  onClick: () => void;
  tone?: 'danger';
  /** Renders as a checkable item (the device width choice). */
  checked?: boolean;
}

/**
 * Overflow menu for narrow layouts: a menu button with `role="menu"` items,
 * arrow-key navigation, and Escape / outside-click to close.
 */
function MoreMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const onMenuKeyDown = (e: React.KeyboardEvent) => {
    const entries = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    const index = entries.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      entries[(index + step + entries.length) % entries.length]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      entries[e.key === 'Home' ? 0 : entries.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="kwf-toolbar-more">
      <button
        ref={buttonRef}
        type="button"
        className="kwf-builder-toolbar-btn kwf-toolbar-icon-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('tb.more')}
        title={t('tb.more')}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div ref={menuRef} role="menu" aria-label={t('tb.more')} className="kwf-toolbar-menu" onKeyDown={onMenuKeyDown}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={item.checked}
              tabIndex={-1}
              className={cn('kwf-toolbar-menu-item', item.tone === 'danger' && 'kwf-toolbar-danger')}
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
            >
              <Icon name={item.icon} />
              <span className="flex-1 text-start">{item.label}</span>
              {item.checked && (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-3.5 h-3.5" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Why an import was refused, in the designer's language — naming KraftWizard
 * only where the designer shows its branding.
 */
function importProblem(error: unknown, t: Translate, branded: boolean): string {
  const code = (error as { code?: string } | null)?.code;
  const detail = (error as { detail?: string } | null)?.detail ?? '';
  if (code === 'too-large') return t('import.tooLarge');
  if (code === 'not-json') return t('import.notJson');
  if (code === 'problems') return t('import.problems', { detail });
  if (code === 'not-schema') return t(branded ? 'import.notSchema' : 'import.notSchemaPlain');
  return error instanceof Error ? error.message : t('tb.importFailed');
}

export default Toolbar;

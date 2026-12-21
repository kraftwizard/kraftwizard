import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  pointerWithin,
  rectIntersection,
  DragStartEvent,
  DragEndEvent,
  DragMoveEvent,
} from '@dnd-kit/core';
import type { Active, CollisionDetection, Over } from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
// Every language core has, from the start: the form being designed may be in
// any of them, and the form-language menu offers what is registered.
import '@kraftwizard/forms-core/locales';
import type { FieldTypeDescriptor, FormSchema } from '@kraftwizard/forms-core';
import type { TemplatesSource } from './templates';
import { HostUiContext, type BuilderSlots, type PropertyEditors } from './hostUi';
import { componentRegistry, RenderModeProvider, StyleNonceProvider } from '@kraftwizard/forms-core';
import { BuilderStoreProvider, claimDraftKey, copiedToSystem, createBuilderStore, fieldFromText, flattenFields, fieldToText, internals, pageCopy, useBuilderStore, useBuilderStoreApi, type BuilderStore, useBuilderState } from './store';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import { Boundary } from './components/Boundary';
import {
  DropIndicatorContext,
  destinationFor,
  insertTargetFor,
  type DropIndicator,
} from './components/dropIndicator';
import { dragAnnouncements, dragInstructions } from './components/dragAnnouncements';
import { applyNow, focusField, removeKeepingFocus } from './components/focus';
import { Palette, PaletteIcon } from './components/Palette';
import { Canvas } from './components/Canvas';
import { PropertiesPanel } from './components/PropertiesPanel';
import { Toolbar, type ToolbarLayout } from './components/Toolbar';
import { TreeView } from './components/TreeView';
import { PreviewPanel } from './components/PreviewPanel';
import { lazyPanel } from './components/lazyPanel';
import { Layer, LayerZContext } from './components/Layer';
import { FOCUSABLE } from './components/useModal';
import { cn } from './utils';
import { I18nProvider, useT, useTranslate, type Messages } from './i18n';
import { useLicense, LicenseWatermark, LicenseContext, BrandingContext, showsBranding } from './license';
// Styles are not imported here — see the note in `src/index.ts`. Consumers do:
//   import '@kraftwizard/forms-builder/styles.css';

// Opened by a few sessions only, so loaded the first time they are.
const TemplateGallery = lazyPanel(() => import('./components/TemplateGallery').then((m) => m.TemplateGallery));
const ThemeEditor = lazyPanel(() => import('./components/ThemeEditor').then((m) => m.ThemeEditor));
const CodePanel = lazyPanel(() => import('./components/CodePanel').then((m) => m.CodePanel));
const JsonEditor = lazyPanel(() => import('./components/JsonEditor').then((m) => m.JsonEditor));

/**
 * FormBuilder Props
 */
export interface FormBuilderProps {
  /**
   * The form to open. It replaces whatever the designer held, with a fresh
   * undo history. Passing a different form — another `id`, or another
   * `schemaKey` — opens that one instead; a re-render with the same form
   * keeps the user's edits.
   */
  initialSchema?: FormSchema;
  /**
   * The form, controlled by the host: the designer shows each new `value`,
   * and the user's edits come back through `onChange` for the host to pass
   * in again. A change the host makes — another tab's edit, a server merge,
   * another form — is one step in the undo history rather than a fresh
   * history, and a `value` equal to the form shown changes nothing, so
   * passing back what `onChange` reported is free. Takes the place of
   * `initialSchema` and of the autosaved draft.
   */
  value?: FormSchema;
  /**
   * Which form `initialSchema` is, when its `id` does not say: change it to
   * open another form, keep it to keep the user's edits. Defaults to
   * `initialSchema.id`.
   */
  schemaKey?: string;
  /**
   * Called after each change the user makes — edits, undo and redo, an
   * import or a template — with the whole schema. Not called for a form the
   * host opened through `initialSchema`.
   */
  onChange?: (schema: FormSchema) => void;
  /**
   * Wait this many milliseconds after the user's last change before calling
   * `onChange`, with the form as it is then: one call for a burst of typing
   * rather than one per keystroke. `0`, the default, calls it after each
   * change. A call still waiting is made at once when the designer unmounts
   * or the page is hidden.
   */
  onChangeDebounce?: number;
  /**
   * Called when the user saves.
   *
   * Without it the Save button only flushes the local draft to localStorage,
   * which is fine for a playground and useless for an app — persist the schema
   * here. The root README documented this prop before it existed.
   */
  onSave?: (schema: FormSchema) => void | Promise<unknown>;
  /**
   * Called when the form gains or loses unsaved changes: `true` after the
   * user's first change since it was opened or saved, `false` once a save
   * covers every change. A change made while a save runs keeps it `true`.
   * For a "leave without saving?" prompt, say.
   */
  onDirtyChange?: (isDirty: boolean) => void;
  /** Custom class name */
  className?: string;
  /**
   * Light or dark for the forms on the canvas and in Preview, as
   * `colorScheme` on `<KraftForm>`. Left unset they follow the device.
   * The designer's own chrome is `theme`.
   */
  colorScheme?: 'light' | 'dark';
  /**
   * The z-index of the designer's dialogs, Code panel, Preview and drag
   * overlay, which open at the end of `<body>` above the host page;
   * 100000 by default. Set it under a host layer that must stay on top, or
   * over one that would cover them.
   */
  zIndex?: number;
  /** Hide the toolbar */
  hideToolbar?: boolean;
  /** Hide the palette */
  hidePalette?: boolean;
  /**
   * Which registered field types the palette offers — all of them by
   * default. Types registered with `registerFieldType` appear on their own.
   */
  paletteFilter?: (descriptor: FieldTypeDescriptor) => boolean;
  /** Hide the properties panel */
  hideProperties?: boolean;
  /**
   * Your own templates, shown in the Forms tab above the built-in ones: a
   * list, or a function that fetches them the first time the tab opens.
   */
  templates?: TemplatesSource;
  /** Offer the five built-in templates too; `true` by default. */
  builtInTemplates?: boolean;
  /**
   * Your own editors for field settings, by key (`placeholder`) or by type
   * and key (`rating.max`): each replaces the inspector's control for that
   * setting, or, by type and key for one the type doesn't declare, adds it.
   */
  propertyEditors?: PropertyEditors;
  /** Your own panels in the designer: at the end of the toolbar, at the foot of the inspector, and a side panel. */
  slots?: BuilderSlots;
  /**
   * The designer's colour scheme; dark by default. It is set on the
   * designer's own `data-kwfb-theme` attribute: the prop was never read, and
   * light mode followed any `[data-theme="light"]` ancestor — the attribute
   * next-themes and daisyUI put on `<html>` for the host's own site.
   */
  theme?: 'light' | 'dark';
  /**
   * What the header shows at its start; `null` for nothing — the designer is
   * embedded in other products. By default KraftWizard's mark, unless a
   * licence key covers this host: a licensed designer shows no KraftWizard
   * branding.
   */
  logo?: React.ReactNode;
  /** A help or documentation link in the header; none by default. */
  helpUrl?: string;
  /**
   * Commercial licence key.
   *
   * Verified locally against an embedded public key — no network call, works
   * air-gapped. Without one the builder is fully functional but shows an
   * "Unlicensed — evaluation only" watermark on any non-`localhost` origin. It
   * never breaks the build or degrades at runtime.
   */
  licenseKey?: string;
  /**
   * Sanitizer for field types that render raw HTML (HTML, Static Text with
   * `html: true`), used on the canvas and in the preview. Without one those
   * fields show their text content and never inject markup.
   *
   * ```tsx
   * import { sanitize } from '@kraftwizard/sanitize-dompurify';
   * <FormBuilder sanitize={sanitize} />
   * ```
   */
  sanitize?: (html: string) => string;
  /**
   * The nonce of your Content-Security-Policy's `style-src`, for the `<style>`
   * elements the components' popups add on the canvas and in the preview —
   * as `nonce` on `<KraftForm>`.
   */
  nonce?: string;
  /**
   * localStorage key of the autosaved draft. Give each user and form its own
   * (`'drafts:' + userId + ':' + formId`): on a shared machine a single key
   * meant the next user opened the last one's unsaved form. Read when the
   * designer mounts; `clearBuilderDraft(key)` removes a draft on sign-out.
   */
  storageKey?: string;
  /** Autosave a draft and restore it on the next visit. Defaults to true. */
  autosave?: boolean;
  /**
   * The designer's state, made with `createBuilderStore()` — to read or drive
   * it from outside. Without it each designer makes its own, so two on a page
   * no longer share one form and one undo history.
   */
  store?: BuilderStore;
  /**
   * The language of the designer's own interface — its toolbar, panels,
   * inspector and messages — as a BCP 47 tag; English by default. Spanish
   * ships as a draft pack, loaded the first time a designer runs in it;
   * Arabic, Hebrew, Persian and Urdu lay the designer out right to left.
   * This is not the form's language, which the toolbar's picker sets.
   */
  locale?: string;
  /**
   * The designer's strings, by key, over the shipped ones: a language pack
   * imported from `@kraftwizard/forms-builder/locales/<code>`, your own
   * translation, or a few words changed (`{ 'tb.save': 'Publish' }`). A key
   * that isn't one of the designer's is a type error. Field types' names
   * and settings come from their descriptors in English; give them as
   * `type.<type>`, `category.<category>`, `prop.<key>` and `hint.<key>`.
   */
  messages?: Messages;
}

/**
 * Layout by the builder's *own* width, not the viewport's: it is embedded in
 * other people's pages, where a 1440px window can hold an 800px builder.
 *
 * - `wide`    (≥1180) — palette, canvas and inspector side by side.
 * - `compact` (900–1179) — the palette becomes a drawer. With both panels
 *   docked at 1024px the canvas was 420px — narrower than the inspector.
 * - `narrow`  (<900) — both panels are drawers.
 */
function layoutForWidth(width: number): ToolbarLayout {
  // An unmeasured element (0 wide, e.g. under jsdom) gets the full layout.
  if (width === 0 || width >= 1180) return 'wide';
  return width >= 900 ? 'compact' : 'narrow';
}

// Loading the host's form must happen before the first paint; on the server
// there is no paint, and React warns about layout effects there.
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Pointer Y for a drag event, or null for a keyboard drag. */
function pointerY(event: DragMoveEvent | DragEndEvent): number | null {
  const start = event.activatorEvent as Partial<PointerEvent & TouchEvent>;
  const y =
    typeof start.clientY === 'number'
      ? start.clientY
      : (start.touches?.[0]?.clientY ?? null);
  return y === null ? null : y + event.delta.y;
}

/** Whether keys pressed in `el` are typing: a text field, a select, or editable content. */
/** Whether the user asked their system for less motion. */
function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isEditingText(el: HTMLElement): boolean {
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}

/** The panels that are drawers in the narrow layouts, as children of the main row. */
const LEFT_PANEL = ':scope > .kwf-builder-palette, :scope > .kwf-builder-tree';
const RIGHT_PANEL = ':scope > .kwf-builder-properties';

/** The keys of a keyboard drag. */
const DRAG_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter', 'Escape', 'Tab']);

/** Controls on which Delete and Backspace mean something other than "delete the field". */
const OTHER_CONTROLS =
  'button, a[href], summary, [role="button"], [role="menuitem"], [role="tab"], [role="option"], ' +
  '[role="switch"], [role="checkbox"], [role="radio"], [role="slider"], [role="combobox"], [role="spinbutton"]';

/**
 * FormBuilder Component
 * Complete drag-and-drop form builder
 */
export function FormBuilder(props: FormBuilderProps) {
  const { store, storageKey, autosave } = props;
  // Made once, on mount: a store is the designer's whole state.
  const [own] = React.useState(() => store ?? createBuilderStore({ storageKey, autosave }));
  return (
    <BuilderStoreProvider value={store ?? own}>
      <Designer {...props} />
    </BuilderStoreProvider>
  );
}

function Designer({
  initialSchema,
  value,
  schemaKey,
  onChange,
  onChangeDebounce = 0,
  onSave,
  onDirtyChange,
  licenseKey,
  className,
  hideToolbar = false,
  hidePalette = false,
  paletteFilter,
  hideProperties = false,
  templates,
  builtInTemplates = true,
  propertyEditors,
  slots,
  sanitize,
  nonce,
  theme = 'dark',
  logo,
  helpUrl,
  locale = 'en',
  messages,
  zIndex = 100000,
  colorScheme,
}: FormBuilderProps) {
  // The designer's own strings: the language's pack, the host's over it.
  const t = useTranslate(locale, messages);
  const license = useLicense(licenseKey);
  const branded = showsBranding(licenseKey, license);

  // Not the schema, nor anything that moves with each edit: the designer's
  // own render re-rendered every panel and the canvas on every keystroke.
  // What shows the schema reads it itself.
  const {
    createField,
    insertField,
    placeField,
    showPreviewPanel,
    closePreviewPanel,
    loadSchema,
    selectedFieldId,
    selectionSource,
    selectField,
    duplicateField,
    nudgeField,
    copyField,
    undo,
    redo,
  } = useBuilderState('createField', 'insertField', 'placeField', 'showPreviewPanel', 'closePreviewPanel', 'loadSchema', 'selectedFieldId', 'selectionSource', 'selectField', 'duplicateField', 'nudgeField', 'copyField', 'undo', 'redo');
  
  const [activeDragId, setActiveDragId] = React.useState<string | null>(null);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const [layout, setLayout] = React.useState<ToolbarLayout>('wide');
  // Until measured — the server's HTML, painted before hydration — the
  // stylesheet lays the panels out by the viewport instead: a phone painted
  // both panels docked, then snapped them away as drawers.
  const [measured, setMeasured] = React.useState(false);
  const [drawers, setDrawers] = React.useState({ left: false, right: false });

  // Measured before the first paint: measured after it, a narrow designer
  // painted its panels docked, then slid them out of view as drawers.
  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => setLayout(layoutForWidth(root.getBoundingClientRect().width));
    measure();
    setMeasured(true);
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // Crossing a breakpoint starts from closed drawers. Otherwise a panel that
  // was simply *docked* at the wider size arrived as an open drawer with a
  // scrim over the canvas and nothing selected.
  React.useEffect(() => {
    setDrawers({ left: false, right: false });
  }, [layout]);

  // Drawers slide when they open and close, not when the layout changes under
  // them: crossing a breakpoint animated the docked panels out of view, with
  // the palette half off-screen meanwhile. The slide comes back a frame later.
  const [settling, setSettling] = React.useState(true);
  useIsomorphicLayoutEffect(() => {
    setSettling(true);
    const frame = requestAnimationFrame(() => setSettling(false));
    return () => cancelAnimationFrame(frame);
  }, [layout]);

  const leftIsDrawer = layout !== 'wide';
  const rightIsDrawer = layout === 'narrow';

  // Read by the selection effect below without making the layout a trigger:
  // resizing into the narrow layout with a field selected must not pop the
  // inspector open over the canvas.
  const drawerLayoutRef = React.useRef({ leftIsDrawer, rightIsDrawer });
  drawerLayoutRef.current = { leftIsDrawer, rightIsDrawer };

  // Tapping a field is a request to inspect it; adding one is not. Opening
  // the inspector after every insert covered the canvas on a phone, hiding
  // the field just added. An insert instead closes the palette drawer it
  // came from, as a drop from it already did, so the new field is in view.
  React.useEffect(() => {
    if (!selectedFieldId) return;
    const { leftIsDrawer: fromDrawer, rightIsDrawer: inspectorIsDrawer } = drawerLayoutRef.current;
    if (selectionSource === 'user' && inspectorIsDrawer) {
      setDrawers({ left: false, right: true });
    } else if (selectionSource === 'insert' && fromDrawer) {
      setDrawers((d) => (d.left ? { ...d, left: false } : d));
    }
  }, [selectedFieldId, selectionSource]);

  const [dropIndicator, setDropIndicator] = React.useState<DropIndicator | null>(null);

  const [activeTab, setActiveTab] = React.useState<'components' | 'tree' | 'settings' | 'forms'>('components');
  // These tabs choose what the left panel shows. Where that panel is a closed
  // drawer, the click changed nothing anyone could see until it was opened.
  const openTab = (tab: typeof activeTab) => {
    setActiveTab(tab);
    if (leftIsDrawer) setDrawers({ left: true, right: false });
  };
  const [showCode, setShowCode] = React.useState(false);
  const [showJson, setShowJson] = React.useState(false);
  const hostUi = useMemo(() => ({ editors: propertyEditors, slots, colorScheme }), [propertyEditors, slots, colorScheme]);

  /**
   * Open the host's form, and open it again only when it is a different form.
   *
   * This merged `initialSchema` into a store that outlives any one builder,
   * after the `onChange` effect had already reported whatever that store
   * held: a host saving on `onChange` wrote the previous form over the one
   * being opened, the opened form inherited the previous one's description
   * and theme, and one undo restored the previous form. A load replaces the
   * schema, starts a fresh history, and is not reported.
   *
   * A layout effect, so the form is in place before anything paints or any
   * other effect runs. Keyed on which form it is rather than on the object,
   * so a host re-rendering with the same form keeps the user's edits.
   */
  const store = useBuilderStoreApi();
  const formKey = schemaKey ?? initialSchema?.id;
  const controlled = value !== undefined;
  useIsomorphicLayoutEffect(() => {
    if (!initialSchema || controlled) return;
    loadSchema(initialSchema);
    // A draft with edits to this form that the host never saved is offered
    // back: with `initialSchema` it used to be ignored.
    store.getState().offerDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formKey]);

  /**
   * A controlled `value`: opened with a fresh history on mount, and each
   * later one the host passes taken as one undoable step (see
   * `applyExternal`). It used to be `initialSchema`, whose updates with the
   * same id were dropped and whose new id wiped the user's undo history.
   */
  const shownValue = React.useRef<FormSchema | undefined>(undefined);
  useIsomorphicLayoutEffect(() => {
    if (!value || value === shownValue.current) return;
    const first = shownValue.current === undefined;
    shownValue.current = value;
    if (first) loadSchema(value);
    else store.getState().applyExternal(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  /**
   * The autosaved draft, once mounted, unless the host opened a form. It was
   * read when the module was imported: on the server there is no storage, so
   * the server rendered an empty form and the browser the draft.
   */
  useIsomorphicLayoutEffect(() => {
    if (!initialSchema && !controlled) store.getState().restoreDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;

  // Unsaved changes, reported when they come and go.
  const isDirty = useBuilderStore((state) => state.isDirty);
  const onDirtyChangeRef = React.useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;
  const reportedDirty = React.useRef(isDirty);
  useEffect(() => {
    if (isDirty === reportedDirty.current) return;
    reportedDirty.current = isDirty;
    onDirtyChangeRef.current?.(isDirty);
  }, [isDirty]);

  // A closed drawer is off-screen but was still in the Tab order: focus went
  // into a panel no one could see. It is inert while closed. Set on the
  // element directly, as React 18 has no `inert` prop.
  const mainRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const mark = (selector: string, closed: boolean) =>
      main.querySelectorAll(selector).forEach((panel) => {
        if (closed) panel.setAttribute('inert', '');
        else panel.removeAttribute('inert');
      });
    mark(LEFT_PANEL, leftIsDrawer && !drawers.left);
    mark(RIGHT_PANEL, rightIsDrawer && !drawers.right);
  });

  // An opened drawer takes focus, and gives it back to what opened it when
  // it closes: it covers the canvas, and focus stayed behind it.
  const openDrawer = leftIsDrawer && drawers.left ? LEFT_PANEL : rightIsDrawer && drawers.right ? RIGHT_PANEL : null;
  const drawerOpener = React.useRef<HTMLElement | null>(null);
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const active = document.activeElement as HTMLElement | null;
    const enter = (panel: HTMLElement) => (panel.querySelector<HTMLElement>(FOCUSABLE) ?? panel).focus();
    const panel = openDrawer && main.querySelector<HTMLElement>(openDrawer);
    if (panel) {
      if (panel.contains(active)) return;
      drawerOpener.current = active;
      enter(panel);
      return;
    }
    // A panel that loads when first opened arrives a moment later.
    if (openDrawer) {
      drawerOpener.current = active;
      const arrival = new MutationObserver(() => {
        const loaded = main.querySelector<HTMLElement>(openDrawer);
        if (!loaded) return;
        arrival.disconnect();
        enter(loaded);
      });
      arrival.observe(main, { childList: true });
      return () => arrival.disconnect();
    }
    const opener = drawerOpener.current;
    drawerOpener.current = null;
    // Unless the user has put focus somewhere else since.
    const lost = !active || active === document.body || Boolean(active.closest('.kwf-builder-palette, .kwf-builder-tree, .kwf-builder-properties'));
    if (opener?.isConnected && lost) opener.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openDrawer, activeTab]);

  // Two designers on one draft key overwrite each other's drafts.
  useEffect(() => claimDraftKey(store), [store]);

  // Leaving the page within the autosave's debounce lost the last change:
  // write it as the page goes. Only a save still waiting is written.
  useEffect(() => {
    const flush = () => {
      store.getState().flushPendingDraft();
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [store]);

  /**
   * Keyboard shortcuts, for keys pressed inside the designer.
   *
   * They listened on the whole document, and undo was taken before the
   * text-editing check: Cmd/Ctrl+Z in the host page's own text fields undid
   * the designer, and Backspace on any focused button — the host's, or Cancel
   * in the designer's own clear-form dialog — deleted the selected field.
   * Now they are handled on the designer's element, after canvas cards and
   * tree rows have handled their own keys, and never in a dialog or a text
   * input. Delete and Backspace also leave other controls alone.
   *
   * A key the designer acts on goes no further: Escape that deselected a
   * field, Delete and Cmd/Ctrl+Z also reached the host, and closed the host
   * dialog the designer was in. A key it leaves alone still does.
   */
  const handleShortcut = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[role="dialog"], [role="alertdialog"]')) return;

    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    const claim = () => {
      e.preventDefault();
      e.stopPropagation();
    };

    // Escape closes an open drawer first, wherever focus is.
    if (e.key === 'Escape' && openDrawer && !e.isDefaultPrevented()) {
      claim();
      setDrawers({ left: false, right: false });
      return;
    }

    // Save, from anywhere in the designer — typing in the inspector too —
    // instead of the browser saving the page.
    if (mod && key === 's' && !e.shiftKey && !e.altKey) {
      claim();
      if (!hideToolbar) store.getState().requestSave();
      else if (onSave) {
        const { schema, revision } = store.getState();
        void Promise.resolve(onSave(schema)).then(
          () => store.getState().markSaved(revision, schema),
          () => undefined
        );
      }
      return;
    }

    if (isEditingText(target)) return;

    if (mod && key === 'z') {
      claim();
      if (e.shiftKey) redo();
      else undo();
      return;
    }

    if (mod && key === 'y') {
      claim();
      redo();
      return;
    }

    // Arrows, Space, Enter and Escape belong to the field being dragged.
    // dnd-kit hears them on the document, so they are kept from the host's
    // own handlers without stopping the browser's event.
    if (activeDragId) {
      if (DRAG_KEYS.has(e.key)) e.isPropagationStopped = () => true;
      return;
    }
    // Changes to the form remount the canvas's fields, so focus that was
    // on the canvas follows the field acted on rather than falling to the
    // page with the element it was on.
    const canvasArea = rootRef.current?.querySelector<HTMLElement>('.kwf-canvas-form') ?? null;
    const focusWasOnCanvas = Boolean(canvasArea?.contains(target));
    const keepFocusOnSelection = () => {
      if (focusWasOnCanvas) {
        focusField(canvasArea, 'data-field-id', store.getState().selectedFieldId);
      }
    };

    // Paste with or without a selection: with none, the copy goes where a
    // palette click would put a field. It did nothing unless a field was
    // selected. The browser's paste event, which follows, reads the system
    // clipboard (`handlePaste`); where it never comes, the copy made on
    // this page is pasted instead.
    if (mod && key === 'v') {
      e.stopPropagation();
      clearTimeout(pasteFallback.current);
      pasteFallback.current = setTimeout(() => pasteNow(null, focusWasOnCanvas), 0);
      return;
    }

    if (!selectedFieldId) return;

    if (mod && key === 'd') {
      claim();
      applyNow(() => duplicateField(selectedFieldId));
      keepFocusOnSelection();
      return;
    }

    // Copied here for this page, and onto the system clipboard by the
    // browser's copy event that follows (`handleCopy`).
    if (mod && key === 'c') {
      e.stopPropagation();
      copyField(selectedFieldId);
      return;
    }

    // The keyboard alternative to dragging: one place up or down.
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      claim();
      applyNow(() => nudgeField(selectedFieldId, e.key === 'ArrowUp' ? 'up' : 'down'));
      keepFocusOnSelection();
      return;
    }

    if ((e.key === 'Delete' || e.key === 'Backspace') && !target.closest(OTHER_CONTROLS)) {
      claim();
      removeKeepingFocus(store, selectedFieldId, canvasArea, 'data-field-id');
      return;
    }

    if (e.key === 'Escape') {
      claim();
      selectField(null);
    }
  };

  /**
   * Paste `field` from the system clipboard, or else the copy made on this
   * page — in this designer or another — unless that copy reached the system
   * clipboard and something else has been copied over it since. Copy and
   * paste kept to one designer and one page load: nothing reached the
   * system clipboard.
   */
  const pasteFallback = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pasteFallback.current), []);
  const pasteNow = (field: FieldDefinition | null, focusWasOnCanvas: boolean, fromClipboard = false) => {
    clearTimeout(pasteFallback.current);
    const page = pageCopy();
    const copy = field ?? (fromClipboard && page.onSystemClipboard ? null : (page.field ?? internals(store).getState().clipboard));
    if (!copy) return;
    applyNow(() => store.getState().pasteField(undefined, copy));
    if (focusWasOnCanvas) {
      focusField(rootRef.current?.querySelector<HTMLElement>('.kwf-canvas-form') ?? null, 'data-field-id', store.getState().selectedFieldId);
    }
  };
  const outsideShortcuts = (target: HTMLElement) =>
    Boolean(target.closest('[role="dialog"], [role="alertdialog"]')) || isEditingText(target);
  const handleCopy = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const id = store.getState().selectedFieldId;
    // Text the user selected is theirs to copy.
    if (!id || outsideShortcuts(target) || window.getSelection()?.isCollapsed === false) return;
    const field = flattenFields(store.getState().schema.fields).find((f) => f.id === id);
    if (!field) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', fieldToText(field));
    copiedToSystem();
  };
  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (outsideShortcuts(target)) return;
    e.preventDefault();
    e.stopPropagation();
    const text = e.clipboardData.getData('text/plain');
    pasteNow(fieldFromText(text), Boolean(rootRef.current?.querySelector('.kwf-canvas-form')?.contains(target)), text !== '');
  };

  // DnD sensors.
  //
  // The keyboard sensor matters as much as the pointer one: dragging is
  // impossible without it for keyboard and screen-reader users. Space or
  // Enter on a field's drag handle lifts it, arrow keys move it, Space drops
  // it, Escape cancels.
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  /**
   * Whatever the cursor is actually inside wins.
   *
   * The default `rectIntersection` scores by overlap area, which for nested
   * droppables hands the drop to whichever rect is biggest rather than the one
   * being pointed at — a container's body always loses to the card enclosing
   * it. `pointerWithin` is dnd-kit's documented answer for nesting; the
   * rectangle fallback covers keyboard dragging, where there is no pointer.
   */
  const collisionDetection: CollisionDetection = useCallback((args) => {
    const withinPointer = pointerWithin(args);
    return withinPointer.length > 0 ? withinPointer : rectIntersection(args);
  }, []);

  /** The concrete destination for a drop, from the target and the pointer. */
  const indicatorFor = useCallback(
    (event: DragMoveEvent | DragEndEvent): DropIndicator | null =>
      destinationFor(event.active, event.over, pointerY(event)),
    []
  );

  // The last destination shown, so what a screen reader hears names the
  // place the drop line marks. Announcements get no pointer position.
  const lastIndicator = useRef<DropIndicator | null>(null);
  const dndId = React.useId();

  const accessibility = useMemo(
    () => ({
      screenReaderInstructions: dragInstructions(t),
      announcements: dragAnnouncements(
        t,
        () => store.getState().schema.fields,
        (active: Active, over: Over) =>
          lastIndicator.current?.overId === String(over.id)
            ? lastIndicator.current
            : destinationFor(active, over, null)
      ),
    }),
    [store, t]
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    lastIndicator.current = null;
    setActiveDragId(event.active.id as string);
  }, []);

  const handleDragMove = useCallback(
    (event: DragMoveEvent) => {
      const next = indicatorFor(event);
      lastIndicator.current = next;
      // Moves fire every frame; only re-render when the answer changes.
      setDropIndicator((prev) =>
        prev?.overId === next?.overId && prev?.position === next?.position ? prev : next
      );
    },
    [indicatorFor]
  );

  // Resolve the dragged palette item back to its descriptor so the overlay can
  // show the label and icon the user clicked, not the internal type string.
  const dragTypeName = activeDragId?.startsWith('palette-')
    ? activeDragId.replace('palette-', '')
    : '';
  const dragDescriptor = dragTypeName ? componentRegistry.get(dragTypeName) : undefined;

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveDragId(null);
      setDropIndicator(null);
      // Over nothing a drop can land on, the drop does nothing.
      const destination = insertTargetFor(indicatorFor(event));
      if (!destination) return;

      const activeData = event.active.data.current;

      if (activeData?.type === 'palette-item') {
        // Placement at any depth, before or after the target, under the
        // structural rules (a field dropped on Tabs lands in a Tab). This
        // path used to look only at top-level fields, so a drop onto a field
        // inside a panel went to the end of the whole form instead.
        insertField(createField(activeData.fieldType, activeData.defaultProps), destination);
        // A drawer the drag started from has done its job; leaving it open
        // kept the canvas covered after every drop.
        if (leftIsDrawer) setDrawers((d) => ({ ...d, left: false }));
        return;
      }

      if (activeData?.type === 'canvas-field') {
        placeField(String(event.active.id), destination);
      }
    },
    [indicatorFor, insertField, createField, placeField, leftIsDrawer]
  );

  const handleDragCancel = useCallback(() => {
    setActiveDragId(null);
    setDropIndicator(null);
  }, []);

  return (
    <I18nProvider value={t}>
    <LicenseContext.Provider value={license}>
    <BrandingContext.Provider value={branded}>
    <RenderModeProvider mode="runtime" sanitize={sanitize}>
    <StyleNonceProvider nonce={nonce}>
    <DropIndicatorContext.Provider value={dropIndicator}>
    <LayerZContext.Provider value={zIndex}>
    <HostUiContext.Provider value={hostUi}>
    <DndContext
      // A stable id: dnd-kit's own counter differs between server and browser.
      id={dndId}
      sensors={sensors}
      collisionDetection={collisionDetection}
      accessibility={accessibility}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div
        ref={rootRef}
        className={cn('kwf-builder', `kwf-builder--${layout}`, !measured && 'kwf-builder--unmeasured', className)}
        data-kwfb-theme={theme}
        // The designer's own direction; the canvas and the preview take the form's.
        dir={t.dir}
        lang={locale}
        onKeyDown={handleShortcut}
        onCopy={handleCopy}
        onPaste={handlePaste}
      >
        <LicenseWatermark status={license} />
        <Announcer />
        {/* A failure no part of the designer contains — a broken descriptor,
            a change no panel can draw — shows a way back instead of an empty
            page, and the change is not autosaved for every reload to load. */}
        <ChangeReporter onChange={onChangeRef} delay={onChangeDebounce} />
        <RevisionBoundary onError={() => internals(store).getState().cancelDraftSave()} fallback={(error) => <DesignerFailed error={error} />}>
        {showCode && <LiveCodePanel onClose={() => setShowCode(false)} />}
        {showJson && <JsonEditor onClose={() => setShowJson(false)} />}
        {/* Header */}
        <div className="kwf-builder-header">
          {/* Logo */}
          {/* KraftWizard's mark by default, unless licensed: a licensed
              designer is part of the host's product. */}
          {logo === undefined ? (
            branded && <div className="kwf-builder-logo">
              {/* The KraftWizard Forms mark (internal/brand/kraftwizard-forms-mark.svg):
                  three fields as the stem, a workflow branch, the orange spark. */}
              <svg viewBox="0 0 64 64" className="kwf-builder-logo-mark" aria-hidden="true" focusable="false">
                <rect x="9" y="8" width="13" height="13" rx="4" />
                <rect x="9" y="25.5" width="13" height="13" rx="4" />
                <rect x="9" y="43" width="13" height="13" rx="4" />
                <path
                  d="M20 32H26C34 32 35.5 15 43 15M20 32H26C34 32 35.5 49 43 49"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="49.5" cy="15" r="6.5" className="kwf-builder-logo-spark" />
                <circle cx="49.5" cy="49" r="6.5" />
              </svg>
              <span className="kwf-builder-logo-word">
                {/* The product's name, which is not translated. */}
                {'KraftWizard '}
                <span className="kwf-builder-logo-product">{'Forms'}</span>
              </span>
            </div>
          ) : logo === null ? null : (
            <div className="kwf-builder-logo">{logo}</div>
          )}

          {/* Navigation Tabs. They choose what the palette's place shows, so
              with no palette they were four buttons that did nothing. */}
          {!hidePalette && <nav className="kwf-builder-nav">
            <button
              type="button"
              className={cn('kwf-builder-nav-item', activeTab === 'components' && 'active')}
              aria-pressed={activeTab === 'components'}
              onClick={() => openTab('components')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v8M8 12h8" />
              </svg>
              <span>{t('nav.components')}</span>
            </button>
            <button
              type="button"
              className={cn('kwf-builder-nav-item', activeTab === 'tree' && 'active')}
              aria-pressed={activeTab === 'tree'}
              onClick={() => openTab('tree')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <path d="M12 3v6M12 9l-4 4M12 9l4 4M8 13v4M16 13v4M4 21h4v-4H4zM10 21h4v-4h-4zM16 21h4v-4h-4z" />
              </svg>
              <span>{t('nav.tree')}</span>
            </button>
            <button
              type="button"
              className={cn('kwf-builder-nav-item', activeTab === 'settings' && 'active')}
              aria-pressed={activeTab === 'settings'}
              onClick={() => openTab('settings')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
              </svg>
              <span>{t('nav.settings')}</span>
            </button>
            <button
              type="button"
              className={cn('kwf-builder-nav-item', activeTab === 'forms' && 'active')}
              aria-pressed={activeTab === 'forms'}
              onClick={() => openTab('forms')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
              </svg>
              <span>{t('nav.forms')}</span>
            </button>
          </nav>}

          {/* Actions. The link went to `/docs` on whatever site embedded the
              designer — usually nothing there. */}
          {helpUrl ? (
            <div className="kwf-builder-actions">
              <a
                href={helpUrl}
                className="flex items-center gap-1 text-sm text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-text-primary)]"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4" aria-hidden="true">
                  <path d="M4 19.5A2.5 2.5 0 016.5 17H20" />
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z" />
                </svg>
                <span>{t('header.docs')}</span>
              </a>
            </div>
          ) : null}
        </div>

        {/* Toolbar */}
        {!hideToolbar && (
          <Toolbar
            onSave={onSave}
            onViewCode={() => setShowCode(true)}
            onEditJson={() => setShowJson(true)}
            onToggleLeftDrawer={() => setDrawers((d) => ({ right: false, left: !d.left }))}
            onToggleRightDrawer={() => setDrawers((d) => ({ left: false, right: !d.right }))}
            layout={layout}
            leftDrawerOpen={drawers.left}
            rightDrawerOpen={drawers.right}
          />
        )}

        <DraftOffer locale={locale} />

        {/* Main Content */}
        <div
          ref={mainRef}
          className={cn(
            'kwf-builder-main',
            leftIsDrawer && 'kwf-builder-main--left-drawer',
            rightIsDrawer && 'kwf-builder-main--right-drawer',
            leftIsDrawer && drawers.left && 'kwf-drawer-left-open',
            rightIsDrawer && drawers.right && 'kwf-drawer-right-open',
            settling && 'kwf-builder-main--settling',
            // While dragging, an open drawer fades and stops taking pointer
            // events so a drop can land on the canvas beneath it. It is never
            // unmounted — removing the drag source cancels the drag outright.
            activeDragId && 'kwf-builder--dragging'
          )}
        >
          {/* Left Panel - Palette or Tree */}
          {!hidePalette && (
            activeTab === 'tree' ? (
              <TreeView />
            ) : activeTab === 'settings' ? (
              <ThemeEditor />
            ) : activeTab === 'forms' ? (
              <TemplateGallery source={templates} builtIn={builtInTemplates} />
            ) : (
              <Palette filter={paletteFilter} />
            )
          )}

          {/* Canvas */}
          <Canvas />

          {/* Properties Panel */}
          {!hideProperties && <PropertiesPanel />}

          {slots?.panel ? <div className="kwf-builder-host-panel">{slots.panel}</div> : null}

          {((leftIsDrawer && drawers.left) || (rightIsDrawer && drawers.right)) && (
            <button
              type="button"
              aria-label={t('drawer.close')}
              className="kwf-drawer-scrim"
              onClick={() => setDrawers({ left: false, right: false })}
            />
          )}
        </div>
        </RevisionBoundary>

        {/* Preview Panel, in a layer of its own above the page. */}
        {showPreviewPanel && <LivePreviewPanel onClose={closePreviewPanel} />}

      {/* Drag Overlay, above the page too. No drop animation for people who
          ask for less motion. */}
      <Layer>
      <DragOverlay dropAnimation={prefersReducedMotion() ? null : undefined}>
        {activeDragId && activeDragId.startsWith('palette-') && (
          /* The same icon chip the palette row uses, so the thing under the
             cursor looks like the thing you picked up. It used to show the raw
             type string — `numberFormat`, `wizardStep` — which is not what the
             palette called it. */
          <div className="kwf-drag-overlay">
            <span className="kwf-palette-item-icon" aria-hidden="true">
              <PaletteIcon name={dragDescriptor?.icon ?? dragTypeName} />
            </span>
            <span>{t(`type.${dragTypeName}`, null, dragDescriptor?.label ?? dragTypeName)}</span>
          </div>
        )}
      </DragOverlay>
      </Layer>
      </div>
    </DndContext>
    </HostUiContext.Provider>
    </LayerZContext.Provider>
    </DropIndicatorContext.Provider>
    </StyleNonceProvider>
    </RenderModeProvider>
    </BrandingContext.Provider>
    </LicenseContext.Provider>
    </I18nProvider>
  );
}

/**
 * Reports the user's changes, never a load: `revision` moves only for edits.
 * The handler is read through a ref, so an inline arrow passed on every
 * render does not re-report the same schema. A component of its own, so
 * following the revision re-renders it and not the designer.
 */
function ChangeReporter({ onChange, delay }: { onChange: React.RefObject<((schema: FormSchema) => void) | undefined>; delay: number }) {
  const store = useBuilderStoreApi();
  const revision = useBuilderStore((state) => state.revision);
  const reportedRevision = React.useRef(revision);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const report = React.useRef(() => {});
  report.current = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const now = store.getState().revision;
    if (now === reportedRevision.current) return;
    reportedRevision.current = now;
    onChange.current?.(store.getState().schema);
  };
  useEffect(() => {
    if (revision === reportedRevision.current) return;
    if (delay > 0) {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => report.current(), delay);
    } else report.current();
  }, [revision, delay]);
  // A call still waiting is made as the designer goes, or the page does.
  useEffect(() => {
    const flush = () => timer.current !== undefined && report.current();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);
  return null;
}

/**
 * A failure clears with the next change — an undo, say. The designer's
 * panels are its children, made by the designer's render, so a new revision
 * re-renders this boundary and none of them.
 */
function RevisionBoundary(props: Omit<React.ComponentProps<typeof Boundary>, 'resetKey'>) {
  const revision = useBuilderStore((state) => state.revision);
  return <Boundary resetKey={revision} {...props} />;
}

/** The code panel, reading the schema itself. */
function LiveCodePanel({ onClose }: { onClose: () => void }) {
  const schema = useBuilderStore((state) => state.schema);
  return <CodePanel schema={schema} onClose={onClose} />;
}

/** The preview, reading the schema itself. */
function LivePreviewPanel({ onClose }: { onClose: () => void }) {
  const schema = useBuilderStore((state) => state.schema);
  return <PreviewPanel schema={schema} onClose={onClose} />;
}

/**
 * The autosaved draft, when it holds edits to the open form that the host
 * never saved: restore them, or let them go.
 */
function DraftOffer({ locale }: { locale: string }) {
  const { draftOffer, acceptDraft, declineDraft } = useBuilderState('draftOffer', 'acceptDraft', 'declineDraft');
  const t = useT();
  if (!draftOffer) return null;
  let time: string;
  try {
    time = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(draftOffer.savedAt);
  } catch {
    time = new Date(draftOffer.savedAt).toLocaleString();
  }
  return (
    <div className="kwf-builder-draft-offer">
      <p role="status">{t('draft.offer', { time })}</p>
      <button type="button" className="kwf-builder-toolbar-btn" onClick={acceptDraft}>
        {t('draft.restore')}
      </button>
      <button type="button" className="kwf-builder-toolbar-btn" onClick={declineDraft}>
        {t('draft.discard')}
      </button>
    </div>
  );
}

const SPOKEN = {
  add: 'announce.add',
  delete: 'announce.delete',
  paste: 'announce.paste',
  duplicate: 'announce.duplicate',
  undo: 'announce.undo',
  redo: 'announce.redo',
} as const;

/**
 * Says what the user just did to the form's fields. Adding, deleting,
 * pasting and undoing changed the canvas and told a screen reader nothing.
 */
function Announcer() {
  const change = useBuilderStore((state) => state.lastChange);
  const t = useT();
  return (
    <div role="status" className="sr-only">
      {change ? t(SPOKEN[change.kind], { name: change.name }) : null}
      {/* The same words again are a new announcement. */}
      {change && change.n % 2 ? '\u00a0' : null}
    </div>
  );
}

/** Shown when a change takes the designer down: the way back. */
function DesignerFailed({ error }: { error: Error }) {
  const { undo, canUndo, resetDraft } = useBuilderState('undo', 'canUndo', 'resetDraft');
  const t = useT();
  return (
    <div className="kwf-builder-failed" role="alert">
      <h2>{t('failed.title')}</h2>
      <p>{error.message}</p>
      <p>{t('failed.text')}</p>
      <div className="kwf-builder-failed-actions">
        <button type="button" className="kwf-builder-toolbar-btn" onClick={undo} disabled={!canUndo}>
          {t('failed.undo')}
        </button>
        <button type="button" className="kwf-builder-toolbar-btn" onClick={resetDraft}>
          {t('failed.discard')}
        </button>
      </div>
    </div>
  );
}

export default FormBuilder;

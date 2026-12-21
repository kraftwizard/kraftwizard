import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { useDraggable } from '@dnd-kit/core';
import type { FieldCategory, FieldTypeDescriptor } from '@kraftwizard/forms-core';
import { componentRegistry } from '@kraftwizard/forms-core';
import { useBuilderStoreApi } from '../store';
import { clickInsertTarget } from '../store/structure';
import { cn } from '../utils';
import { useT } from '../i18n';
import { typeLabel } from './fieldNames';

/**
 * Component Palette.
 *
 * Items are the types registered with `@kraftwizard/forms-core`'s field type
 * registry, read live: registering a type with `registerFieldType` — even
 * after the designer has opened — puts it here. The palette used to list the
 * components package's own `builtInDescriptors`, so a customer's types never
 * appeared, and before that it carried its own copy of every type's label,
 * icon and starter props.
 */

/** Palette sections, in display order. */
/** The palette's groups, in order; each is named by `category.<id>`. */
const CATEGORIES: Array<{ id: FieldCategory }> = [
  { id: 'field' },
  { id: 'static' },
  { id: 'structure' },
  { id: 'template' },
  { id: 'advanced' },
];

/** For a type registered under a category the palette does not know. */
const OTHER = { id: 'other' } as const;

// A registry shared with an older copy of core may not report changes; the
// palette then reads it once per render, as before.
const subscribeToRegistry = (listener: () => void) =>
  typeof componentRegistry.subscribe === 'function' ? componentRegistry.subscribe(listener) : () => {};
const registryVersion = () =>
  typeof componentRegistry.getVersion === 'function' ? componentRegistry.getVersion() : 0;

export interface PaletteProps {
  className?: string;
  /** Which registered types to offer. All of them by default. */
  filter?: (descriptor: FieldTypeDescriptor) => boolean;
}

export function Palette({ className, filter }: PaletteProps) {
  const [search, setSearch] = useState('');
  const t = useT();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggleCategory = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const version = useSyncExternalStore(subscribeToRegistry, registryVersion, registryVersion);

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase();
    const offered = componentRegistry
      .getDescriptors()
      .filter((d) => d.palette !== false && (!filter || filter(d)))
      .filter(
        (d) =>
          !query ||
          d.label.toLowerCase().includes(query) ||
          typeLabel(d.type, t).toLowerCase().includes(query) ||
          d.type.toLowerCase().includes(query)
      );
    const known = new Set<string>(CATEGORIES.map((category) => category.id));

    return [
      ...CATEGORIES.map((category) => ({
        ...category,
        items: offered.filter((d) => d.category === category.id),
      })),
      { ...OTHER, items: offered.filter((d) => !d.category || !known.has(d.category)) },
    ].filter((category) => category.items.length > 0);
    // `version` moves when a type is registered: the registry is not React
    // state, so this is how the list hears about it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, filter, version, t]);

  return (
    <div className={cn('kwf-builder-palette', className)}>
      {/* Search */}
      <div className="kwf-palette-search">
        {/* Styled by builder.css alone. The input carried Tailwind's `pl-9`,
            which `.kwf-palette-search input` (a class plus an element — more
            specific) silently overrode, so the icon sat on top of the text. */}
        <div className="kwf-palette-search-field">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="kwf-palette-search-icon"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            type="text"
            placeholder={t('palette.searchPh')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={t('palette.search')}
          />
        </div>
      </div>

      {/* Categories */}
      <div className="kwf-palette-content">
        {filteredCategories.map((category) => (
          <div
            key={category.id}
            className={cn('kwf-palette-category', collapsed.has(category.id) && 'collapsed')}
          >
            <button
              type="button"
              onClick={() => toggleCategory(category.id)}
              className="kwf-palette-category-header"
              aria-expanded={!collapsed.has(category.id)}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="w-3 h-3"
                aria-hidden="true"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
              <span>{t(`category.${category.id}`)}</span>
            </button>
            <div className="kwf-palette-items">
              {category.items.map((descriptor) => (
                <PaletteItem key={descriptor.type} descriptor={descriptor} />
              ))}
            </div>
          </div>
        ))}

        {filteredCategories.length === 0 && (
          <p className="kwf-palette-empty p-4 text-xs text-[var(--kwfb-text-muted)]">
            {t('palette.none', { search })}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Palette Item (Draggable)
 */
function PaletteItem({ descriptor }: { descriptor: FieldTypeDescriptor }) {
  // The form and the selection are read on click. Every one of the 64 items
  // subscribed to them, so each keystroke re-rendered the whole palette.
  const store = useBuilderStoreApi();
  const t = useT();
  const label = typeLabel(descriptor.type, t);

  const defaultProps = descriptor.defaultProps ?? { label: descriptor.label };

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `palette-${descriptor.type}`,
    data: {
      type: 'palette-item',
      fieldType: descriptor.type,
      // Starter props come from the descriptor, so a dropped select arrives
      // with sample options and a dropped table with sample columns.
      defaultProps,
    },
  });

  /**
   * Click (or Enter/Space) adds the field without dragging.
   *
   * Dragging is a poor primary interaction: it is impossible with a keyboard,
   * awkward on touch, and fiddly on a long palette.
   *
   * Placement follows the selection:
   * - a container *the user selected* receives the field inside it — the
   *   practical way to fill a deeply nested container;
   * - any other selected field gets the new one directly after it, at its
   *   depth — so a run of clicks builds a list in order;
   * - with nothing selected it goes at the end.
   *
   * A container that is selected only because it was just inserted counts as
   * "any other field". Treating it as a destination nested every following
   * click one level deeper.
   */
  const addHere = () => {
    const { insertField, createField, schema, selectedFieldId, selectionSource } = store.getState();
    insertField(
      createField(descriptor.type, defaultProps),
      clickInsertTarget(schema.fields, selectedFieldId, selectionSource)
    );
  };

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      onClick={addHere}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          addHere();
        }
      }}
      className={cn('kwf-palette-item', isDragging && 'opacity-50')}
      title={t('palette.itemTip', { type: label })}
    >
      <span className="kwf-palette-item-icon" aria-hidden="true">
        <PaletteIcon name={descriptor.icon ?? descriptor.type} />
      </span>
      <span className="kwf-palette-item-label">{label}</span>
      <svg
        className="kwf-palette-item-grip"
        viewBox="0 0 16 16"
        fill="currentColor"
        width="12"
        height="12"
        aria-hidden="true"
      >
        <circle cx="6" cy="4" r="1.1" />
        <circle cx="10" cy="4" r="1.1" />
        <circle cx="6" cy="8" r="1.1" />
        <circle cx="10" cy="8" r="1.1" />
        <circle cx="6" cy="12" r="1.1" />
        <circle cx="10" cy="12" r="1.1" />
      </svg>
    </div>
  );
}

/**
 * Icon Component
 */
export function PaletteIcon({ name }: { name: string }) {
  const icons: Record<string, React.ReactNode> = {
    text: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 6h16M4 12h16M4 18h10" />
      </svg>
    ),
    textarea: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M7 7h10M7 12h10M7 17h6" />
      </svg>
    ),
    email: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="M22 7l-10 6L2 7" />
      </svg>
    ),
    password: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="11" width="18" height="11" rx="2" />
        <path d="M7 11V7a5 5 0 0110 0v4" />
      </svg>
    ),
    number: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18" />
      </svg>
    ),
    phone: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z" />
      </svg>
    ),
    url: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
      </svg>
    ),
    search: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="8" />
        <path d="M21 21l-4.35-4.35" />
      </svg>
    ),
    select: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M8 12h8M15 9l3 3-3 3" />
      </svg>
    ),
    multiselect: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M9 12l2 2 4-4" />
        <path d="M3 12h4" />
      </svg>
    ),
    radio: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4" fill="currentColor" />
      </svg>
    ),
    checkbox: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    ),
    checkboxGroup: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <path d="M5 6l1.5 1.5L9 5" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <path d="M5 17l1.5 1.5L9 16" />
        <path d="M14 6h7M14 17h7" />
      </svg>
    ),
    switch: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="1" y="7" width="22" height="10" rx="5" />
        <circle cx="17" cy="12" r="3" fill="currentColor" />
      </svg>
    ),
    autocomplete: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="8" />
        <path d="M21 21l-4.35-4.35" />
        <path d="M11 8v6M8 11h6" />
      </svg>
    ),
    calendar: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
    ),
    time: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>
    ),
    datetime: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
        <circle cx="12" cy="16" r="2" />
      </svg>
    ),
    dateRange: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
        <path d="M8 16h8" />
      </svg>
    ),
    file: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
        <path d="M14 2v6h6M12 18v-6M9 15l3-3 3 3" />
      </svg>
    ),
    star: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
      </svg>
    ),
    slider: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 12h16" />
        <circle cx="12" cy="12" r="3" fill="currentColor" />
      </svg>
    ),
    range: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 12h16" />
        <circle cx="8" cy="12" r="2" fill="currentColor" />
        <circle cx="16" cy="12" r="2" fill="currentColor" />
      </svg>
    ),
    tags: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z" />
        <circle cx="7" cy="7" r="1" fill="currentColor" />
      </svg>
    ),
    color: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="12" r="4" fill="currentColor" />
      </svg>
    ),
    signature: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 17c3.5-3.5 6-3 7 0 1 3 3.5 3.5 7 0" />
        <path d="M20 7l-4-4-10 10 4 4L20 7z" />
      </svg>
    ),
    richtext: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M7 7h4M7 12h10M7 17h6" />
        <path d="M15 7h2v3" strokeWidth="3" />
      </svg>
    ),
    container: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
      </svg>
    ),
    row: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="8" width="18" height="8" rx="1" />
        <path d="M9 8v8M15 8v8" />
      </svg>
    ),
    columns: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M12 3v18" />
      </svg>
    ),
    panel: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 9h18" />
      </svg>
    ),
    tabs: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="6" width="18" height="15" rx="2" />
        <path d="M3 9h6v-3h6v3h6" />
      </svg>
    ),
    wizard: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="6" cy="12" r="3" fill="currentColor" />
        <circle cx="12" cy="12" r="3" />
        <circle cx="18" cy="12" r="3" />
        <path d="M9 12h3M15 12h3" />
      </svg>
    ),
    divider: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 12h16" />
      </svg>
    ),
    spacer: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 5v14M5 12h14" />
      </svg>
    ),
    heading: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 12h8M4 6h16M4 18h8" />
      </svg>
    ),
    label: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 6h16M4 12h12M4 18h8" />
      </svg>
    ),
    alert: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4M12 16h.01" />
      </svg>
    ),
    image: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="M21 15l-5-5L5 21" />
      </svg>
    ),
    html: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polyline points="16 18 22 12 16 6" />
        <polyline points="8 6 2 12 8 18" />
      </svg>
    ),
    progress: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="10" width="18" height="4" rx="2" />
        <rect x="3" y="10" width="10" height="4" rx="2" fill="currentColor" />
      </svg>
    ),
    tooltip: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="8" width="18" height="10" rx="2" />
        <path d="M12 18l-3 3v-3" />
      </svg>
    ),
    button: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="8" width="18" height="8" rx="2" />
      </svg>
    ),
    buttonSecondary: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="8" width="18" height="8" rx="2" />
        <path d="M8 12h8" />
      </svg>
    ),
    link: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
      </svg>
    ),
    reset: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M1 4v6h6" />
        <path d="M3.51 15a9 9 0 102.13-9.36L1 10" />
      </svg>
    ),
    repeater: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="6" rx="1" />
        <rect x="3" y="12" width="18" height="6" rx="1" />
        <path d="M12 18v3M12 9v3" />
      </svg>
    ),
    matrix: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
      </svg>
    ),
    table: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 9h18M3 15h18M9 3v18" />
      </svg>
    ),
    map: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
    pattern: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M7 10h4M13 10h4M7 14h10" />
      </svg>
    ),
    menu: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 12h18M3 6h18M3 18h18" />
      </svg>
    ),
    placeholder: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 3l18 18" />
      </svg>
    ),
    placeholderGrid: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="7" height="7" />
        <rect x="14" y="3" width="7" height="7" />
        <rect x="3" y="14" width="7" height="7" />
        <rect x="14" y="14" width="7" height="7" />
      </svg>
    ),
    placeholderParagraph: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 6h16M4 10h16M4 14h12M4 18h8" />
      </svg>
    ),
    progressCircle: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="10" strokeOpacity="0.3" />
        <path d="M12 2a10 10 0 018.66 5" strokeLinecap="round" />
      </svg>
    ),
    qrcode: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="7" height="7" />
        <rect x="14" y="3" width="7" height="7" />
        <rect x="3" y="14" width="7" height="7" />
        <rect x="14" y="14" width="3" height="3" />
        <rect x="18" y="14" width="3" height="3" />
        <rect x="14" y="18" width="3" height="3" />
        <rect x="18" y="18" width="3" height="3" />
      </svg>
    ),
    modal: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="M6 4v16M18 4v16" />
      </svg>
    ),
    modalLayout: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 9h18" />
      </svg>
    ),
    breadcrumb: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M9 6l6 6-6 6" />
        <path d="M4 12h12" />
      </svg>
    ),
    card: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18" />
      </svg>
    ),
    cell: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="6" y="6" width="12" height="12" rx="1" />
      </svg>
    ),
    columnGroup: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M9 3v18M15 3v18" />
      </svg>
    ),
    headerCell: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="8" rx="1" fill="currentColor" fillOpacity="0.2" />
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 11h18" />
      </svg>
    ),
    wizardStep: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="8" />
        <text x="12" y="16" textAnchor="middle" fontSize="10" fill="currentColor">
          {'1'}
        </text>
      </svg>
    ),
    embeddedForm: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <rect x="6" y="6" width="12" height="4" rx="1" />
        <rect x="6" y="12" width="12" height="2" rx="1" />
        <rect x="6" y="16" width="8" height="2" rx="1" />
      </svg>
    ),
    slot: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="4 2" />
        <path d="M12 8v8M8 12h8" />
      </svg>
    ),
  };

  return <>{icons[name] || icons.text}</>;
}

export default Palette;

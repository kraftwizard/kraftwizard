import React, { useCallback, useContext, useMemo, useRef } from 'react';
import { useDroppable, useDndContext } from '@dnd-kit/core';
import { SortableContext, useSortable, type SortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { FieldDefinition, DecorateFieldArgs } from '@kraftwizard/forms-core';
import {
  KraftFormProvider,
  FormRenderer,
  RenderModeProvider,
  getTextDirection,
  walkFields,
} from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { deviceDimensions, useBuilderStore, useBuilderStoreApi, useBuilderState } from '../store';
import { HostUiContext } from '../hostUi';
import { cn } from '../utils';
import { CANVAS_DROP_ID, containerDropId, useDropIndicator } from './dropIndicator';
import { fieldDisplayName, typeLabel } from './fieldNames';
import { useT } from '../i18n';
import { applyNow, elementFor, focusField, removeKeepingFocus } from './focus';

/**
 * Cards hold still while something is dragged over them.
 *
 * The default vertical-list strategy slides cards around to preview a
 * reorder, which moved the target out from under the pointer and previewed
 * one landing spot while the drop line (and the drop) meant another. The line
 * is the single source of truth for where a field will land.
 */
const holdPositions: SortingStrategy = () => null;

/**
 * Canvas Component - Form Builder Canvas
 *
 * The canvas renders the *real* components through `@kraftwizard/forms-core`'s
 * `FormRenderer`, wrapped in builder chrome via the `decorateField` slot.
 * It previously carried a ~800-line `switch (field.type)` of hand-written
 * approximations, which meant the canvas could look fine while the shipped
 * component was broken — and every new field type had to be implemented twice.
 *
 * Row grouping and column widths come from the shared layout helpers, so the
 * canvas, the preview, the runtime form and the PDF exporter all agree.
 */

// Field types must be registered before the renderer can resolve them.
registerAllComponents();

/** Where a field sits among its siblings, for Move up / Move down. */
interface Position {
  index: number;
  count: number;
}

/**
 * Every field's place among its siblings, worked out once per version of the
 * tree and shared by all its cards. Each card used to `findPath` its own
 * field, on every render of every card: quadratic in the form's size.
 */
const positionsByTree = new WeakMap<FieldDefinition[], Map<string, Position>>();
function positionsIn(fields: FieldDefinition[]): Map<string, Position> {
  let positions = positionsByTree.get(fields);
  if (!positions) {
    const map = new Map<string, Position>();
    const visit = (siblings: FieldDefinition[]) =>
      siblings.forEach((field, index) => {
        map.set(field.id, { index, count: siblings.length });
        if (field.children?.length) visit(field.children);
      });
    visit(fields);
    positions = map;
    positionsByTree.set(fields, positions);
  }
  return positions;
}

/** A card's place among its siblings, as bits, so a selector returns a number. */
const FIRST = 1;
const LAST = 2;

/** Keys of a field that only draw it; the canvas's form store is built from the rest. */
const DRAWN_ONLY = new Set(['label', 'className', 'style', 'children']);

/**
 * Props that only draw a field: its words and its looks. Every other prop
 * may change what the store compiles — `required`, `min` or `pattern` imply
 * rules, `formSchema` holds an embedded form's fields, a slider's `min` is
 * its starting value — so a change to one rebuilds it.
 */
const DRAWN_PROPS = new Set([
  'label', 'placeholder', 'helperText', 'helpText', 'description', 'tooltip', 'text', 'title', 'content',
  'className', 'style', 'width', 'size', 'variant', 'columnSpan', 'icon', 'buttonLabel', 'addLabel', 'removeLabel',
]);

/**
 * A digest of what the design-time form store compiles — the tree's shape,
 * names, types, rules, computed values, defaults and the props that feed
 * them — leaving out what a field only draws (its label, placeholder, help
 * text, styling). The canvas
 * renders each field from the live tree; its form provider is rebuilt only
 * when this changes. It used to be handed every new schema, and migrated,
 * fingerprinted and rebuilt its store on every keystroke in a label, which
 * re-rendered every field on the canvas.
 */
function storeDigest(fields: FieldDefinition[]): string {
  const logic = (field: FieldDefinition): unknown[] => [
    Object.entries(field).filter(([key]) => !DRAWN_ONLY.has(key) && key !== 'props'),
    Object.entries(field.props ?? {}).filter(([key]) => !DRAWN_PROPS.has(key)),
    field.children?.map(logic) ?? null,
  ];
  try {
    return JSON.stringify(fields.map(logic));
  } catch {
    // Unserialisable (a cycle): rebuild every time, as before.
    return String(Math.random());
  }
}

export function Canvas({ className, colorScheme }: { className?: string; colorScheme?: 'light' | 'dark' }) {
  const { schema, selectField, deviceView } = useBuilderState('schema', 'selectField', 'deviceView');
  const hostScheme = useContext(HostUiContext).colorScheme;
  const scheme = colorScheme ?? hostScheme;
  const t = useT();

  /**
   * Clicking empty canvas clears the selection, as in every design tool.
   * Field cards stop propagation, so only clicks that miss every field land
   * here.
   */
  const deselectOnBackground = (e: React.MouseEvent) => {
    if (!(e.target as HTMLElement).closest('.kwf-canvas-field')) selectField(null);
  };

  const { setNodeRef, isOver } = useDroppable({ id: CANVAS_DROP_ID, data: { kind: 'canvas' } });

  // Remount the design-time store when the set of fields changes, so newly
  // dropped fields pick up their descriptor default values. Design-time values
  // are disposable, so remounting costs nothing here.
  const storeKey = useMemo(() => {
    const ids: string[] = [];
    walkFields(schema.fields, (field) => ids.push(field.id));
    return ids.join('|');
  }, [schema.fields]);

  // Every field id in the tree, so nested fields are sortable too. A new
  // array only when the ids change: a new one re-rendered every sortable card.
  const allFieldIds = useMemo(() => (storeKey ? storeKey.split('|') : []), [storeKey]);

  // The schema the canvas's form provider holds: the same object until what
  // its store is built from changes (see `storeDigest`).
  const digest = useMemo(() => storeDigest(schema.fields), [schema.fields]);
  const held = useRef<{ key: unknown[]; schema: typeof schema } | null>(null);
  const key = [schema.id, schema.version, schema.settings, digest];
  if (!held.current || key.some((part, i) => part !== held.current!.key[i])) {
    held.current = { key, schema };
  }
  const providerSchema = held.current.schema;

  // The same function for the canvas's life, so a change to one field does
  // not re-render the others: each card reads its own selection and place.
  const decorateField = useCallback(
    (args: DecorateFieldArgs) => (
      <CanvasFieldChrome field={args.field} rendered={args.rendered} isContainer={args.isContainer} />
    ),
    []
  );

  return (
    <div className={cn('kwf-builder-canvas', className)}>
      <div className="kwf-canvas-wrapper" onClick={deselectOnBackground}>
        <div
          ref={setNodeRef}
          className={cn('kwf-canvas-form', isOver && 'ring-2 ring-[var(--kwfb-accent)]')}
          // The toolbar's Canvas width: a tablet's or a phone's width, so the
          // form's rows stack here as they will there. It only set the
          // preview's size, so the canvas stayed as wide whichever was chosen.
          data-device={deviceView}
          style={deviceView === 'desktop' ? undefined : { maxWidth: `${deviceDimensions[deviceView].width}px` }}
          // The form's own direction, not the designer's: an English form
          // designed in an Arabic designer still reads left to right.
          dir={schema.settings?.direction ?? getTextDirection(schema.settings?.locale ?? 'en')}
          // Takes focus when the field that had it is deleted and none is left.
          tabIndex={-1}
        >
          <div className="kwf-canvas-header">
            <h1 className="kwf-canvas-title">{schema.title || t('canvas.untitled')}</h1>
            {schema.description && <p className="kwf-canvas-description">{schema.description}</p>}
          </div>

          {schema.fields.length === 0 ? (
            <div className="kwf-canvas-empty">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="w-16 h-16 mb-4 opacity-30"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M3 9h18M9 21V9" />
              </svg>
              <p className="text-sm">{t('canvas.empty')}</p>
              {/* Muted by its token, not by opacity: faded, it measured 2.4:1. */}
              <p className="text-xs mt-2 text-[var(--kwfb-text-muted)]">{t(t.dir === 'rtl' ? 'canvas.emptyHintRtl' : 'canvas.emptyHint')}</p>
            </div>
          ) : (
            <KraftFormProvider key={storeKey} schema={providerSchema} colorScheme={scheme}>
              <RenderModeProvider mode="design" decorateField={decorateField}>
                <SortableContext items={allFieldIds} strategy={holdPositions}>
                  {/* The live tree: a field re-renders when it changes. */}
                  <FormRenderer fields={schema.fields} asForm={false} className="kwf-form kwf-canvas-fields" />
                </SortableContext>
              </RenderModeProvider>
            </KraftFormProvider>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Takes the rendered field out of reach: no focus, no clicks, and not read
 * out, so the card it sits in is what keyboard and screen-reader users
 * reach. A ref rather than a prop, because React 18 and 19 disagree on how
 * to write a boolean `inert`.
 */
const makeInert = (el: HTMLElement | null) => el?.setAttribute('inert', '');

/**
 * Builder chrome wrapped around each rendered field: selection outline, drag
 * handle, and the move, duplicate and delete controls. Containers
 * additionally register a drop target so palette items can be dropped inside
 * them.
 *
 * The card is one tab stop, named for its field; Enter or Space selects it
 * and Delete removes it. Its controls join the tab order once it is
 * selected, so a long form is not five stops per field. Dragging starts
 * anywhere with a pointer but only from the handle with a keyboard: with the
 * whole card as the keyboard activator, Enter started a drag and never
 * selected anything.
 */
function CanvasFieldChrome({
  field,
  rendered,
  isContainer,
}: {
  field: FieldDefinition;
  rendered: React.ReactNode;
  isContainer: boolean;
}) {
  // Each card reads its own part of the designer's state, so a change
  // elsewhere — another field's label, the selection moving between two
  // other cards — leaves it alone.
  const store = useBuilderStoreApi();
  const isSelected = useBuilderStore((s) => s.selectedFieldId === field.id);
  const isPreview = useBuilderStore((s) => s.isPreviewMode);
  const place = useBuilderStore((s) => {
    const position = positionsIn(s.schema.fields).get(field.id);
    if (!position) return FIRST | LAST;
    return (position.index === 0 ? FIRST : 0) | (position.index >= position.count - 1 ? LAST : 0);
  });
  const isFirst = (place & FIRST) !== 0;
  const isLast = (place & LAST) !== 0;
  const onSelect = () => store.getState().selectField(field.id);

  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({
      id: field.id,
      data: { type: 'canvas-field', field },
    });

  // FormBuilder's drag handler reads this data to route a drop into the
  // container rather than beside it.
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: containerDropId(field.id),
    data: { kind: 'container', fieldId: field.id },
    disabled: !isContainer,
  });

  // Where the field will actually land: above or below this card, by which
  // half of it the pointer is over. FormBuilder makes that decision once and
  // performs the drop from the same answer, so the line never lies.
  const { active } = useDndContext();
  const indicator = useDropIndicator();
  const dropLine =
    active && !isDragging && indicator?.kind === 'field' && indicator.fieldId === field.id
      ? indicator.position
      : null;

  // Width, row placement and margins are applied by FormRenderer's shared
  // layout helpers on the cell it renders around each field — the same cell
  // the published form draws, so the canvas and the form agree.
  // A container being dragged *into* must hold still.
  //
  // `verticalListSortingStrategy` translates every sortable to preview the
  // reorder, so approaching a container made it slide out from under the
  // pointer — a tall Panel still overlapped enough to catch the drop, but a
  // short Container moved clear and the drop landed on the canvas instead.
  // Suppressing the reorder preview for containers while something else is in
  // flight keeps them stable targets; they still animate when dragged
  // themselves.
  const holdStill = isContainer && Boolean(active) && active?.id !== field.id;

  const style: React.CSSProperties = {
    transform: holdStill ? undefined : CSS.Transform.toString(transform),
    transition: holdStill ? undefined : transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const cardRef = useRef<HTMLDivElement | null>(null);
  const setCardRef = useCallback(
    (el: HTMLDivElement | null) => {
      cardRef.current = el;
      setNodeRef(el);
    },
    [setNodeRef]
  );

  const t = useT();
  const name = fieldDisplayName(field, t);
  const type = typeLabel(field.type, t);
  const controlTabIndex = isSelected ? 0 : -1;

  // dnd-kit types its listeners as `Function`; these two are its handlers for
  // the pointer and keyboard sensors.
  const startPointerDrag = listeners?.onPointerDown as React.PointerEventHandler<HTMLElement> | undefined;
  const startKeyboardDrag = listeners?.onKeyDown as React.KeyboardEventHandler<HTMLElement> | undefined;

  // Each change remounts the canvas's fields, taking the focused element
  // with it; each puts focus back on the field it acted on.
  const canvasArea = () => cardRef.current?.closest<HTMLElement>('.kwf-canvas-form') ?? null;
  const remove = () => removeKeepingFocus(store, field.id, canvasArea(), 'data-field-id');
  const duplicate = () => {
    const area = canvasArea();
    applyNow(() => store.getState().duplicateField(field.id));
    focusField(area, 'data-field-id', store.getState().selectedFieldId);
  };
  const nudge = (direction: 'up' | 'down') => {
    const area = canvasArea();
    applyNow(() => store.getState().nudgeField(field.id, direction));
    const card = elementFor(area, 'data-field-id', field.id);
    const control = card?.querySelector<HTMLButtonElement>(
      `:scope > .kwf-canvas-field-controls > [data-action="move-${direction}"]`
    );
    (control && !control.disabled ? control : card)?.focus();
  };

  // The sortable ref goes on the card; the container's drop zone is a separate
  // inner region (below). Putting both on the same node registered two
  // droppables with identical rects, so dnd-kit's collision detection tied
  // between the card and the container's body and the sortable won — every drop
  // onto a panel inserted a *sibling* instead of nesting. Distinct rects also
  // give the right semantics: the card's chrome reorders it, its body nests.

  return (
    <div
      ref={setCardRef}
      style={style}
      data-field-id={field.id}
      data-field-type={field.type}
      role="group"
      aria-label={name === type ? type : t('card.label', { name, type })}
      aria-current={isSelected || undefined}
      tabIndex={0}
      className={cn(
        'kwf-canvas-field',
        isSelected && 'selected',
        isContainer && isOver && 'ring-2 ring-[var(--kwfb-accent)]',
        isDragging ? 'opacity-50 cursor-grabbing' : 'cursor-grab'
      )}
      onPointerDown={startPointerDrag}
      onClick={(e) => {
        // Let a click on a nested field select that field rather than its
        // container.
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => {
        // Keys pressed on the card itself, not on its controls or a nested card.
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onSelect();
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          e.stopPropagation();
          remove();
        }
      }}
    >
      {dropLine && (
        <div
          className={cn('kwf-canvas-drop-line', dropLine === 'after' && 'kwf-canvas-drop-line--after')}
          aria-hidden="true"
        >
          <span className="kwf-canvas-drop-line-dot" />
        </div>
      )}

      {!isPreview && (
        // What this card is, shown on hover and selection. Several types
        // render little or nothing of their own (a spacer, a tooltip trigger,
        // a skeleton placeholder) and were unidentifiable on the canvas.
        <span className="kwf-canvas-field-type" aria-hidden="true">
          {type}
        </span>
      )}

      {!isPreview && (
        <div className="kwf-canvas-field-controls kwf-design-interactive">
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            onKeyDown={startKeyboardDrag}
            tabIndex={controlTabIndex}
            title={t('card.dragTip')}
            aria-label={t('card.drag', { name })}
            className="kwf-canvas-field-handle"
          >
            <svg viewBox="0 0 16 16" fill="currentColor" className="w-3 h-3" aria-hidden="true">
              <circle cx="6" cy="4" r="1.1" />
              <circle cx="10" cy="4" r="1.1" />
              <circle cx="6" cy="8" r="1.1" />
              <circle cx="10" cy="8" r="1.1" />
              <circle cx="6" cy="12" r="1.1" />
              <circle cx="10" cy="12" r="1.1" />
            </svg>
          </button>
          {/* Single-pointer and keyboard alternatives to dragging (WCAG 2.5.7). */}
          <button
            type="button"
            data-action="move-up"
            disabled={isFirst}
            tabIndex={controlTabIndex}
            onClick={(e) => {
              e.stopPropagation();
              nudge('up');
            }}
            title={t('card.upTip')}
            aria-label={t('card.up', { name })}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          </button>
          <button
            type="button"
            data-action="move-down"
            disabled={isLast}
            tabIndex={controlTabIndex}
            onClick={(e) => {
              e.stopPropagation();
              nudge('down');
            }}
            title={t('card.downTip')}
            aria-label={t('card.down', { name })}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
              <path d="M12 5v14M19 12l-7 7-7-7" />
            </svg>
          </button>
          <button
            type="button"
            tabIndex={controlTabIndex}
            onClick={(e) => {
              e.stopPropagation();
              duplicate();
            }}
            title={t('card.duplicateTip')}
            aria-label={t('card.duplicate', { name })}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="w-3 h-3"
              aria-hidden="true"
            >
              <rect x="9" y="9" width="13" height="13" rx="2" />
              <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
          </button>
          <button
            type="button"
            tabIndex={controlTabIndex}
            onClick={(e) => {
              e.stopPropagation();
              remove();
            }}
            title={t('card.deleteTip')}
            aria-label={t('card.delete', { name })}
            className="kwf-canvas-field-delete"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="w-3 h-3"
              aria-hidden="true"
            >
              <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2" />
            </svg>
          </button>
        </div>
      )}

      {/* The real component, rendered by @kraftwizard/forms-core.
          For a container this region is also the drop zone, so dropping inside
          it nests — including when it already has children, where the nested
          fields' own droppables take precedence for ordering. A container's
          body cannot be inert: the cards of its children are inside it. */}
      {isContainer ? (
        <div
          ref={setDropRef}
          className={cn(
            'kwf-canvas-container-body',
            isOver && 'kwf-canvas-container-body-over'
          )}
        >
          {rendered}
          {!field.children?.length && (
            <div className="kwf-canvas-container-empty text-xs py-3 text-center text-[var(--kwfb-text-muted)]">
              {t('card.dropHere')}
            </div>
          )}
        </div>
      ) : (
        <div ref={makeInert} className="kwf-canvas-field-content">
          {rendered}
        </div>
      )}
    </div>
  );
}

export default Canvas;

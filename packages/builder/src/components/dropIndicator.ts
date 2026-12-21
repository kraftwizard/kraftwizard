import { createContext, useContext } from 'react';
import type { Active, Over } from '@dnd-kit/core';
import type { InsertTarget } from '../store/structure';

/**
 * Where an in-flight drag will land.
 *
 * Computed once by FormBuilder from the pointer's position over the target
 * and read by each canvas card, so the line the user sees and the insertion
 * the drop performs come from the same decision. They used to disagree in
 * substance: every drop inserted *before* the target, so there was no way to
 * put a field directly after the one you were pointing at.
 */
export interface DropIndicator {
  overId: string;
  position: 'before' | 'after';
  /** What the drop is relative to: the form itself, a container's body, or a field. */
  kind: 'canvas' | 'container' | 'field';
  /** The container the drop goes into, or the field it lands beside. */
  fieldId?: string;
}

/** The droppable ids the canvas registers, in a form no field id is likely to take. */
export const CANVAS_DROP_ID = 'kwf:canvas';
export const containerDropId = (fieldId: string) => `kwf:body:${fieldId}`;

/** What a droppable registered itself as. */
interface DropData {
  kind?: 'canvas' | 'container';
  fieldId?: unknown;
  /** Set by a canvas card's sortable. */
  type?: string;
  field?: { id?: unknown };
}

export const DropIndicatorContext = createContext<DropIndicator | null>(null);

export const useDropIndicator = () => useContext(DropIndicatorContext);

/** Before or after the target, by which half of it the pointer is over. */
export function positionFromPointer(
  pointerY: number,
  rect: { top: number; height: number }
): 'before' | 'after' {
  return pointerY > rect.top + rect.height / 2 ? 'after' : 'before';
}

/**
 * Before or after the target in a keyboard drag, which has no pointer: after
 * a target below where the field started, before one above it — so one press
 * of the down arrow and a drop moves a field down one place.
 *
 * Keyboard drops used to fall back to "before" every time, so moving a
 * field down onto the next one put it back where it was.
 */
export function positionFromRects(
  start: { top: number } | null,
  target: { top: number }
): 'before' | 'after' {
  return start && target.top > start.top ? 'after' : 'before';
}

/**
 * Where a drop on `over` lands. The canvas and a container's body append; a
 * field takes it before or after itself — by the pointer when there is one,
 * else by where the dragged field started. `null` over nothing, over the
 * dragged field's own place or body, or over anything that is not a drop
 * target.
 *
 * Read from the data each droppable registered, not from its id: targets
 * were told apart by id prefix (`canvas`, `container-<id>`), so a field whose
 * own id began `container-` was taken for the body of a container that did
 * not exist, and the move deleted it.
 */
export function destinationFor(active: Active, over: Over | null, pointerY: number | null): DropIndicator | null {
  if (!over) return null;
  const overId = String(over.id);
  const activeId = String(active.id);
  const data = (over.data.current ?? {}) as DropData;
  if (data.kind === 'canvas') return { overId, position: 'after', kind: 'canvas' };
  if (data.kind === 'container' && typeof data.fieldId === 'string') {
    return data.fieldId === activeId ? null : { overId, position: 'after', kind: 'container', fieldId: data.fieldId };
  }
  if (data.type === 'canvas-field' && typeof data.field?.id === 'string') {
    if (data.field.id === activeId) return null;
    return {
      overId,
      kind: 'field',
      fieldId: data.field.id,
      position:
        pointerY === null
          ? positionFromRects(active.rect.current.initial, over.rect)
          : positionFromPointer(pointerY, over.rect),
    };
  }
  return null;
}

/** The store's destination for a drop. */
export function insertTargetFor(indicator: DropIndicator | null): InsertTarget | null {
  if (!indicator) return null;
  if (indicator.kind === 'canvas') return { parentId: null };
  if (!indicator.fieldId) return null;
  return indicator.kind === 'container'
    ? { parentId: indicator.fieldId }
    : { anchorId: indicator.fieldId, position: indicator.position };
}

import { describe, it, expect } from 'vitest';
import type { Active, Over } from '@dnd-kit/core';
import { destinationFor, insertTargetFor } from './dropIndicator';

/**
 * Where a drop lands is read from what the droppable says it is (BLD-08).
 *
 * Drop targets were told apart by their ids — `canvas`, `container-<id>` —
 * so a field whose own id started `container-` (`container-1`, written by
 * hand) was taken for the body of a container `1` that did not exist, and
 * the move deleted the field.
 */

const rect = (top: number) => ({ top, height: 40, left: 0, width: 100, bottom: top + 40, right: 100 });
const active = { id: 'email', data: { current: {} }, rect: { current: { initial: rect(100), translated: rect(100) } } } as unknown as Active;
const over = (id: string, data: Record<string, unknown>, top = 200) =>
  ({ id, rect: rect(top), data: { current: data }, disabled: false }) as unknown as Over;

describe('a drop', () => {
  it('beside a field whose id looks like a container’s goes beside that field', () => {
    const field = { id: 'container-1', type: 'text' };
    const target = destinationFor(active, over('container-1', { type: 'canvas-field', field }), null);
    expect(target).toEqual({ overId: 'container-1', position: 'after', kind: 'field', fieldId: 'container-1' });
    expect(insertTargetFor(target)).toEqual({ anchorId: 'container-1', position: 'after' });
  });

  it('into a container’s body goes inside it', () => {
    const target = destinationFor(active, over('container-panel', { kind: 'container', fieldId: 'panel' }), null);
    expect(insertTargetFor(target)).toEqual({ parentId: 'panel' });
  });

  it('on the canvas goes at the end of the form', () => {
    expect(insertTargetFor(destinationFor(active, over('canvas', { kind: 'canvas' }), null))).toEqual({ parentId: null });
  });

  it('on anything else goes nowhere', () => {
    expect(destinationFor(active, over('mystery', {}), null)).toBeNull();
    expect(insertTargetFor(null)).toBeNull();
  });
});

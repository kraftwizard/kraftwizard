import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, cleanup, fireEvent, screen } from '@testing-library/react';
import { Profiler, type ProfilerOnRenderCallback } from 'react';
import { KraftForm, type FieldDefinition } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * A 300-field form of the real components (QA-04). Core counts re-renders
 * with a probe component; this measures the shipped ones, as a ratio rather
 * than in milliseconds, so a slow or loaded machine does not fail it: a
 * keystroke must cost a small fraction of drawing the form, not a redraw of
 * all 300 fields.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const TYPES = ['text', 'email', 'number', 'select', 'checkbox', 'textarea', 'date', 'radio', 'switch', 'phone'];

function field(i: number): FieldDefinition {
  const type = TYPES[i % TYPES.length];
  const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
  return { id: `f${i}`, name: `f${i}`, type, props: { label: `Field ${i}`, ...(type === 'select' || type === 'radio' ? { options } : {}) } };
}

describe('a 300-field form', () => {
  it('spends a keystroke on the field typed in, not on the form', () => {
    const commits: Array<{ phase: string; duration: number }> = [];
    const onRender: ProfilerOnRenderCallback = (_id, phase, actualDuration) => commits.push({ phase, duration: actualDuration });
    render(
      <Profiler id="form" onRender={onRender}>
        <KraftForm schema={{ id: 'big', version: '1', fields: Array.from({ length: 300 }, (_, i) => field(i)) }} />
      </Profiler>
    );
    const mount = commits.filter((c) => c.phase === 'mount').reduce((sum, c) => sum + c.duration, 0);
    const before = commits.length;

    const input = screen.getByLabelText('Field 0');
    for (const value of ['A', 'Ad', 'Ada', 'Ada ', 'Ada L']) fireEvent.change(input, { target: { value } });

    const keystrokes = commits.slice(before);
    expect(keystrokes.length).toBeGreaterThan(0);
    const worst = Math.max(...keystrokes.map((c) => c.duration));
    // Redrawing every field would cost about what the mount did.
    expect(worst).toBeLessThan(mount * 0.1);
    // Mounting 300 real fields in jsdom takes tens of seconds.
  }, 180_000);
});

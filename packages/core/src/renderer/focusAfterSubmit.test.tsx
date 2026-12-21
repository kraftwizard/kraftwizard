// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { useEffect, useState } from 'react';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import { KraftForm } from '../components';
import { registerFieldType } from '../registry';
import { useFormState } from '../context';
import type { FieldComponentProps } from '../types';
import type { FieldDefinition, FormSchema } from '../types/schema';

/**
 * After a failed submit, focus goes to the first invalid control. A
 * container holding it opens by its own state update, and the renderer looked
 * once, two frames later; on a busy page the container had not opened yet,
 * and focus went nowhere — the forms e2e check that failed once, then passed.
 */

function Text({ field, value, onChange, error }: FieldComponentProps) {
  return (
    <label>
      {String(field.props?.label)}
      <input value={(value as string) ?? ''} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** A container that opens well after the submit, as a slow one does. */
function LateBox({ children }: FieldComponentProps) {
  const submitCount = useFormState((s) => s.submitCount);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (submitCount === 0) return;
    const timer = setTimeout(() => setOpen(true), 150);
    return () => clearTimeout(timer);
  }, [submitCount]);
  return <div>{open ? children : null}</div>;
}

/**
 * A container that keeps its fields in the page while closed, as a
 * collapsed panel does, where they can't take focus until it opens.
 */
function ClosedBox({ children }: FieldComponentProps) {
  const submitCount = useFormState((s) => s.submitCount);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (submitCount === 0) return;
    const timer = setTimeout(() => setOpen(true), 150);
    return () => clearTimeout(timer);
  }, [submitCount]);
  // jsdom takes no notice of `hidden`; a disabled fieldset refuses focus the same way.
  return <fieldset disabled={!open}>{children}</fieldset>;
}

beforeAll(() => {
  registerFieldType({ type: 'lateText', component: Text, label: 'Text', defaultValue: '' });
  registerFieldType({ type: 'lateBox', component: LateBox, label: 'Box', isInput: false, isContainer: true });
  registerFieldType({ type: 'closedBox', component: ClosedBox, label: 'Box', isInput: false, isContainer: true });
});

const inBox = (type: string, extra: FieldDefinition[] = []): FormSchema => ({
  id: 'f',
  version: '1',
  fields: [
    ...extra,
    { id: 'box', type, children: [{ id: 'n', name: 'name', type: 'lateText', props: { label: 'Name' }, validation: [{ type: 'required' }] }] },
  ],
});
afterEach(cleanup);

describe('focus after a failed submit', () => {
  it('waits for a container that opens late, and focuses the control it reveals', async () => {
    render(
      <KraftForm
        schema={{
          id: 'f',
          version: '1',
          fields: [
            {
              id: 'box',
              type: 'lateBox',
              children: [{ id: 'n', name: 'name', type: 'lateText', props: { label: 'Name' }, validation: [{ type: 'required' }] }],
            },
          ],
        }}
      />
    );
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Submit' })));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Name')), { timeout: 2000 });
  });

  it('waits for a container whose closed fields are in the page but can’t take focus', async () => {
    render(<KraftForm schema={inBox('closedBox')} />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Submit' })));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Name')), { timeout: 2000 });
  });

  it('leaves focus where the respondent puts it while the container is still opening', async () => {
    render(<KraftForm schema={inBox('lateBox', [{ id: 'o', name: 'other', type: 'lateText', props: { label: 'Other' } }])} />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Submit' })));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
      screen.getByLabelText('Other').focus();
    });
    // Long after the container opened, focus is still where they put it.
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 300))));
    expect(screen.getByLabelText('Name')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Other'));
  });
});
